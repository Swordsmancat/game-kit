/**
 * Faithful snapshot save, load, and fork helpers.
 * Restores complete history, checkpoints, events, initialState, and active/pending tuning overrides;
 * forked sessions start cleanly at actionIndex = 0 from the snapshot state.
 */
import { createMemoryStorage } from '@game-kit/core';
import { createTuningSession } from '@game-kit/plugin-tuning/pure';
import type { ManagedSession, SessionSnapshotRecord } from './sessionTypes';

export function createSnapshotRecord(s: ManagedSession, name: string): SessionSnapshotRecord {
  const snap = s.tuning.snapshot();
  return {
    id: name,
    sessionId: s.id,
    scenarioId: s.scenarioId,
    seed: s.seed,
    revision: s.revision,
    actionIndex: s.actionIndex,
    origin: s.origin,
    gameVersion: s.adapter.gameVersion,
    contentVersion: s.adapter.contentVersion,
    configHash: snap.hash,
    recordedHash: s.recordedHash,
    initialOverrides: { ...s.initialOverrides },
    tuningOverrides: { ...snap.activeOverrides },
    pendingOverrides: { ...snap.pendingOverrides },
    initialState: s.initialState,
    state: s.state,
    steps: [...s.steps],
    checkpoints: [...s.checkpoints],
    events: [...s.events],
  };
}

export function applyLoadedSnapshot(s: ManagedSession, snap: SessionSnapshotRecord): void {
  s.previousState = s.state;
  s.scenarioId = snap.scenarioId;
  s.seed = snap.seed;
  s.origin = snap.origin;
  s.initialOverrides = { ...snap.initialOverrides };
  s.recordedHash = snap.recordedHash;
  s.initialState = snap.initialState;
  s.state = snap.state;
  s.actionIndex = snap.actionIndex;
  s.revision += 1;
  s.tuning = createTuningSession(s.adapter.parameters, snap.tuningOverrides, snap.pendingOverrides);
  s.steps.length = 0;
  s.steps.push(...snap.steps);
  s.checkpoints.length = 0;
  s.checkpoints.push(...snap.checkpoints);
  s.events.length = 0;
  s.events.push(...snap.events);
}

export function createForkedSession(
  src: ManagedSession,
  snap: SessionSnapshotRecord,
  newId: string,
): ManagedSession {
  const forkTuning = createTuningSession(src.adapter.parameters, snap.tuningOverrides, snap.pendingOverrides);
  const initialCheckpoint = src.adapter.extractCheckpoint(snap.state);
  const forkSnap: SessionSnapshotRecord = {
    ...snap,
    sessionId: newId,
    revision: 0,
    actionIndex: 0,
    recordedHash: snap.configHash,
    initialOverrides: { ...snap.tuningOverrides },
    initialState: snap.state,
    steps: [],
    checkpoints: [{ stepIndex: 0, value: initialCheckpoint }],
    events: [],
  };
  return {
    id: newId,
    adapter: src.adapter,
    mode: src.mode,
    scenarioId: snap.scenarioId,
    origin: snap.origin,
    seed: snap.seed,
    revision: 0,
    actionIndex: 0,
    paused: false,
    storage: createMemoryStorage(),
    tuning: forkTuning,
    recordedHash: snap.configHash,
    initialOverrides: { ...snap.tuningOverrides },
    initialState: snap.state,
    state: snap.state,
    previousState: snap.state,
    events: [],
    logs: [{ index: 0, level: 'info', message: `Forked from ${src.id}@${snap.id}` }],
    steps: [],
    checkpoints: [{ stepIndex: 0, value: initialCheckpoint }],
    snapshots: new Map([[snap.id, forkSnap]]),
    requestCache: new Map(),
  };
}
