//! High-performance declarative Rule Engine for automated file organization.
//!
//! Evaluates pattern matches, extensions, size thresholds, and metadata in sub-microseconds,
//! allowing instant deterministic organization passes without LLM invocation.

use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum RuleCondition {
    ExtensionIn(Vec<String>),
    FilenameContains(String),
    FilenameStartsWith(String),
    MinSizeBytes(u64),
    MaxSizeBytes(u64),
    MimePrefix(String),
}

impl RuleCondition {
    pub fn matches(&self, path: &str, size_bytes: u64, mime_type: Option<&str>) -> bool {
        let p = Path::new(path);
        let filename = p.file_name().and_then(|f| f.to_str()).unwrap_or(path);

        match self {
            RuleCondition::ExtensionIn(exts) => {
                if let Some(ext) = p.extension().and_then(|e| e.to_str()) {
                    let ext_lower = ext.to_lowercase();
                    exts.iter()
                        .any(|target| target.eq_ignore_ascii_case(&ext_lower))
                } else {
                    false
                }
            }
            RuleCondition::FilenameContains(sub) => {
                filename.to_lowercase().contains(&sub.to_lowercase())
            }
            RuleCondition::FilenameStartsWith(prefix) => {
                filename.to_lowercase().starts_with(&prefix.to_lowercase())
            }
            RuleCondition::MinSizeBytes(min) => size_bytes >= *min,
            RuleCondition::MaxSizeBytes(max) => size_bytes <= *max,
            RuleCondition::MimePrefix(prefix) => {
                mime_type.map(|m| m.starts_with(prefix)).unwrap_or(false)
            }
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct RuleAction {
    pub target_folder: String,
    pub category: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct OrganizationRule {
    pub id: String,
    pub name: String,
    pub priority: u32,
    pub conditions: Vec<RuleCondition>,
    pub action: RuleAction,
}

impl OrganizationRule {
    pub fn evaluates_true(&self, path: &str, size_bytes: u64, mime_type: Option<&str>) -> bool {
        if self.conditions.is_empty() {
            return false;
        }
        self.conditions
            .iter()
            .all(|c| c.matches(path, size_bytes, mime_type))
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct RuleMatch {
    pub rule_id: String,
    pub rule_name: String,
    pub source_path: String,
    pub suggested_destination: String,
    pub category: String,
    pub reason: String,
    pub confidence: f32,
}

#[derive(Debug, Clone, Default)]
pub struct RuleEngine {
    rules: Vec<OrganizationRule>,
}

impl RuleEngine {
    pub fn new() -> Self {
        Self::default()
    }

    /// Loads built-in standard organizational rules.
    pub fn with_defaults() -> Self {
        let mut engine = Self::new();

        // 1. Screenshots
        engine.add_rule(OrganizationRule {
            id: "rule_screenshots".into(),
            name: "Screenshots & Captures".into(),
            priority: 100,
            conditions: vec![
                RuleCondition::FilenameStartsWith("screenshot".into()),
                RuleCondition::ExtensionIn(vec!["png".into(), "jpg".into(), "webp".into()]),
            ],
            action: RuleAction {
                target_folder: "Screenshots".into(),
                category: "Screenshots".into(),
                reason: "Auto-detected system screen capture".into(),
            },
        });

        // 2. Installers & Packages
        engine.add_rule(OrganizationRule {
            id: "rule_installers".into(),
            name: "Software Installers".into(),
            priority: 90,
            conditions: vec![RuleCondition::ExtensionIn(vec![
                "dmg".into(),
                "pkg".into(),
                "exe".into(),
                "msi".into(),
                "deb".into(),
                "appimage".into(),
            ])],
            action: RuleAction {
                target_folder: "Installers".into(),
                category: "Applications".into(),
                reason: "Executable installer package".into(),
            },
        });

        // 3. Compressed Archives
        engine.add_rule(OrganizationRule {
            id: "rule_archives".into(),
            name: "Compressed Archives".into(),
            priority: 85,
            conditions: vec![RuleCondition::ExtensionIn(vec![
                "zip".into(),
                "tar".into(),
                "gz".into(),
                "rar".into(),
                "7z".into(),
                "bz2".into(),
            ])],
            action: RuleAction {
                target_folder: "Archives".into(),
                category: "Archives".into(),
                reason: "Compressed archive package".into(),
            },
        });

        // 4. Invoices & Receipts
        engine.add_rule(OrganizationRule {
            id: "rule_invoices".into(),
            name: "Invoices and Receipts".into(),
            priority: 80,
            conditions: vec![
                RuleCondition::FilenameContains("invoice".into()),
                RuleCondition::ExtensionIn(vec!["pdf".into()]),
            ],
            action: RuleAction {
                target_folder: "Financial/Invoices".into(),
                category: "Finance".into(),
                reason: "Financial invoice document".into(),
            },
        });

        // 5. Code & Data
        engine.add_rule(OrganizationRule {
            id: "rule_code".into(),
            name: "Development Source Code".into(),
            priority: 70,
            conditions: vec![RuleCondition::ExtensionIn(vec![
                "rs".into(),
                "ts".into(),
                "tsx".into(),
                "py".into(),
                "json".into(),
                "sql".into(),
            ])],
            action: RuleAction {
                target_folder: "Developer/Source".into(),
                category: "Code".into(),
                reason: "Source code file".into(),
            },
        });

        engine
    }

    pub fn add_rule(&mut self, rule: OrganizationRule) {
        self.rules.push(rule);
        // Keep sorted by descending priority
        self.rules.sort_by_key(|r| std::cmp::Reverse(r.priority));
    }

    /// Evaluates path against rules in priority order.
    pub fn evaluate(
        &self,
        base_dir: &str,
        path: &str,
        size_bytes: u64,
        mime_type: Option<&str>,
    ) -> Option<RuleMatch> {
        let p = Path::new(path);
        let filename = p.file_name().and_then(|f| f.to_str()).unwrap_or(path);

        for rule in &self.rules {
            if rule.evaluates_true(path, size_bytes, mime_type) {
                let suggested_destination =
                    format!("{}/{}/{}", base_dir, rule.action.target_folder, filename);
                return Some(RuleMatch {
                    rule_id: rule.id.clone(),
                    rule_name: rule.name.clone(),
                    source_path: path.to_string(),
                    suggested_destination,
                    category: rule.action.category.clone(),
                    reason: rule.action.reason.clone(),
                    confidence: 0.99, // Rule-based matches are deterministic
                });
            }
        }
        None
    }

    pub fn total_rules(&self) -> usize {
        self.rules.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_screenshot_rule_match() {
        let engine = RuleEngine::with_defaults();
        let m = engine.evaluate(
            "~/Downloads",
            "/Users/dev/Downloads/Screenshot 2026-10-21 at 12.00.png",
            204800,
            Some("image/png"),
        );
        assert!(m.is_some());
        let m = m.unwrap();
        assert_eq!(m.rule_id, "rule_screenshots");
        assert_eq!(m.category, "Screenshots");
        assert!(m.suggested_destination.contains("Screenshots"));
    }

    #[test]
    fn test_installer_rule_match() {
        let engine = RuleEngine::with_defaults();
        let m = engine.evaluate(
            "~/Downloads",
            "/Users/dev/Downloads/vscode-setup.exe",
            104857600,
            Some("application/x-msdownload"),
        );
        assert!(m.is_some());
        let m = m.unwrap();
        assert_eq!(m.rule_id, "rule_installers");
        assert_eq!(m.category, "Applications");
    }

    #[test]
    fn test_priority_ordering() {
        let mut engine = RuleEngine::new();
        engine.add_rule(OrganizationRule {
            id: "low".into(),
            name: "Low".into(),
            priority: 10,
            conditions: vec![RuleCondition::ExtensionIn(vec!["pdf".into()])],
            action: RuleAction {
                target_folder: "General".into(),
                category: "Docs".into(),
                reason: "General PDF".into(),
            },
        });
        engine.add_rule(OrganizationRule {
            id: "high".into(),
            name: "High".into(),
            priority: 100,
            conditions: vec![
                RuleCondition::FilenameContains("tax".into()),
                RuleCondition::ExtensionIn(vec!["pdf".into()]),
            ],
            action: RuleAction {
                target_folder: "Taxes".into(),
                category: "Finance".into(),
                reason: "Tax return document".into(),
            },
        });

        let m = engine
            .evaluate("~/Docs", "/path/tax_2026.pdf", 5000, None)
            .unwrap();
        assert_eq!(m.rule_id, "high");
        assert_eq!(m.category, "Finance");
    }
}
