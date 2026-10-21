import React, { useState } from 'react';

interface CommandBarProps {
  onSearch: (dir: string, prompt: string) => void;
  onBrowse: () => void;
  selectedDirectory: string;
  isProcessing: boolean;
}

export function CommandBar({
  onSearch,
  onBrowse,
  selectedDirectory,
  isProcessing,
}: CommandBarProps) {
  const [prompt, setPrompt] = useState('Organize by file type and sort documents');

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!prompt.trim() || isProcessing) return;
    onSearch(selectedDirectory, prompt);
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        maxWidth: 580,
        backgroundColor: '#18181b',
        borderWidth: 1,
        borderColor: '#27272a',
        borderRadius: 14,
        padding: 12,
        boxShadow: {
          offsetX: 0,
          offsetY: 10,
          blurRadius: 25,
          spreadRadius: 0,
          color: '#00000066',
        },
        gap: 10,
      }}
    >
      {/* Path selector row */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: '#09090b',
          borderRadius: 8,
          paddingTop: 6,
          paddingBottom: 6,
          paddingLeft: 12,
          paddingRight: 12,
          borderWidth: 1,
          borderColor: '#27272a',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            overflow: 'hidden',
          }}
        >
          <text style={{ fontSize: 13, color: '#a1a1aa' }}>📁</text>
          <text
            style={{
              fontSize: 12,
              color: '#e4e4e7',
              fontFamily: 'monospace',
            }}
          >
            {selectedDirectory}
          </text>
        </div>
        <div
          onClick={onBrowse}
          style={{
            cursor: 'pointer',
            paddingTop: 2,
            paddingBottom: 2,
            paddingLeft: 8,
            paddingRight: 8,
            backgroundColor: '#27272a',
            borderRadius: 6,
          }}
        >
          <text style={{ fontSize: 11, color: '#f4f4f5' }}>Change</text>
        </div>
      </div>

      {/* Natural Language Prompt Row */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <input
          value={prompt}
          onChange={(e: any) => setPrompt(e.target.value)}
          placeholder="Enter prompt e.g., 'Organize messy downloads'..."
          style={{
            flexGrow: 1,
            backgroundColor: '#09090b',
            borderWidth: 1,
            borderColor: '#27272a',
            borderRadius: 8,
            paddingTop: 8,
            paddingBottom: 8,
            paddingLeft: 12,
            paddingRight: 12,
            color: '#ffffff',
            fontSize: 13,
          }}
        />

        <div
          onClick={() => handleSubmit()}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            paddingTop: 8,
            paddingBottom: 8,
            paddingLeft: 16,
            paddingRight: 16,
            backgroundColor: isProcessing ? '#4b5563' : '#3b82f6',
            borderRadius: 8,
            cursor: isProcessing ? 'auto' : 'pointer',
          }}
        >
          <text style={{ color: '#ffffff', fontSize: 12, fontWeight: 'bold' }}>
            {isProcessing ? 'Analyzing…' : 'Plan'}
          </text>
        </div>
      </div>
    </div>
  );
}
