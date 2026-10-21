import { test, expect, describe } from 'bun:test';
import { EphemeralPgxClient } from '../src/lib/pgx';
import { computeMascotState } from '../src/lib/mascot';
import { bridge } from '../src/lib/bridge';

describe('PGX (pgx.dev) Ephemeral Branching', () => {
  test('creates branch with patterned database name', () => {
    const client = new EphemeralPgxClient({
      host: '127.0.0.1',
      port: 5432,
      user: 'postgres',
      base_template: 'broomed_agent_template',
      ssl_mode: 'prefer',
    });

    const branch = client.createBranch('turn_101');
    expect(branch.token).toBe('turn_101');
    expect(branch.database_name).toBe('tdl_broomed_agent_template__turn_101');
    expect(branch.connection_string).toBe(
      'postgresql://postgres@127.0.0.1:5432/tdl_broomed_agent_template__turn_101?sslmode=prefer'
    );
  });

  test('sanitizes malicious branch tokens to prevent injection', () => {
    const client = new EphemeralPgxClient();
    const branch = client.createBranch('agent; DROP TABLE files; --');
    expect(branch.database_name).not.toContain(';');
    expect(branch.database_name).not.toContain(' ');
    expect(branch.database_name).toBe(
      'tdl_broomed_agent_template__agent__DROP_TABLE_files__--'
    );
  });

  test('simulates agent sandbox verification pass', async () => {
    const client = new EphemeralPgxClient();
    const report = await client.simulateAgentSandbox('agent_beta', [
      {
        id: 'op_1',
        operation_type: 'move',
        source_path: '/src/a.txt',
        destination_path: '/dst/a.txt',
        category: 'Text',
        confidence: 0.95,
        reason: 'Text match',
        safe: true,
      },
    ]);

    expect(report.agent_id).toBe('agent_beta');
    expect(report.staged_operations).toBe(1);
    expect(report.verified).toBe(true);
    expect(report.status).toBe('sandboxed_verified');
    expect(report.branch.database_name).toContain('agent_beta');
  });
});

describe('Mascot State Transitions', () => {
  test('priority resolves in exact order', () => {
    // Error highest priority
    expect(
      computeMascotState({
        scanRunning: true,
        aiThinking: true,
        hasResults: true,
        organizing: true,
        waitingConfirmation: true,
        error: true,
        offline: false,
      })
    ).toBe('error');

    // Offline next
    expect(
      computeMascotState({
        scanRunning: true,
        aiThinking: true,
        hasResults: true,
        organizing: true,
        waitingConfirmation: true,
        error: false,
        offline: true,
      })
    ).toBe('sleeping');

    // Organizing next
    expect(
      computeMascotState({
        scanRunning: true,
        aiThinking: false,
        hasResults: true,
        organizing: true,
        waitingConfirmation: false,
        error: false,
        offline: false,
      })
    ).toBe('organizing');

    // Idle default
    expect(
      computeMascotState({
        scanRunning: false,
        aiThinking: false,
        hasResults: false,
        organizing: false,
        waitingConfirmation: false,
        error: false,
        offline: false,
      })
    ).toBe('idle');
  });
});

describe('Broomed Bridge Operations', () => {
  test('generates plan with safe operations and duration estimate', async () => {
    const plan = await bridge.generatePlan('~/Downloads', 'Organize files');
    expect(plan.base_directory).toBe('~/Downloads');
    expect(plan.operations.length).toBeGreaterThan(0);
    expect(plan.high_confidence_count).toBeGreaterThanOrEqual(0);
    expect(plan.estimated_duration_ms).toBeGreaterThan(0);
  });

  test('executes plan and creates journal entries', async () => {
    const plan = await bridge.generatePlan('~/Downloads', 'Organize files');
    const res = await bridge.executePlan(plan);
    expect(res.success).toBe(true);
    expect(res.executedCount).toBe(plan.operations.length);
    expect(res.journalEntries[0].status).toBe('applied');

    // Undo last journal entry
    const undoRes = await bridge.undoLastJournal(res.journalEntries);
    expect(undoRes.undoneId).toBe(res.journalEntries[res.journalEntries.length - 1].id);
    expect(res.journalEntries[res.journalEntries.length - 1].status).toBe('undone');
  });
});

describe('fsearch Trigram Indexing', () => {
  test('extracts 3-char sliding windows correctly', async () => {
    const { extractTrigrams } = await import('../src/lib/trigram');
    const trigrams = extractTrigrams('report');
    expect(trigrams).toEqual(['rep', 'epo', 'por', 'ort']);
  });

  test('filters files with sub-millisecond precision', async () => {
    const { TrigramBloomMatcher } = await import('../src/lib/trigram');
    const matcher = new TrigramBloomMatcher();
    matcher.indexFiles([
      '/home/user/invoices/q1_invoice_2026.pdf',
      '/home/user/photos/vacation_beach.jpg',
      '/home/user/code/broomed_report.rs',
    ]);

    const res1 = matcher.fastSearch('invoice');
    expect(res1).toEqual(['/home/user/invoices/q1_invoice_2026.pdf']);

    const res2 = matcher.fastSearch('beach');
    expect(res2).toEqual(['/home/user/photos/vacation_beach.jpg']);

    const empty = matcher.fastSearch('missingxyz');
    expect(empty).toEqual([]);
  });
});

describe('PGlite In-Process WASM Postgres', () => {
  test('initializes schema and queries indexed files in WASM', async () => {
    const { LocalPostgresEngine } = await import('../src/lib/pglite');
    const pg = new LocalPostgresEngine();
    await pg.initialize();
    expect(pg.isInitialized()).toBe(true);

    await pg.insertFile({
      id: 'f_test_1',
      path: '/home/docs/financial_statement.pdf',
      filename: 'financial_statement.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1048576,
    });

    const total = await pg.totalFiles();
    expect(total).toBe(1);

    const rows = await pg.queryFiles('financial');
    expect(rows.length).toBe(1);
    expect(rows[0].filename).toBe('financial_statement.pdf');
  });

  test('bridge handles native/fallback scan seamlessly', async () => {
    const scan = await bridge.scanDirectory('~/TestDir', 10);
    expect(scan.files.length).toBeGreaterThan(0);
    expect(scan.total).toBe(scan.files.length);
  });
});
