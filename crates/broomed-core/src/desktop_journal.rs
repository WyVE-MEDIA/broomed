//! The desktop journal lives under a shell-selected, per-user app directory.
use std::fs::{self, Metadata, OpenOptions};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use rusqlite::{Connection, OpenFlags};

use crate::error::CoreError;
use crate::operation::Journal;

const JOURNAL_NAME: &str = "file-moves.sqlite";
const APPLICATION_ID: i32 = 0x42524d44; // BRMD

fn metadata(path: &Path) -> Result<Option<Metadata>, CoreError> {
    match fs::symlink_metadata(path) {
        Ok(info) => Ok(Some(info)),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error.into()),
    }
}

fn is_redirected(info: &Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        // FILE_ATTRIBUTE_REPARSE_POINT also covers Windows junctions.
        info.file_attributes() & 0x400 != 0
    }
    #[cfg(not(windows))]
    {
        info.file_type().is_symlink()
    }
}

fn validate_dir(root: &Path, create: bool) -> Result<Option<PathBuf>, CoreError> {
    if !root.is_absolute() {
        return Err(CoreError::InvalidPath(
            "desktop journal directory must be absolute".into(),
        ));
    }
    if metadata(root)?.is_none() {
        if !create {
            return Ok(None);
        }
        fs::create_dir_all(root)?;
    }
    let Some(info) = metadata(root)? else {
        return Err(CoreError::NotFound(
            "desktop journal directory is unavailable".into(),
        ));
    };
    if is_redirected(&info) || !info.is_dir() {
        return Err(CoreError::Conflict(
            "desktop journal directory must be a real directory".into(),
        ));
    }
    Ok(Some(root.canonicalize()?))
}

fn validate_journal_path(path: &Path) -> Result<bool, CoreError> {
    let Some(info) = metadata(path)? else {
        return Ok(false);
    };
    if is_redirected(&info) || !info.is_file() {
        return Err(CoreError::Conflict(
            "desktop journal must be a regular file".into(),
        ));
    }
    Ok(true)
}

fn verified_existing(path: &Path) -> Result<Journal, CoreError> {
    // Check the identity/schema using a read-only connection before opening for
    // writes. Do not initialize or repair an unrecognized or corrupt database.
    let conn = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let id: i32 = conn.pragma_query_value(None, "application_id", |row| row.get(0))?;
    if id != APPLICATION_ID {
        return Err(CoreError::Conflict(
            "file is not a Broomed desktop journal; no moves were changed".into(),
        ));
    }
    let integrity: String = conn.query_row("PRAGMA quick_check(1)", [], |row| row.get(0))?;
    if integrity != "ok" {
        return Err(CoreError::Conflict(
            "desktop journal is corrupt; no moves were changed".into(),
        ));
    }
    let statement =
        conn.prepare("SELECT id, source, destination, reversible, status FROM operations LIMIT 0")?;
    drop(statement);
    drop(conn);
    Ok(Journal::new(Connection::open_with_flags(
        path,
        OpenFlags::SQLITE_OPEN_READ_WRITE,
    )?))
}

fn open(root: &Path, create: bool) -> Result<Option<Journal>, CoreError> {
    let Some(root) = validate_dir(root, create)? else {
        return Ok(None);
    };
    let path = root.join(JOURNAL_NAME);
    let mut has_sidecar = false;
    for suffix in ["-journal", "-wal", "-shm"] {
        has_sidecar |= validate_journal_path(&root.join(format!("{JOURNAL_NAME}{suffix}")))?;
    }
    if validate_journal_path(&path)? {
        return verified_existing(&path).map(Some);
    }
    if has_sidecar {
        return Err(CoreError::Conflict(
            "desktop journal data is incomplete; no moves were changed".into(),
        ));
    }
    if !create {
        return Ok(None);
    }
    let mut file = OpenOptions::new();
    file.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        file.mode(0o600);
    }
    drop(file.open(&path)?);
    let conn = Connection::open_with_flags(&path, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    crate::db::create_schema(&conn)?;
    conn.pragma_update(None, "application_id", APPLICATION_ID)?;
    Ok(Some(Journal::new(conn)))
}

