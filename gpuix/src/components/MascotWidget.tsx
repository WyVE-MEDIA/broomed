import React from 'react';
import type { MascotState } from '../lib/types';
import { MASCOT_METADATA } from '../lib/mascot';

interface MascotWidgetProps {
  state: MascotState;
  onClick: () => void;
  pendingCount?: number;
}

export function MascotWidget({
  state,
  onClick,
  pendingCount = 0,
}: MascotWidgetProps) {
  const meta = MASCOT_METADATA[state];

  return (
    <div
      onClick={onClick}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        borderRadius: 20,
        backgroundColor: '#18181b',
        borderWidth: 1.5,
        borderColor: `${meta.themeColor}55`,
        boxShadow: {
          offsetX: 0,
          offsetY: 8,
          blurRadius: 24,
          spreadRadius: 0,
          color: `${meta.themeColor}22`,
        },
        cursor: 'pointer',
        userSelect: 'none',
        position: 'relative',
        width: 140,
        height: 140,
      }}
    >
      {/* Pending Plan Badge */}
      {pendingCount > 0 && (
        <div
          style={{
            position: 'absolute',
            top: -6,
            right: -6,
            backgroundColor: '#3b82f6',
            borderRadius: 12,
            paddingTop: 2,
            paddingBottom: 2,
            paddingLeft: 8,
            paddingRight: 8,
            borderWidth: 2,
            borderColor: '#09090b',
          }}
        >
          <text
            style={{
              color: '#ffffff',
              fontSize: 10,
              fontWeight: 'bold',
            }}
          >
            {pendingCount} PLAN
          </text>
        </div>
      )}

      {/* Mascot Big Icon */}
      <text
        style={{
          fontSize: 54,
          marginBottom: 8,
        }}
      >
        {meta.emoji}
      </text>

      {/* State Label */}
      <div
        style={{
          backgroundColor: `${meta.themeColor}22`,
          paddingTop: 2,
          paddingBottom: 2,
          paddingLeft: 10,
          paddingRight: 10,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: `${meta.themeColor}66`,
        }}
      >
        <text
          style={{
            fontSize: 11,
            fontWeight: 'bold',
            color: meta.themeColor,
          }}
        >
          {state.toUpperCase()}
        </text>
      </div>
    </div>
  );
}
