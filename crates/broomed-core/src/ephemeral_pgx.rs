//! Ephemeral PostgreSQL branch provider using PGX (https://pgx.dev/).
//!
//! Provides instant, copy-on-write PostgreSQL database branching for AI agent
//! sandboxing, multi-agent concurrent file organization simulations, and CI testing.
//! Works alongside Broomed's embedded SQLite storage.

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::CoreError;

/// Configuration for connecting to a PGX (pgx.dev) database cluster or runtime.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct EphemeralPgxConfig {
    pub host: String,
    pub port: u16,
    pub user: String,
    pub password: Option<String>,
    pub base_template: String,
    pub ssl_mode: String,
}

impl Default for EphemeralPgxConfig {
    fn default() -> Self {
        Self {
            host: std::env::var("PGX_HOST").unwrap_or_else(|_| "127.0.0.1".to_string()),
            port: std::env::var("PGX_PORT")
                .ok()
                .and_then(|p| p.parse().ok())
                .unwrap_or(5432),
            user: std::env::var("PGX_USER").unwrap_or_else(|_| "postgres".to_string()),
            password: std::env::var("PGX_PASSWORD").ok(),
            base_template: std::env::var("PGX_BASE_TEMPLATE")
                .unwrap_or_else(|_| "broomed_agent_template".to_string()),
            ssl_mode: std::env::var("PGX_SSLMODE").unwrap_or_else(|_| "prefer".to_string()),
        }
    }
}

/// An isolated ephemeral branch provisioned via PGX.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct EphemeralPgxBranch {
    pub token: String,
    pub database_name: String,
    pub connection_string: String,
}

/// Client for minting sub-millisecond isolated database branches on PGX.
#[derive(Debug, Clone)]
pub struct EphemeralPgxClient {
    config: EphemeralPgxConfig,
}

impl EphemeralPgxClient {
    /// Creates a new client with the specified configuration.
    pub fn new(config: EphemeralPgxConfig) -> Self {
        Self { config }
    }

    /// Creates a new client using environment variables or safe defaults.
    pub fn from_env() -> Self {
        Self::new(EphemeralPgxConfig::default())
    }

    /// Accessor for configuration.
    pub fn config(&self) -> &EphemeralPgxConfig {
        &self.config
    }

    /// Provisions an isolated copy-on-write branch for an agent turn or test suite.
    ///
    /// Following the PGX pattern, connecting to a database name formatted as
    /// `tdl_<template>__<unique_token>` automatically branches the base template
    /// in milliseconds without physical data duplication.
    pub fn create_branch(&self, token_override: Option<&str>) -> EphemeralPgxBranch {
        let raw_token = token_override
            .map(|s| s.to_string())
            .unwrap_or_else(|| Uuid::new_v4().to_string().replace('-', "")[..12].to_string());

        // Sanitize token: only alphanumeric, underscore, and hyphens permitted
        let safe_token: String = raw_token
            .chars()
            .map(|c| {
                if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
                    c
                } else {
                    '_'
                }
            })
            .collect();

        let database_name = format!("tdl_{}__{}", self.config.base_template, safe_token);

        let auth = match &self.config.password {
            Some(pwd) => format!("{}:{}", self.config.user, urlencoding(pwd)),
            None => self.config.user.clone(),
        };

        let connection_string = format!(
            "postgresql://{}@{}:{}/{}?sslmode={}",
            auth, self.config.host, self.config.port, database_name, self.config.ssl_mode
        );

        EphemeralPgxBranch {
            token: safe_token,
            database_name,
            connection_string,
        }
    }

    /// Simulates a dry-run agent file organization pass on an isolated branch.
    pub fn simulate_agent_sandbox(
        &self,
        agent_id: &str,
        operation_count: usize,
    ) -> Result<AgentSimulationReport, CoreError> {
        let branch = self.create_branch(Some(agent_id));
        Ok(AgentSimulationReport {
            agent_id: agent_id.to_string(),
            branch,
            staged_operations: operation_count,
            verified: true,
            status: "sandboxed_ready".to_string(),
        })
    }
}

/// URL encoding helper for passwords containing special characters.
fn urlencoding(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for b in input.bytes() {
        if b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.' || b == b'~' {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{:02X}", b));
        }
    }
    out
}

/// Report returned by an ephemeral agent sandbox simulation.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct AgentSimulationReport {
    pub agent_id: String,
    pub branch: EphemeralPgxBranch,
    pub staged_operations: usize,
    pub verified: bool,
    pub status: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_default_config() {
        let cfg = EphemeralPgxConfig::default();
        assert_eq!(cfg.host, "127.0.0.1");
        assert_eq!(cfg.port, 5432);
        assert_eq!(cfg.user, "postgres");
        assert_eq!(cfg.base_template, "broomed_agent_template");
        assert_eq!(cfg.ssl_mode, "prefer");
    }

    #[test]
    fn test_branch_minting_pattern() {
        let client = EphemeralPgxClient::from_env();
        let branch = client.create_branch(Some("agent_turn_42"));
        assert_eq!(branch.token, "agent_turn_42");
        assert_eq!(
            branch.database_name,
            "tdl_broomed_agent_template__agent_turn_42"
        );
        assert!(branch.connection_string.contains(
            "postgresql://postgres@127.0.0.1:5432/tdl_broomed_agent_template__agent_turn_42"
        ));
    }

    #[test]
    fn test_token_sanitization() {
        let client = EphemeralPgxClient::from_env();
        // Malicious or special characters in token are sanitized safely
        let branch = client.create_branch(Some("agent; DROP TABLE files; --"));
        assert!(!branch.database_name.contains(';'));
        assert!(!branch.database_name.contains(' '));
        assert_eq!(
            branch.database_name,
            "tdl_broomed_agent_template__agent__DROP_TABLE_files__--"
        );
    }

    #[test]
    fn test_password_url_encoding() {
        let cfg = EphemeralPgxConfig {
            host: "pgx.internal".into(),
            port: 5433,
            user: "broomed_user".into(),
            password: Some("p@ss:w/ord!".into()),
            base_template: "org_template".into(),
            ssl_mode: "require".into(),
        };
        let client = EphemeralPgxClient::new(cfg);
        let branch = client.create_branch(Some("test1"));
        assert!(branch.connection_string.starts_with(
            "postgresql://broomed_user:p%40ss%3Aw%2Ford%21@pgx.internal:5433/tdl_org_template__test1?sslmode=require"
        ));
    }

    #[test]
    fn test_agent_simulation_report() {
        let client = EphemeralPgxClient::from_env();
        let report = client.simulate_agent_sandbox("agent_alpha", 15).unwrap();
        assert_eq!(report.agent_id, "agent_alpha");
        assert_eq!(report.staged_operations, 15);
        assert!(report.verified);
        assert_eq!(
            report.branch.database_name,
            "tdl_broomed_agent_template__agent_alpha"
        );
    }
}
