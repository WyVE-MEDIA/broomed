import { describe, it, expect } from 'bun:test';
import { NeuralWeightsClient, DEFAULT_MODEL_TARGETS } from '../src/lib/neural';
import { BroomedUpdater } from '../src/lib/updater';

describe('Neural Weights Lifecycle Manager', () => {
  it('exposes all 5 curated local model targets', () => {
    const client = new NeuralWeightsClient();
    const targets = client.getTargets();

    expect(targets.length).toBe(5);
    const ids = targets.map((t) => t.id);
    expect(ids).toContain('all-MiniLM-L6-v2');
    expect(ids).toContain('embedding-gemma-300m');
    expect(ids).toContain('smollm2-360m');
    expect(ids).toContain('smolvlm2-256m');
    expect(ids).toContain('whisper-tiny');
  });

  it('reports initial NotDownloaded status for targets', async () => {
    const client = new NeuralWeightsClient();
    const status = await client.getStatus('embedding-gemma-300m');
    expect(status.status).toBe('NotDownloaded');
  });

  it('streams download progress with accurate byte calculations', async () => {
    const client = new NeuralWeightsClient();
    const progressUpdates: number[] = [];

    const success = await client.startDownload('all-MiniLM-L6-v2', (progress, downloaded, total) => {
      progressUpdates.push(progress);
      expect(downloaded).toBeLessThanOrEqual(total);
    });

    expect(success).toBe(true);
    expect(progressUpdates.length).toBeGreaterThan(0);
    expect(progressUpdates[progressUpdates.length - 1]).toBe(1.0);

    const finalStatus = await client.getStatus('all-MiniLM-L6-v2');
    expect(finalStatus.status).toBe('Ready');
    if (finalStatus.status === 'Ready') {
      expect(finalStatus.size_bytes).toBe(90_868_376);
      expect(finalStatus.path).toContain('model.safetensors');
    }
  });

  it('supports model deletion and reverts status to NotDownloaded', async () => {
    const client = new NeuralWeightsClient();
    await client.startDownload('whisper-tiny');
    let status = await client.getStatus('whisper-tiny');
    expect(status.status).toBe('Ready');

    await client.deleteModel('whisper-tiny');
    status = await client.getStatus('whisper-tiny');
    expect(status.status).toBe('NotDownloaded');
  });
});

describe('Auto-Updater Semver Engine', () => {
  const updater = new BroomedUpdater('warhammered/broomed', '0.1.0');

  it('parses semver strings into numeric tuples', () => {
    expect(updater.parseSemver('0.1.0')).toEqual([0, 1, 0]);
    expect(updater.parseSemver('v1.2.3')).toEqual([1, 2, 3]);
    expect(updater.parseSemver('2.0')).toEqual([2, 0, 0]);
  });

  it('correctly compares version increments', () => {
    expect(updater.isNewer('0.1.1', '0.1.0')).toBe(true);
    expect(updater.isNewer('0.2.0', '0.1.9')).toBe(true);
    expect(updater.isNewer('1.0.0', '0.9.9')).toBe(true);
    expect(updater.isNewer('v1.0.1', '1.0.0')).toBe(true);

    // Not newer
    expect(updater.isNewer('0.1.0', '0.1.0')).toBe(false);
    expect(updater.isNewer('0.0.9', '0.1.0')).toBe(false);
    expect(updater.isNewer('0.0.1', '1.0.0')).toBe(false);
  });
});
