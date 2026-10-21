import React from 'react';
import type { JournalEntry } from '../lib/types';

interface HistoryDrawerProps {
  entries: JournalEntry[];
  onUndoLast: () => void;
  onClose: () => void;
  isUndoing: boolean;
}

export function HistoryDrawer({
  entries,
  onUndoLast,
  onClose,
  isUndoing,
}: HistoryDrawerProps) {
  const appliedEntries = entries.filter((e) => e.status === 'applied');

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        maxWidth: 640,
        backgroundColor: '#18181b',
        borderWidth: 1,
        borderColor: '#27272a',
        borderRadius: 14,
        padding: 16,
        gap: 12,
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
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <text style={{ fontSize: 14, fontWeight: 'bold', color: '#ffffff' }}>
            🕒 Reversible Journal History
          </text>
          <div
            style={{
              paddingTop: 2,
              paddingBottom: 2,
              paddingLeft: 8,
              paddingRight: 8,
              backgroundColor: '#27272a',
              borderRadius: 9999,
            }}
          >
            <text style={{ fontSize: 11, color: '#a1a1aa' }}>
              {entries.length} recorded
            </text>
          </div>
        </div>

        <div
          onClick={onClose}
          style={{
            cursor: 'pointer',
            paddingTop: 2,
            paddingBottom: 2,
            paddingLeft: 6,
            paddingRight: 6,
            backgroundColor: '#27272a',
            borderRadius: 6,
          }}
        >
          <text style={{ fontSize: 11, color: '#a1a1aa' }}>✕</text>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          maxHeight: 220,
          overflow: 'hidden',
          gap: 6,
        }}
      >
        {entries.length === 0 ? (
          <div
            style={{
              padding: 20,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <text style={{ color: '#71717a', fontSize: 12 }}>
              No operations in history yet. Plans executed here are journaled with undo.
            </text>
          </div>
        ) : (
          entries.map((item) => (
            <div
              key={item.id}
              style={{
                display: 'flex',
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingTop: 6,
                paddingBottom: 6,
                paddingLeft: 10,
                paddingRight: 10,
                backgroundColor: '#09090b',
                borderRadius: 6,
                borderWidth: 1,
                borderColor: '#27272a',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                }}
              >
                <text
                  style={{
                    fontSize: 12,
                    color: item.status === 'applied' ? '#e4e4e7' : '#71717a',
                    fontFamily: 'monospace',
                  }}
                >
                  {item.source_path.split('/').pop()} → {item.destination_path.split('/').pop()}
                </text>
                <text style={{ fontSize: 10, color: '#71717a' }}>
                  {new Date(item.timestamp).toLocaleTimeString()}
                </text>
              </div>

              <div
                style={{
                  paddingTop: 2,
                  paddingBottom: 2,
                  paddingLeft: 6,
                  paddingRight: 6,
                  borderRadius: 4,
                  backgroundColor:
                    item.status === 'applied' ? '#14532d' : '#3f3f46',
                }}
              >
                <text
                  style={{
                    fontSize: 10,
                    color: item.status === 'applied' ? '#86efac' : '#d4d4d8',
                  }}
                >
                  {item.status.toUpperCase()}
                </text>
              </div>
            </div>
          ))
        )}
      </div>

      {appliedEntries.length > 0 && (
        <div
          onClick={onUndoLast}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            paddingTop: 8,
            paddingBottom: 8,
            paddingLeft: 14,
            paddingRight: 14,
            backgroundColor: isUndoing ? '#4b5563' : '#ef4444',
            borderRadius: 8,
            cursor: isUndoing ? 'auto' : 'pointer',
          }}
        >
          <text style={{ color: '#ffffff', fontSize: 12, fontWeight: 'bold' }}>
            {isUndoing ? 'Reversing…' : '⤺ Undo Last Operation'}
          </text>
        </div>
      )}
    </div>
  );
}
