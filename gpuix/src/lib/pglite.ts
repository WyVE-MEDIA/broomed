/**
 * In-Process WebAssembly PostgreSQL Engine powered by PGlite (@electric-sql/pglite).
 * Provides zero-server, zero-Docker, in-memory/filesystem PostgreSQL runtime
 * with SQL queries and vector indexing directly inside the desktop app.
 */

import { PGlite } from '@electric-sql/pglite';

export class LocalPostgresEngine {
  private db: PGlite | null = null;
  private isReady = false;

  constructor(private dataDir?: string) {}

  public async initialize(): Promise<void> {
    if (this.isReady) return;

    // In-memory or persisted directory
    this.db = this.dataDir ? new PGlite(this.dataDir) : new PGlite();

    // Create schema matching broomed-core SQLite database
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS files_index (
        id TEXT PRIMARY KEY,
        path TEXT NOT NULL,
        filename TEXT NOT NULL,
        mime_type TEXT,
        size_bytes BIGINT DEFAULT 0,
        indexed_at BIGINT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS operations_journal (
        id TEXT PRIMARY KEY,
        operation_type TEXT NOT NULL,
        source_path TEXT NOT NULL,
        destination_path TEXT NOT NULL,
        status TEXT NOT NULL,
        hash TEXT,
        timestamp BIGINT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS semantic_embeddings (
        file_id TEXT NOT NULL,
        model TEXT NOT NULL,
        dimension INT NOT NULL,
        embedding_json TEXT NOT NULL,
        PRIMARY KEY (file_id, model)
      );
    `);

    this.isReady = true;
  }

  public async insertFile(file: {
    id: string;
    path: string;
    filename: string;
    mimeType?: string;
    sizeBytes?: number;
  }): Promise<void> {
    if (!this.db) await this.initialize();
    await this.db!.query(
      `INSERT INTO files_index (id, path, filename, mime_type, size_bytes, indexed_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE SET
         path = EXCLUDED.path,
         filename = EXCLUDED.filename,
         mime_type = EXCLUDED.mime_type,
         size_bytes = EXCLUDED.size_bytes;`,
      [
        file.id,
        file.path,
        file.filename,
        file.mimeType || 'application/octet-stream',
        file.sizeBytes || 0,
        Date.now(),
      ]
    );
  }

  public async storeEmbedding(
    fileId: string,
    model: string,
    embedding: number[]
  ): Promise<void> {
    if (!this.db) await this.initialize();
    await this.db!.query(
      `INSERT INTO semantic_embeddings (file_id, model, dimension, embedding_json)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (file_id, model) DO UPDATE SET
         embedding_json = EXCLUDED.embedding_json;`,
      [fileId, model, embedding.length, JSON.stringify(embedding)]
    );
  }

  public async queryFiles(keyword: string): Promise<any[]> {
    if (!this.db) await this.initialize();
    const res = await this.db!.query(
      `SELECT * FROM files_index
       WHERE filename ILIKE $1 OR path ILIKE $1
       ORDER BY indexed_at DESC LIMIT 50;`,
      [`%${keyword}%`]
    );
    return res.rows;
  }

  public async totalFiles(): Promise<number> {
    if (!this.db) await this.initialize();
    const res = await this.db!.query<{ count: string }>(
      'SELECT COUNT(*) as count FROM files_index;'
    );
    return Number(res.rows[0]?.count || 0);
  }

  public isInitialized(): boolean {
    return this.isReady;
  }
}

export const localPg = new LocalPostgresEngine();
