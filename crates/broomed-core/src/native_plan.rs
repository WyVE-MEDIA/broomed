//! Single-use, process-local authority for regular-file plans previewed by the desktop.
use std::borrow::Borrow;
use std::collections::HashSet;
use std::path::PathBuf;
use std::time::{Duration, Instant};

use crate::error::CoreError;
use crate::operation::{self, Journal, OpKind, Operation, PlanPreview};
use crate::types::OperationId;

const PLAN_TTL: Duration = Duration::from_secs(15 * 60);

#[derive(Default)]
pub struct NativePlans {
    generation: u64,
    current: Option<NativePlan>,
}

struct NativePlan {
    id: OperationId,
    base: PathBuf,
    operations: Vec<Operation>,
    issued_at: Instant,
}

impl NativePlans {
    /// Invalidate the previous plan as soon as a new native plan starts.
    pub fn begin(&mut self) -> u64 {
        self.current = None;
        self.generation = self.generation.wrapping_add(1);
        self.generation
    }

    pub fn publish(
        &mut self,
        generation: u64,
        base: PathBuf,
        previews: &[PlanPreview],
    ) -> Result<Option<OperationId>, CoreError> {
        if generation != self.generation || self.current.is_some() {
            return Err(CoreError::Conflict(
                "a newer plan replaced this scan; please scan again".into(),
            ));
        }
        if previews.is_empty() {
            return Ok(None);
        }
        let id = OperationId::new();
        self.current = Some(NativePlan {
            id,
            base,
            operations: previews.iter().map(|row| row.operation.clone()).collect(),
            issued_at: Instant::now(),
        });
        Ok(Some(id))
    }

    /// Only token + IDs come from the caller. Paths, kind and metadata always
    /// come from the native plan. Invalid selections do not consume the plan;
    /// a valid attempt does, even if filesystem revalidation later fails.
    pub fn apply(
        &mut self,
        token: OperationId,
        selected_ids: &[OperationId],
        journal: &Journal,
    ) -> Result<Vec<OperationId>, CoreError> {
        self.apply_with_journal(token, selected_ids, || Ok(journal))
    }

