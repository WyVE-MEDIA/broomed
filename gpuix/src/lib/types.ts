/**
//! Type definitions for Broomed GPUIX desktop application.
//! Corresponds directly to types in `broomed-core`.
*/

export type MascotState =
  | 'idle'
  | 'scanning'
  | 'thinking'
  | 'curious'
  | 'found'
  | 'organizing'
  | 'success'
  | 'warning'
  | 'error'
  | 'sleeping';

export type AiTask =
  | 'ClassifyFile'
  | 'DescribeImage'
  | 'SuggestFilename'
  | 'SuggestFolder'
  | 'DetectSemanticDuplicate'
  | 'GenerateTags'
  | 'SemanticSearch'
  | 'SummarizeDocument';

export type AiMode = 'local' | 'hybrid' | 'online';

export type GemmaModelId = 'embedding-gemma-300m' | 'gemma-4-e2b';

export type MrlDimension = 768 | 256 | 128;

export interface TrigramSearchResult {
  matched_files: string[];
  elapsed_us: number;
  source: 'trigram_bloom' | 'fsearch_daemon' | 'sqlite';
}

export type HardwareTier = 'tier0_cpu' | 'tier1_accel' | 'tier2_gpu';

export interface HardwareInfo {
  tier: HardwareTier;
  label: string;
  concurrency: number;
  gpu_available: boolean;
  neural_engine: boolean;
}

export interface FileOperation {
  id: string;
  operation_type: 'move' | 'rename' | 'copy';
  source_path: string;
  destination_path: string;
  category: string;
  confidence: number;
  reason: string;
  safe: boolean;
}

export interface PlanPreview {
  id: string;
  base_directory: string;
  operations: FileOperation[];
  total_files: number;
  high_confidence_count: number;
  estimated_duration_ms: number;
  created_at: number;
}

export interface JournalEntry {
  id: string;
  operation_type: 'move' | 'rename' | 'copy';
  source_path: string;
  destination_path: string;
  status: 'applied' | 'undone';
  timestamp: number;
  hash?: string;
}

export interface EphemeralPgxConfig {
  host: string;
  port: number;
  user: string;
  password?: string;
  base_template: string;
  ssl_mode: string;
}

export interface EphemeralPgxBranch {
  token: string;
  database_name: string;
  connection_string: string;
}

export interface AgentSimulationReport {
  agent_id: string;
  branch: EphemeralPgxBranch;
  staged_operations: number;
  verified: boolean;
  status: string;
}
