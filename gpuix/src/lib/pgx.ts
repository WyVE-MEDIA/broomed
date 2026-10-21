/**
 * PGX (https://pgx.dev/) Ephemeral Database Branching Client
 * Follows patterns from the ephemeral-postgres skill for agent sandboxing,
 * test isolation, and multi-agent copy-on-write database branches.
 */

import type {
  EphemeralPgxConfig,
  EphemeralPgxBranch,
  AgentSimulationReport,
  FileOperation,
} from './types';

export const DEFAULT_PGX_CONFIG: EphemeralPgxConfig = {
  host: process.env.PGX_HOST || '127.0.0.1',
  port: Number(process.env.PGX_PORT) || 5432,
  user: process.env.PGX_USER || 'postgres',
  password: process.env.PGX_PASSWORD || undefined,
  base_template: process.env.PGX_BASE_TEMPLATE || 'broomed_agent_template',
  ssl_mode: process.env.PGX_SSLMODE || 'prefer',
};

export class EphemeralPgxClient {
  private config: EphemeralPgxConfig;

  constructor(config: EphemeralPgxConfig = DEFAULT_PGX_CONFIG) {
    this.config = config;
  }

  /**
   * Generates an isolated, sub-millisecond connection string for an agent turn or test.
   * Format: tdl_<template>__<sanitized_token>
   */
  public createBranch(token?: string): EphemeralPgxBranch {
    const rawToken =
      token || Math.random().toString(36).substring(2, 10);
    // Sanitize token preventing SQL injection in DB identifier
    const safeToken = rawToken.replace(/[^a-zA-Z0-9_-]/g, '_');
    const databaseName = `tdl_${this.config.base_template}__${safeToken}`;

    const auth = this.config.password
      ? `${this.config.user}:${encodeURIComponent(this.config.password)}`
      : this.config.user;

    const connectionString = `postgresql://${auth}@${this.config.host}:${this.config.port}/${databaseName}?sslmode=${this.config.ssl_mode}`;

    return {
      token: safeToken,
      database_name: databaseName,
      connection_string: connectionString,
    };
  }

  /**
   * Simulates an agent dry-run organization run inside an isolated PGX branch.
   */
  public async simulateAgentSandbox(
    agentId: string,
    operations: FileOperation[]
  ): Promise<AgentSimulationReport> {
    const branch = this.createBranch(agentId);

    // In a live environment with a PGX cluster running, this would connect
    // to the ephemeral branch and stage operations into the temporary schema.
    return {
      agent_id: agentId,
      branch,
      staged_operations: operations.length,
      verified: operations.every((op) => op.safe),
      status: 'sandboxed_verified',
    };
  }

  public getConfig(): EphemeralPgxConfig {
    return { ...this.config };
  }
}
