import React, { useState, useEffect } from 'react';
import {
  neuralClient,
  DEFAULT_MODEL_TARGETS,
  type ModelDownloadTarget,
  type ModelStatus,
} from '../lib/neural';

interface ModelManagerModalProps {
  onClose: () => void;
}

export function ModelManagerModal({ onClose }: ModelManagerModalProps) {
  const [statuses, setStatuses] = useState<Record<string, ModelStatus>>({});
  const [downloadingIds, setDownloadingIds] = useState<Set<string>>(new Set());

  const refreshStatuses = async () => {
    const updated: Record<string, ModelStatus> = {};
    for (const target of DEFAULT_MODEL_TARGETS) {
      updated[target.id] = await neuralClient.getStatus(target.id);
    }
    setStatuses(updated);
  };

  useEffect(() => {
    refreshStatuses();
    const interval = setInterval(refreshStatuses, 300);
    return () => clearInterval(interval);
  }, []);

  const handleDownload = async (targetId: string) => {
    setDownloadingIds((prev) => new Set(prev).add(targetId));
    await neuralClient.startDownload(targetId, () => {
      refreshStatuses();
    });
    setDownloadingIds((prev) => {
      const next = new Set(prev);
      next.delete(targetId);
      return next;
    });
    refreshStatuses();
  };

  const handleCancel = (targetId: string) => {
    neuralClient.cancelDownload(targetId);
    setDownloadingIds((prev) => {
      const next = new Set(prev);
      next.delete(targetId);
      return next;
    });
    refreshStatuses();
  };

  const handleDelete = async (targetId: string) => {
    await neuralClient.deleteModel(targetId);
    refreshStatuses();
  };

  const formatBytes = (bytes: number) => {
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(0)} MB`;
  };

  const getModalityColor = (modality: string) => {
    switch (modality) {
      case 'Embedding':
        return { bg: '#1e3a8a33', border: '#3b82f6', text: '#93c5fd' };
      case 'TextReasoning':
        return { bg: '#3b076433', border: '#a855f7', text: '#d8b4fe' };
      case 'Vision':
        return { bg: '#14532d33', border: '#22c55e', text: '#86efac' };
      case 'Audio':
        return { bg: '#7c2d1233', border: '#ea580c', text: '#fdba74' };
      default:
        return { bg: '#27272a', border: '#3f3f46', text: '#d4d4d8' };
    }
  };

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
          offsetY: 25,
          blurRadius: 50,
          spreadRadius: 0,
          color: '#000000aa',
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
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <text style={{ fontSize: 16, fontWeight: 'bold', color: '#ffffff' }}>
            🧠 Local Neural Weights Manager
          </text>
          <text style={{ fontSize: 11, color: '#71717a' }}>
            On-device zero-latency models for semantic sorting, reasoning, and offline vision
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
          <text style={{ fontSize: 12, color: '#a1a1aa' }}>✕</text>
        </div>
      </div>

      {/* Model Cards List */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          maxHeight: 460,
          overflow: 'hidden',
        }}
      >
        {DEFAULT_MODEL_TARGETS.map((target) => {
          const st = statuses[target.id] || { status: 'NotDownloaded' };
          const colors = getModalityColor(target.modality);
          const isDownloading = st.status === 'Downloading';
          const isReady = st.status === 'Ready';

          return (
            <div
              key={target.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: '#09090b',
                borderRadius: 10,
                padding: 12,
                borderWidth: 1,
                borderColor: isReady ? '#1e3a8a' : '#27272a',
                gap: 8,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexGrow: 1 }}>
                  <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <text style={{ fontSize: 13, fontWeight: 'bold', color: '#f4f4f5' }}>
                      {target.name}
                    </text>
                    <div
                      style={{
                        paddingTop: 2,
                        paddingBottom: 2,
                        paddingLeft: 6,
                        paddingRight: 6,
                        backgroundColor: colors.bg,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 4,
                      }}
                    >
                      <text style={{ fontSize: 9, fontWeight: 'bold', color: colors.text }}>
                        {target.modality.toUpperCase()}
                      </text>
                    </div>
                    <text style={{ fontSize: 11, color: '#71717a' }}>
                      ({formatBytes(target.expected_bytes)})
                    </text>
                  </div>
                  <text style={{ fontSize: 11, color: '#a1a1aa' }}>
                    {target.description}
                  </text>
                </div>

                {/* Status Action Buttons */}
                <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {isReady ? (
                    <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <div
                        style={{
                          paddingTop: 4,
                          paddingBottom: 4,
                          paddingLeft: 8,
                          paddingRight: 8,
                          backgroundColor: '#064e3b33',
                          borderWidth: 1,
                          borderColor: '#059669',
                          borderRadius: 6,
                        }}
                      >
                        <text style={{ fontSize: 11, color: '#34d399', fontWeight: 'bold' }}>
                          ✓ INSTALLED
                        </text>
                      </div>
                      <div
                        onClick={() => handleDelete(target.id)}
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
                        <text style={{ fontSize: 11, color: '#f87171' }}>🗑️</text>
                      </div>
                    </div>
                  ) : isDownloading ? (
                    <div
                      onClick={() => handleCancel(target.id)}
                      style={{
                        cursor: 'pointer',
                        paddingTop: 6,
                        paddingBottom: 6,
                        paddingLeft: 12,
                        paddingRight: 12,
                        backgroundColor: '#7f1d1d',
                        borderRadius: 6,
                      }}
                    >
                      <text style={{ fontSize: 11, color: '#fca5a5', fontWeight: 'bold' }}>
                        Cancel
                      </text>
                    </div>
                  ) : (
                    <div
                      onClick={() => handleDownload(target.id)}
                      style={{
                        cursor: 'pointer',
                        paddingTop: 6,
                        paddingBottom: 6,
                        paddingLeft: 14,
                        paddingRight: 14,
                        backgroundColor: '#2563eb',
                        borderRadius: 6,
                      }}
                    >
                      <text style={{ fontSize: 11, color: '#ffffff', fontWeight: 'bold' }}>
                        Download
                      </text>
                    </div>
                  )}
                </div>
              </div>

              {/* Download Progress Bar if downloading */}
              {isDownloading && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
                  <div
                    style={{
                      width: '100%',
                      height: 6,
                      backgroundColor: '#27272a',
                      borderRadius: 3,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.round(st.progress * 100)}%`,
                        height: 6,
                        backgroundColor: '#3b82f6',
                        borderRadius: 3,
                      }}
                    />
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                    }}
                  >
                    <text style={{ fontSize: 10, color: '#60a5fa' }}>
                      Streaming weights: {Math.round(st.progress * 100)}%
                    </text>
                    <text style={{ fontSize: 10, color: '#71717a' }}>
                      {formatBytes(st.downloaded)} / {formatBytes(st.total)}
                    </text>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer Info */}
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
        <text style={{ fontSize: 11, color: '#71717a' }}>
          Weights stored in ~/.broomed/models with BLAKE3 verification
        </text>
        <div
          onClick={onClose}
          style={{
            cursor: 'pointer',
            paddingTop: 6,
            paddingBottom: 6,
            paddingLeft: 16,
            paddingRight: 16,
            backgroundColor: '#27272a',
            borderRadius: 6,
          }}
        >
          <text style={{ fontSize: 12, color: '#ffffff', fontWeight: 'bold' }}>
            Done
          </text>
        </div>
      </div>
    </div>
  );
}