/// Apply may initialize the journal. The directory must come from the native shell.
pub fn open_for_apply(app_data: &Path) -> Result<Journal, CoreError> {
    open(app_data, true)?
        .ok_or_else(|| CoreError::NotFound("could not open the desktop move journal".into()))
}

/// Undo never creates a journal when a fresh desktop has no move history.
pub fn open_for_undo(app_data: &Path) -> Result<Option<Journal>, CoreError> {
    open(app_data, false)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::AiResult;
    use crate::native_plan::NativePlans;
    use crate::operation::{self, PlanPreview};
    use crate::types::OperationId;

    struct Temp(PathBuf);

    impl Temp {
        fn new() -> Self {
            let dir = std::env::temp_dir().join(format!("broomed-journal-{}", OperationId::new()));
            fs::create_dir(&dir).unwrap();
            Self(dir.canonicalize().unwrap())
        }
    }

    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn fresh_undo_does_not_create_any_files_or_folders() {
        let temp = Temp::new();
        let app = temp.0.join("app");
        assert!(open_for_undo(&app).unwrap().is_none());
        assert!(!app.exists());
        fs::create_dir(&app).unwrap();
        assert!(open_for_undo(&app).unwrap().is_none());
        assert_eq!(fs::read_dir(&app).unwrap().count(), 0);
    }

    #[test]
    fn corrupt_and_unrecognized_journals_are_never_modified() {
        let temp = Temp::new();
        let journal = temp.0.join(JOURNAL_NAME);
        let bytes = b"this is not SQLite";
        fs::write(&journal, bytes).unwrap();
        assert!(open_for_apply(&temp.0).is_err());
        assert!(open_for_undo(&temp.0).is_err());
        assert_eq!(fs::read(&journal).unwrap(), bytes);

        fs::remove_file(&journal).unwrap();
        let foreign = Connection::open(&journal).unwrap();
        crate::db::create_schema(&foreign).unwrap();
        drop(foreign);
        let before = fs::read(&journal).unwrap();
        assert!(open_for_apply(&temp.0).is_err());
        assert!(open_for_undo(&temp.0).is_err());
        assert_eq!(fs::read(&journal).unwrap(), before);
    }

    #[test]
    fn app_owned_journal_can_undo_after_reopen() {
        let temp = Temp::new();
        let app = temp.0.join("app");
        let from = temp.0.join("a.txt");
        let to = temp.0.join("Sorted/a.txt");
        fs::write(&from, b"fixture").unwrap();
        let op = operation::plan_move(&from, &to, &temp.0, 0.9).unwrap();
        let preview = PlanPreview {
            operation: op.clone(),
            ai_result: AiResult {
                category: "Sorted".into(),
                confidence: 0.9,
                suggested_folder: None,
                reason: "fixture".into(),
                tags: vec![],
                subcategory: None,
                suggested_name: None,
            },
        };
        let mut plans = NativePlans::default();
        let scan = plans.begin();
        let token = plans
            .publish(scan, temp.0.clone(), &[preview])
            .unwrap()
            .unwrap();
        let ids = plans
            .apply_with_journal(token, &[op.id], || open_for_apply(&app))
            .unwrap();
        assert_eq!(ids, vec![op.id]);
        assert!(plans
            .apply_with_journal::<Journal>(token, &[op.id], || panic!("token reused"))
            .is_err());

        let journal = open_for_undo(&app).unwrap().unwrap();
        assert_eq!(journal.undo_last_native(1).unwrap(), vec![op.id]);
        assert_eq!(fs::read(&from).unwrap(), b"fixture");
        assert!(!to.exists());
    }

    #[cfg(unix)]
    #[test]
    fn redirected_journal_paths_are_rejected_without_touching_the_target() {
        let temp = Temp::new();
        let unrelated = temp.0.join("unrelated.txt");
        fs::write(&unrelated, b"unchanged").unwrap();
        std::os::unix::fs::symlink(&unrelated, temp.0.join(JOURNAL_NAME)).unwrap();
        assert!(open_for_apply(&temp.0).is_err());
        assert!(open_for_undo(&temp.0).is_err());
        assert_eq!(fs::read(&unrelated).unwrap(), b"unchanged");
    }

    #[test]
    fn orphaned_journal_sidecars_do_not_trigger_database_creation() {
        let temp = Temp::new();
        let sidecar = temp.0.join(format!("{JOURNAL_NAME}-journal"));
        fs::write(&sidecar, b"preserve").unwrap();

        assert!(open_for_apply(&temp.0).is_err());
        assert!(open_for_undo(&temp.0).is_err());
        assert!(!temp.0.join(JOURNAL_NAME).exists());
        assert_eq!(fs::read(&sidecar).unwrap(), b"preserve");
    }

    fn apply_text_fixture(temp: &Temp) -> (PathBuf, operation::Operation) {
        let app = temp.0.join("app");
        let src = temp.0.join("input.txt");
        let dst = temp.0.join("Sorted/input.txt");
        fs::write(&src, b"original").unwrap();
        let op = operation::plan_move(&src, &dst, &temp.0, 0.9).unwrap();
        let journal = open_for_apply(&app).unwrap();
        operation::execute_native_plan_with(
            std::slice::from_ref(&op),
            &temp.0,
            &journal,
            |_| Ok(()),
        )
        .unwrap();
        (app, op)
    }

    #[test]
    fn changed_destination_is_not_undone_or_marked_complete() {
        let temp = Temp::new();
        let (app, op) = apply_text_fixture(&temp);
        fs::remove_file(&op.destination).unwrap();
        fs::write(&op.destination, b"replacement or edit").unwrap();
        let journal = open_for_undo(&app).unwrap().unwrap();

        let error = journal.undo_last_native(1).unwrap_err().to_string();
        assert!(error.contains("contents no longer match"));
        assert!(!op.source.exists());
        assert_eq!(fs::read(&op.destination).unwrap(), b"replacement or edit");
        assert_eq!(journal.latest_ids(1).unwrap(), vec![op.id]);
    }

    #[test]
    fn undo_preserves_new_original_path_and_can_retry_after_conflict_is_cleared() {
        let temp = Temp::new();
        let (app, op) = apply_text_fixture(&temp);
        fs::write(&op.source, b"new file at original path").unwrap();
        let journal = open_for_undo(&app).unwrap().unwrap();

        let error = journal.undo_last_native(1).unwrap_err().to_string();
        assert!(error.contains("destination exists"));
        assert_eq!(fs::read(&op.source).unwrap(), b"new file at original path");
        assert_eq!(fs::read(&op.destination).unwrap(), b"original");
        fs::remove_file(&op.source).unwrap();
        assert_eq!(journal.undo_last_native(1).unwrap(), vec![op.id]);
        assert_eq!(fs::read(&op.source).unwrap(), b"original");
        assert!(!op.destination.exists());
    }

    #[test]
    fn old_move_without_evidence_is_left_alone() {
        let temp = Temp::new();
        let app = temp.0.join("app");
        let from = temp.0.join("a.txt");
        let to = temp.0.join("Sorted/a.txt");
        fs::write(&from, b"legacy").unwrap();
        let op = operation::plan_move(&from, &to, &temp.0, 1.0).unwrap();
        let journal = open_for_apply(&app).unwrap();
        operation::execute_plan(std::slice::from_ref(&op), &journal).unwrap();

        let error = journal.undo_last_native(1).unwrap_err().to_string();
        assert!(error.contains("no verified Undo record"));
        assert!(!from.exists());
        assert_eq!(fs::read(&to).unwrap(), b"legacy");
        assert_eq!(journal.latest_ids(1).unwrap(), vec![op.id]);
    }
}