    /// Open the journal only after a valid, whole-plan preflight.
    pub fn apply_with_journal<J: Borrow<Journal>>(
        &mut self,
        token: OperationId,
        selected_ids: &[OperationId],
        open_journal: impl FnOnce() -> Result<J, CoreError>,
    ) -> Result<Vec<OperationId>, CoreError> {
        let plan = self
            .current
            .as_ref()
            .filter(|plan| plan.id == token && plan.issued_at.elapsed() < PLAN_TTL)
            .ok_or_else(|| CoreError::Conflict("plan expired; scan the folder again".into()))?;
        if selected_ids.is_empty() || selected_ids.len() > plan.operations.len() {
            return Err(CoreError::Conflict(
                "invalid selection for this plan".into(),
            ));
        }
        let wanted: HashSet<_> = selected_ids.iter().copied().collect();
        let selected: Vec<_> = plan
            .operations
            .iter()
            .filter(|op| wanted.contains(&op.id))
            .cloned()
            .collect();
        if wanted.len() != selected_ids.len() || selected.len() != wanted.len() {
            return Err(CoreError::Conflict(
                "invalid selection for this plan".into(),
            ));
        }
        let base = plan.base.clone();
        self.current = None;

        let validate = |op: &Operation| -> Result<(), CoreError> {
            if op.kind != OpKind::Move
                || !std::fs::symlink_metadata(&op.source)?.file_type().is_file()
                || base.canonicalize()? != base
            {
                return Err(CoreError::Conflict(
                    "the selected file or folder changed; scan again".into(),
                ));
            }
            let checked = operation::plan_move(&op.source, &op.destination, &base, op.confidence)?;
            if checked.source != op.source || checked.destination != op.destination {
                return Err(CoreError::Conflict(
                    "the selected path changed; scan again".into(),
                ));
            }
            Ok(())
        };

        // Preflight all selected moves before any file changes, then recheck each
        // immediately before publishing its destination to catch later conflicts.
        for op in &selected {
            validate(op)?;
        }
        let journal = open_journal()?;
        operation::execute_plan_with(&selected, journal.borrow(), |op| {
            validate(op)?;
            operation::execute_regular_file_no_overwrite(op)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::AiResult;
    use std::fs;

    struct Fixture(PathBuf);

    impl Fixture {
        fn new() -> Self {
            let path = std::env::temp_dir().join(format!("broomed-native-{}", OperationId::new()));
            fs::create_dir(&path).unwrap();
            Self(path.canonicalize().unwrap())
        }

        fn preview(&self, name: &str) -> PlanPreview {
            let src = self.0.join(name);
            fs::write(&src, name.as_bytes()).unwrap();
            let dest = self.0.join("Sorted").join(name);
            PlanPreview {
                operation: operation::plan_move(&src, &dest, &self.0, 0.9).unwrap(),
                ai_result: AiResult {
                    category: "Sorted".into(),
                    confidence: 0.9,
                    suggested_folder: None,
                    reason: "fixture".into(),
                    tags: vec![],
                    subcategory: None,
                    suggested_name: None,
                },
            }
        }
    }

    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn stale_and_malformed_requests_cannot_move_files_then_valid_plan_is_single_use() {
        let fixture = Fixture::new();
        let journal = operation::open_journal(&fixture.0.join("test.sqlite")).unwrap();
        let preview = fixture.preview("file.txt");
        let row = std::slice::from_ref(&preview);
        let op = &preview.operation;
        let mut plans = NativePlans::default();

        let old_scan = plans.begin();
        let old_token = plans
            .publish(old_scan, fixture.0.clone(), row)
            .unwrap()
            .unwrap();
        let new_scan = plans.begin();
        let new_token = plans
            .publish(new_scan, fixture.0.clone(), row)
            .unwrap()
            .unwrap();
        assert!(plans.publish(old_scan, fixture.0.clone(), row).is_err());
        assert!(plans.apply(old_token, &[op.id], &journal).is_err());
        assert!(plans.apply(new_token, &[], &journal).is_err());
        assert!(plans
            .apply(new_token, &[OperationId::new()], &journal)
            .is_err());
        assert!(op.source.is_file() && !op.destination.exists());

        assert_eq!(
            plans.apply(new_token, &[op.id], &journal).unwrap(),
            vec![op.id]
        );
        assert_eq!(fs::read(&op.destination).unwrap(), b"file.txt");
        assert!(!op.source.exists());
        assert!(plans.apply(new_token, &[op.id], &journal).is_err());
    }

    #[test]
    fn conflict_rejects_whole_selection_and_consumes_attempt_without_overwrite() {
        let fixture = Fixture::new();
        let journal = operation::open_journal(&fixture.0.join("test.sqlite")).unwrap();
        let mut first = fixture.preview("first.txt");
        first.operation.destination = fixture.0.join("Unused/first.txt");
        let second = fixture.preview("second.txt");
        let rows = [first.clone(), second.clone()];
        let mut plans = NativePlans::default();
        let scan = plans.begin();
        let token = plans
            .publish(scan, fixture.0.clone(), &rows)
            .unwrap()
            .unwrap();

        fs::create_dir_all(second.operation.destination.parent().unwrap()).unwrap();
        fs::write(&second.operation.destination, b"existing destination").unwrap();
        fn no_journal() -> Result<Journal, CoreError> {
            panic!("a rejected batch must not open/write the journal")
        }
        let selected = [first.operation.id, second.operation.id];
        let rejected = plans.apply_with_journal(token, &selected, no_journal);
        assert!(rejected.is_err());
        assert_eq!(
            fs::read(&second.operation.destination).unwrap(),
            b"existing destination"
        );
        assert!(first.operation.source.exists() && !first.operation.destination.exists());
        assert!(!fixture.0.join("Unused").exists());
        assert!(second.operation.source.exists());
        assert!(plans.apply(token, &[first.operation.id], &journal).is_err());

        let retry_scan = plans.begin();
        let retry = plans
            .publish(retry_scan, fixture.0.clone(), std::slice::from_ref(&first))
            .unwrap()
            .unwrap();
        assert_eq!(
            plans.apply(retry, &[first.operation.id], &journal).unwrap(),
            vec![first.operation.id]
        );
        assert_eq!(
            fs::read(&first.operation.destination).unwrap(),
            b"first.txt"
        );
    }

    #[test]
    fn publication_never_replaces_a_destination_created_after_validation() {
        let fixture = Fixture::new();
        let preview = fixture.preview("same.txt");
        let op = &preview.operation;
        fs::create_dir_all(op.destination.parent().unwrap()).unwrap();
        fs::write(&op.destination, b"existing").unwrap();

        assert!(matches!(
            operation::execute_regular_file_no_overwrite(op),
            Err(CoreError::Conflict(_))
        ));
        assert_eq!(fs::read(&op.destination).unwrap(), b"existing");
        assert_eq!(fs::read(&op.source).unwrap(), b"same.txt");
    }

    #[test]
    fn late_partial_batch_conflict_keeps_earlier_move_undoable_after_reopen() {
        let fixture = Fixture::new();
        let path = fixture.0.join("journal.sqlite");
        let journal = operation::open_journal(&path).unwrap();
        let first = fixture.preview("first.txt").operation;
        let second = fixture.preview("second.txt").operation;
        let selected = [first.clone(), second.clone()];
        let error = operation::execute_plan_with(&selected, &journal, |op| {
            if op.id == second.id {
                fs::write(&op.destination, b"late destination")?;
            }
            operation::execute_regular_file_no_overwrite(op)
        })
        .unwrap_err();
        assert!(matches!(error, CoreError::Conflict(_)));
        drop(journal);

        let journal = operation::open_journal(&path).unwrap();
        assert_eq!(journal.undo_last(2).unwrap(), vec![first.id]);
        assert_eq!(fs::read(&first.source).unwrap(), b"first.txt");
        assert!(!first.destination.exists());
        assert_eq!(fs::read(&second.source).unwrap(), b"second.txt");
        assert_eq!(fs::read(&second.destination).unwrap(), b"late destination");
        assert!(journal.undo_last(1).unwrap().is_empty());
    }
}
