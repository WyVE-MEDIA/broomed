import type { MascotState } from './types';

export interface MascotContext {
  scanRunning: boolean;
  aiThinking: boolean;
  hasResults: boolean;
  organizing: boolean;
  waitingConfirmation: boolean;
  error: boolean;
  offline: boolean;
}

export function computeMascotState(ctx: MascotContext): MascotState {
  if (ctx.error) return 'error';
  if (ctx.offline) return 'sleeping';
  if (ctx.organizing) return 'organizing';
  if (ctx.aiThinking) return 'thinking';
  if (ctx.scanRunning) return 'scanning';
  if (ctx.waitingConfirmation) return 'curious';
  if (ctx.hasResults) return 'found';
  return 'idle';
}

export const MASCOT_METADATA: Record<
  MascotState,
  { emoji: string; title: string; hint: string; themeColor: string }
> = {
  idle: {
    emoji: '🧹',
    title: 'Broomed Ready',
    hint: 'Drag a folder or enter a prompt',
    themeColor: '#38bdf8',
  },
  scanning: {
    emoji: '🔍',
    title: 'Scanning Directory…',
    hint: 'Traversing directory with safety budget',
    themeColor: '#facc15',
  },
  thinking: {
    emoji: '🧠',
    title: 'AI Analyzing Files…',
    hint: 'Classifying types & generating categories',
    themeColor: '#a855f7',
  },
  curious: {
    emoji: '🧐',
    title: 'Reviewing Plan',
    hint: 'Inspect suggested moves before execution',
    themeColor: '#fb923c',
  },
  found: {
    emoji: '✨',
    title: 'Organization Plan Ready',
    hint: 'Click review to see proposed changes',
    themeColor: '#34d399',
  },
  organizing: {
    emoji: '⚡',
    title: 'Executing Plan…',
    hint: 'Moving files atomically with undo journal',
    themeColor: '#60a5fa',
  },
  success: {
    emoji: '🎉',
    title: 'Directory Organized!',
    hint: 'All changes journaled and reversible',
    themeColor: '#10b981',
  },
  warning: {
    emoji: '⚠️',
    title: 'Attention Needed',
    hint: 'Some items require confirmation',
    themeColor: '#f59e0b',
  },
  error: {
    emoji: '❌',
    title: 'Operation Failed',
    hint: 'Check logs or permission errors',
    themeColor: '#ef4444',
  },
  sleeping: {
    emoji: '💤',
    title: 'Idle / Offline',
    hint: 'Local mode active',
    themeColor: '#94a3b8',
  },
};
