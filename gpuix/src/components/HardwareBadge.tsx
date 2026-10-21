import React from 'react';
import type { HardwareInfo } from '../lib/types';

interface HardwareBadgeProps {
  info: HardwareInfo;
}

export function HardwareBadge({ info }: HardwareBadgeProps) {
  const isGpu = info.tier === 'tier2_gpu' || info.gpu_available;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        paddingTop: 4,
        paddingBottom: 4,
        paddingLeft: 10,
        paddingRight: 10,
        backgroundColor: '#18181b',
        borderWidth: 1,
        borderColor: '#27272a',
        borderRadius: 9999,
        gap: 6,
      }}
    >
      <div
        style={{
          width: 8,
          height: 8,
          borderRadius: 4,
          backgroundColor: isGpu ? '#22c55e' : '#eab308',
        }}
      />
      <text
        style={{
          fontSize: 11,
          fontWeight: 'bold',
          color: '#a1a1aa',
          fontFamily: 'monospace',
        }}
      >
        {isGpu ? 'GPU ACCELERATED (GPUI)' : 'CPU TIER 0'}
      </text>
    </div>
  );
}
