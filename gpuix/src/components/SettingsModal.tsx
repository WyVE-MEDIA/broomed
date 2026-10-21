import React, { useState } from 'react';
import type { AiMode, EphemeralPgxConfig } from '../lib/types';

interface SettingsModalProps {
  currentMode: AiMode;
  onModeChange: (mode: AiMode) => void;
  pgxConfig: EphemeralPgxConfig;
  onClose: () => void;
  onOpenModels?: () => void;
}

export function SettingsModal({
  currentMode,
  onModeChange,
  pgxConfig,
  onClose,
  onOpenModels,
}: SettingsModalProps) {
  const [selectedMode, setSelectedMode] = useState<AiMode>(currentMode);
  const [enablePgxSandbox, setEnablePgxSandbox] = useState(true);

  const handleSave = () => {
    onModeChange(selectedMode);
    onClose();
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        maxWidth: 620,
        backgroundColor: '#18181b',
        borderWidth: 1,
        borderColor: '#3f3f46',
        borderRadius: 16,
        padding: 20,
        boxShadow: {
          offsetX: 0,
          offsetY: 25,
          blurRadius: 50,
          spreadRadius: 0,
          color: '#000000aa',
        },
        gap: 16,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottomWidth: 1,
          borderColor: '#27272a',
          paddingBottom: 10,
        }}
      >
        <text style={{ fontSize: 16, fontWeight: 'bold', color: '#ffffff' }}>
          ⚙️ Broomed Configuration & AI Runtimes
        </text>
        <div
          onClick={onClose}
          style={{
            cursor: 'pointer',
            paddingTop: 4,
            paddingBottom: 4,
            paddingLeft: 8,
            paddingRight: 8,
            backgroundColor: '#27272a',
            borderRadius: 6,
          }}
        >
          <text style={{ fontSize: 12, color: '#a1a1aa' }}>✕</text>
        </div>
      </div>

      {/* AI Mode Selector */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <text style={{ fontSize: 13, fontWeight: 'bold', color: '#e4e4e7' }}>
          AI Intelligence Tier
        </text>
        <div style={{ display: 'flex', flexDirection: 'row', gap: 8 }}>
          {(['local', 'hybrid', 'online'] as AiMode[]).map((mode) => {
            const isSelected = selectedMode === mode;
            return (
              <div
                key={mode}
                onClick={() => setSelectedMode(mode)}
                style={{
                  flexGrow: 1,
                  paddingTop: 10,
                  paddingBottom: 10,
                  paddingLeft: 12,
                  paddingRight: 12,
                  borderRadius: 8,
                  borderWidth: isSelected ? 1.5 : 1,
                  borderColor: isSelected ? '#3b82f6' : '#27272a',
                  backgroundColor: isSelected ? '#1e3a8a33' : '#09090b',
                  cursor: 'pointer',
                }}
              >
                <text
                  style={{
                    fontSize: 12,
                    fontWeight: 'bold',
                    color: isSelected ? '#60a5fa' : '#a1a1aa',
                  }}
                >
                  {mode === 'local'
                    ? '⚡ Local Offline'
                    : mode === 'hybrid'
                    ? '⚖️ Hybrid'
                    : '✨ Cloud Pro'}
                </text>
                <div style={{ height: 4 }} />
                <text style={{ fontSize: 10, color: '#71717a' }}>
                  {mode === 'local'
                    ? '100% on-device (zero telemetry)'
                    : mode === 'hybrid'
                    ? 'Local heuristics + cloud reasoning'
                    : 'Highest accuracy model routing'}
                </text>
              </div>
            );
          })}
        </div>
      </div>

      {/* Google Gemma & MRL Truncation Settings */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: '#09090b',
          borderRadius: 10,
          padding: 12,
          borderWidth: 1,
          borderColor: '#27272a',
          gap: 6,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <text style={{ fontSize: 13, fontWeight: 'bold', color: '#93c5fd' }}>
              💎 Google Gemma Open Models
            </text>
            <div style={{ height: 2 }} />
            <text style={{ fontSize: 11, color: '#71717a' }}>
              EmbeddingGemma (300M, 768-dim with MRL) · Gemma 4 E2B (2B active)
            </text>
          </div>
          <div
            style={{
              paddingTop: 3,
              paddingBottom: 3,
              paddingLeft: 8,
              paddingRight: 8,
              backgroundColor: '#1e3a8a',
              borderRadius: 6,
            }}
          >
            <text style={{ fontSize: 10, color: '#93c5fd', fontWeight: 'bold' }}>
              MRL 256-DIM ACTIVE
            </text>
          </div>
        </div>

        {onOpenModels && (
          <div
            onClick={() => {
              onClose();
              onOpenModels();
            }}
            style={{
              cursor: 'pointer',
              marginTop: 6,
              paddingTop: 6,
              paddingBottom: 6,
              paddingLeft: 10,
              paddingRight: 10,
              backgroundColor: '#1e293b',
              borderWidth: 1,
              borderColor: '#334155',
              borderRadius: 6,
              display: 'flex',
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <text style={{ fontSize: 11, color: '#94a3b8' }}>
              Manage weights: MiniLM, Gemma, SmolLM2, SmolVLM2, Whisper
            </text>
            <text style={{ fontSize: 11, color: '#60a5fa', fontWeight: 'bold' }}>
              Download / Manage Models ➔
            </text>
          </div>
        )}
      </div>

      {/* fsearch & Trigram Acceleration */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: '#09090b',
          borderRadius: 10,
          padding: 12,
          borderWidth: 1,
          borderColor: '#27272a',
          gap: 6,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <text style={{ fontSize: 13, fontWeight: 'bold', color: '#fdba74' }}>
              ⚡ fsearch Trigram Index & Bloom Filter
            </text>
            <div style={{ height: 2 }} />
            <text style={{ fontSize: 11, color: '#71717a' }}>
              Sub-millisecond filename and content grepping (&lt;1ms over thousands of files)
            </text>
          </div>
          <div
            style={{
              paddingTop: 3,
              paddingBottom: 3,
              paddingLeft: 8,
              paddingRight: 8,
              backgroundColor: '#431407',
              borderRadius: 6,
            }}
          >
            <text style={{ fontSize: 10, color: '#fb923c', fontWeight: 'bold' }}>
              ACCELERATED
            </text>
          </div>
        </div>
      </div>

      {/* PGX Database Section */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: '#09090b',
          borderRadius: 10,
          padding: 12,
          borderWidth: 1,
          borderColor: '#27272a',
          gap: 8,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <text style={{ fontSize: 13, fontWeight: 'bold', color: '#c7d2fe' }}>
              🐘 PGX Ephemeral Database Branching (pgx.dev)
            </text>
            <div style={{ height: 2 }} />
            <text style={{ fontSize: 11, color: '#71717a' }}>
              Sub-millisecond copy-on-write Postgres branches for agent sandboxing
            </text>
          </div>
          <div
            onClick={() => setEnablePgxSandbox(!enablePgxSandbox)}
            style={{
              cursor: 'pointer',
              paddingTop: 4,
              paddingBottom: 4,
              paddingLeft: 10,
              paddingRight: 10,
              backgroundColor: enablePgxSandbox ? '#4338ca' : '#27272a',
              borderRadius: 6,
            }}
          >
            <text style={{ fontSize: 11, color: '#ffffff', fontWeight: 'bold' }}>
              {enablePgxSandbox ? 'ENABLED' : 'DISABLED'}
            </text>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
          <text style={{ fontSize: 11, color: '#a1a1aa', fontFamily: 'monospace' }}>
            Base Template: {pgxConfig.base_template}
          </text>
          <text style={{ fontSize: 11, color: '#a1a1aa', fontFamily: 'monospace' }}>
            Endpoint: {pgxConfig.host}:{pgxConfig.port}
          </text>
        </div>
      </div>

      {/* Action Footer */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'flex-end',
          gap: 10,
          borderTopWidth: 1,
          borderColor: '#27272a',
          paddingTop: 12,
        }}
      >
        <div
          onClick={onClose}
          style={{
            cursor: 'pointer',
            paddingTop: 8,
            paddingBottom: 8,
            paddingLeft: 16,
            paddingRight: 16,
            backgroundColor: '#27272a',
            borderRadius: 8,
          }}
        >
          <text style={{ fontSize: 12, color: '#a1a1aa' }}>Cancel</text>
        </div>
        <div
          onClick={handleSave}
          style={{
            cursor: 'pointer',
            paddingTop: 8,
            paddingBottom: 8,
            paddingLeft: 20,
            paddingRight: 20,
            backgroundColor: '#3b82f6',
            borderRadius: 8,
          }}
        >
          <text style={{ fontSize: 12, color: '#ffffff', fontWeight: 'bold' }}>
            Save Preferences
          </text>
        </div>
      </div>
    </div>
  );
}
