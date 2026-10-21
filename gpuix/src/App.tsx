import React, { useState, useEffect } from 'react';
import type {
  MascotState,
  PlanPreview,
  JournalEntry,
  HardwareInfo,
  AiMode,
} from './lib/types';
import { bridge } from './lib/bridge';
import { MascotWidget } from './components/MascotWidget';
import { CommandBar } from './components/CommandBar';
import { PlanOverlay } from './components/PlanOverlay';
import { HistoryDrawer } from './components/HistoryDrawer';
import { SettingsModal } from './components/SettingsModal';
import { ModelManagerModal } from './components/ModelManagerModal';
import { HardwareBadge } from './components/HardwareBadge';

export function App() {
  const [selectedDirectory, setSelectedDirectory] = useState('~/Downloads');
  const [mascotState, setMascotState] = useState<MascotState>('idle');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);

  const [activePlan, setActivePlan] = useState<PlanPreview | null>(null);
  const [journalHistory, setJournalHistory] = useState<JournalEntry[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showModels, setShowModels] = useState(false);
  const [aiMode, setAiMode] = useState<AiMode>('local');
  const [hardwareInfo, setHardwareInfo] = useState<HardwareInfo>({
    tier: 'tier1_accel',
    label: 'Tier 1 GPU Accel',
    concurrency: 4,
    gpu_available: true,
    neural_engine: false,
  });

  useEffect(() => {
    bridge.getHardwareInfo().then(setHardwareInfo);
  }, []);

  // Handle Planning
  const handlePlan = async (dir: string, prompt: string) => {
    setIsProcessing(true);
    setMascotState('scanning');

    try {
      setTimeout(() => setMascotState('thinking'), 400);

      const plan = await bridge.generatePlan(dir, prompt);
      setActivePlan(plan);
      setMascotState('found');
    } catch (err) {
      setMascotState('error');
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle Plan Execution
  const handleExecute = async () => {
    if (!activePlan) return;
    setIsExecuting(true);
    setMascotState('organizing');

    try {
      const res = await bridge.executePlan(activePlan);
      setJournalHistory((prev) => [...prev, ...res.journalEntries]);
      setMascotState('success');
      setTimeout(() => {
        setActivePlan(null);
        setMascotState('idle');
      }, 1500);
    } catch (err) {
      setMascotState('error');
    } finally {
      setIsExecuting(false);
    }
  };

  // Handle PGX Ephemeral Simulation
  const handleSimulatePgx = async () => {
    if (!activePlan) return;
    setMascotState('thinking');
    const pgx = bridge.getPgxClient();
    const report = await pgx.simulateAgentSandbox('agent_gpuix_turn', activePlan.operations);
    alert(`[PGX Ephemeral Sandbox]\nBranch: ${report.branch.database_name}\nConnection: ${report.branch.connection_string}\nStatus: Verified (${report.staged_operations} ops)`);
    setMascotState('curious');
  };

  // Handle Undo Last
  const handleUndo = async () => {
    setIsUndoing(true);
    try {
      await bridge.undoLastJournal(journalHistory);
      setJournalHistory([...journalHistory]);
      setMascotState('success');
      setTimeout(() => setMascotState('idle'), 1000);
    } finally {
      setIsUndoing(false);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        backgroundColor: '#09090b',
        color: '#f4f4f5',
        fontFamily: 'sans-serif',
        padding: 24,
        overflow: 'hidden',
      }}
    >
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 20,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <text style={{ fontSize: 22 }}>🧹</text>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <text style={{ fontSize: 16, fontWeight: 'bold', color: '#ffffff' }}>
              Broomed
            </text>
            <text style={{ fontSize: 11, color: '#71717a' }}>
              Local-First AI File Organizer (GPUIX + GPUI)
            </text>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <HardwareBadge info={hardwareInfo} />

          <div
            onClick={() => setShowHistory(!showHistory)}
            style={{
              cursor: 'pointer',
              paddingTop: 6,
              paddingBottom: 6,
              paddingLeft: 12,
              paddingRight: 12,
              backgroundColor: '#18181b',
              borderWidth: 1,
              borderColor: '#27272a',
              borderRadius: 8,
            }}
          >
            <text style={{ fontSize: 12, color: '#e4e4e7' }}>
              🕒 History ({journalHistory.length})
            </text>
          </div>

          <div
            onClick={() => setShowModels(!showModels)}
            style={{
              cursor: 'pointer',
              paddingTop: 6,
              paddingBottom: 6,
              paddingLeft: 12,
              paddingRight: 12,
              backgroundColor: '#18181b',
              borderWidth: 1,
              borderColor: '#27272a',
              borderRadius: 8,
            }}
          >
            <text style={{ fontSize: 12, color: '#e4e4e7' }}>🧠 Models</text>
          </div>

          <div
            onClick={() => setShowSettings(!showSettings)}
            style={{
              cursor: 'pointer',
              paddingTop: 6,
              paddingBottom: 6,
              paddingLeft: 12,
              paddingRight: 12,
              backgroundColor: '#18181b',
              borderWidth: 1,
              borderColor: '#27272a',
              borderRadius: 8,
            }}
          >
            <text style={{ fontSize: 12, color: '#e4e4e7' }}>⚙️ Settings</text>
          </div>
        </div>
      </div>

      {/* Main Center Stage */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          flexGrow: 1,
          gap: 24,
          position: 'relative',
        }}
      >
        {/* Mascot Centerpiece */}
        <MascotWidget
          state={mascotState}
          onClick={() => {
            if (!activePlan) {
              setMascotState((s) => (s === 'sleeping' ? 'idle' : 'curious'));
            }
          }}
          pendingCount={activePlan ? 1 : 0}
        />

        {/* Command Bar */}
        <CommandBar
          selectedDirectory={selectedDirectory}
          onSearch={handlePlan}
          onBrowse={() => {
            const chosen = prompt('Enter directory path:', selectedDirectory);
            if (chosen) setSelectedDirectory(chosen);
          }}
          isProcessing={isProcessing}
        />

        {/* Active Plan Modal Overlay */}
        {activePlan && (
          <div
            style={{
              position: 'absolute',
              top: 10,
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            <PlanOverlay
              plan={activePlan}
              onExecute={handleExecute}
              onSimulatePgx={handleSimulatePgx}
              onClose={() => setActivePlan(null)}
              isExecuting={isExecuting}
            />
          </div>
        )}

        {/* History Drawer Modal */}
        {showHistory && (
          <div
            style={{
              position: 'absolute',
              top: 20,
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            <HistoryDrawer
              entries={journalHistory}
              onUndoLast={handleUndo}
              onClose={() => setShowHistory(false)}
              isUndoing={isUndoing}
            />
          </div>
        )}

        {/* Settings Modal */}
        {showSettings && (
          <div
            style={{
              position: 'absolute',
              top: 20,
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            <SettingsModal
              currentMode={aiMode}
              onModeChange={setAiMode}
              pgxConfig={bridge.getPgxClient().getConfig()}
              onClose={() => setShowSettings(false)}
              onOpenModels={() => setShowModels(true)}
            />
          </div>
        )}

        {/* Neural Models Manager Modal */}
        {showModels && (
          <div
            style={{
              position: 'absolute',
              top: 20,
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            <ModelManagerModal onClose={() => setShowModels(false)} />
          </div>
        )}
      </div>

      {/* Footer Info */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderTopWidth: 1,
          borderColor: '#18181b',
          paddingTop: 12,
        }}
      >
        <text style={{ fontSize: 11, color: '#52525b' }}>
          GPUIX Direct GPU Rendering · Zed GPUI Engine · Zero Chromium/WebView Overhead
        </text>
        <text style={{ fontSize: 11, color: '#52525b' }}>
          Storage: SQLite (Local) + PGX (Ephemeral pgx.dev)
        </text>
      </div>
    </div>
  );
}
