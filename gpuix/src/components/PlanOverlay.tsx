import React from 'react';
import type { PlanPreview } from '../lib/types';

interface PlanOverlayProps {
  plan: PlanPreview;
  onExecute: () => void;
  onSimulatePgx: () => void;
  onClose: () => void;
  isExecuting: boolean;
}

export function PlanOverlay({
  plan,
  onExecute,
  onSimulatePgx,
  onClose,
  isExecuting,
}: PlanOverlayProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        maxWidth: 720,
        backgroundColor: '#18181b',
        borderWidth: 1,
        borderColor: '#3f3f46',
        borderRadius: 16,
        padding: 20,
        boxShadow: {
          offsetX: 0,
          offsetY: 20,
          blurRadius: 40,
          spreadRadius: 0,
          color: '#00000099',
        },
        gap: 16,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottomWidth: 1,
          borderColor: '#27272a',
          paddingBottom: 12,
        }}
      >
        <div>
          <text
            style={{
              fontSize: 16,
              fontWeight: 'bold',
              color: '#ffffff',
            }}
          >
            📋 Proposed Organization Plan
          </text>
          <div style={{ height: 4 }} />
          <text style={{ fontSize: 12, color: '#a1a1aa' }}>
            {plan.total_files} files inspected · {plan.high_confidence_count} high-confidence · ~{plan.estimated_duration_ms}ms execution
          </text>
        </div>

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
          <text style={{ fontSize: 12, color: '#a1a1aa' }}>✕ Close</text>
        </div>
      </div>

      {/* Operations List */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          maxHeight: 280,
          overflow: 'hidden',
          gap: 8,
        }}
      >
        {plan.operations.map((op) => (
          <div
            key={op.id}
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#09090b',
              paddingTop: 8,
              paddingBottom: 8,
              paddingLeft: 12,
              paddingRight: 12,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: '#27272a',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                flexGrow: 1,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <text
                  style={{
                    fontSize: 12,
                    color: '#ef4444',
                    fontFamily: 'monospace',
                  }}
                >
                  - {op.source_path.split('/').pop()}
                </text>
                <text style={{ fontSize: 12, color: '#71717a' }}>→</text>
                <text
                  style={{
                    fontSize: 12,
                    color: '#22c55e',
                    fontFamily: 'monospace',
                  }}
                >
                  + {op.destination_path.replace(plan.base_directory, '')}
                </text>
              </div>
              <text style={{ fontSize: 11, color: '#71717a', marginTop: 2 }}>
                {op.category} · {op.reason}
              </text>
            </div>

            <div
              style={{
                paddingTop: 2,
                paddingBottom: 2,
                paddingLeft: 8,
                paddingRight: 8,
                borderRadius: 9999,
                backgroundColor:
                  op.confidence >= 0.9 ? '#14532d' : '#713f12',
              }}
            >
              <text
                style={{
                  fontSize: 10,
                  fontWeight: 'bold',
                  color: op.confidence >= 0.9 ? '#4ade80' : '#facc15',
                }}
              >
                {Math.round(op.confidence * 100)}%
              </text>
            </div>
          </div>
        ))}
      </div>

      {/* Action Footer */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderTopWidth: 1,
          borderColor: '#27272a',
          paddingTop: 12,
        }}
      >
        {/* PGX Sandboxing Button */}
        <div
          onClick={onSimulatePgx}
          style={{
            cursor: 'pointer',
            paddingTop: 8,
            paddingBottom: 8,
            paddingLeft: 14,
            paddingRight: 14,
            backgroundColor: '#1e1b4b',
            borderWidth: 1,
            borderColor: '#4338ca',
            borderRadius: 8,
          }}
        >
          <text style={{ color: '#a5b4fc', fontSize: 12, fontWeight: 'bold' }}>
            ⚡ Dry-Run in PGX Branch (pgx.dev)
          </text>
        </div>

        {/* Execute Button */}
        <div
          onClick={onExecute}
          style={{
            cursor: isExecuting ? 'auto' : 'pointer',
            paddingTop: 8,
            paddingBottom: 8,
            paddingLeft: 18,
            paddingRight: 18,
            backgroundColor: isExecuting ? '#4b5563' : '#22c55e',
            borderRadius: 8,
          }}
        >
          <text style={{ color: '#ffffff', fontSize: 13, fontWeight: 'bold' }}>
            {isExecuting ? 'Applying Moves…' : '✓ Execute Atomic Plan'}
          </text>
        </div>
      </div>
    </div>
  );
}
