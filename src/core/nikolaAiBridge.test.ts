import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { GoogleGenAI } from '@google/genai';
import type { ShadowSiSystemState } from '../types/systemState';
import {
  clearModelCooldownsForTest,
  evaluateSafeArithmeticExpression,
  invokeNikolaFreeformChat,
  invokeNikolaTerminalCommand,
  isModelInCooldown,
  markModelRateLimited,
  selectOrderedModels,
} from './nikolaAiBridge';

const sampleState = {
  osName: 'Linux Shadow SI v3.0.0',
  version: '2.0.0-POINT-SINGULARITY',
  kernelVersion: '8.0.0-linux-shadow-si-v2-point',
  allDisconnected: false,
  networkIsolation: { mode: 'STANDARD_DOUBLE_VPN' },
  linux: {
    hostname: 'linux-shadow',
    currentUser: 'root',
    workingDirectory: '/root/linux-shadow-si-v2',
    terminalHistory: [{ id: 't1', command: 'sysinfo', output: 'OK', timestamp: '2026-12-06T00:00:00Z', isRootCommand: false }],
  },
  vllmEngine: {
    modelId: 'Orbital-Shadow-SI-v3.0.0-Omnipoint-405B-PL-EN',
    hostShip: 'Orbital_station',
    primaryHost: 'Orbital_station',
    fallbackHost: 'Lucy_01',
    authorizedOperator: 'Mateusz Mitek',
    ramPinnedGb: 512,
    vramPinnedGb: 128,
    throughputTokensPerSec: 1680,
  },
  fleet: {
    totalVessels: 9,
    combinedReactorGw: 12500,
    vessels: [
      { callsign: 'LUCY-01', status: 'AKTYWNY', reactorGw: 1680 },
      { callsign: 'ORBITAL_STATION', status: 'AKTYWNA_W_UKRYCIU', reactorGw: 2450 },
    ],
    sensorGrid: { totalDetectedObjects: 11 },
  },
  meshHamachi: { onlinePeers: 13, totalPeers: 13, topology: 'FULL_MESH' },
  deployedAssets: [
    { name: 'Orbital_station', meshHamachiIp: '25.240.0.18', status: 'AKTYWNA_W_UKRYCIU' },
  ],
  raidMirror: {
    enabled: true,
    primaryHostName: 'Orbital_station',
    primaryHostIp: '25.240.0.18',
    failoverHostName: 'Lucy_01',
    syncHealthPct: 100,
  },
  nikolaAgent: {
    bridgeStatus: 'CONNECTED_AI_STUDIO',
    bridgeMode: 'AI_STUDIO_PROJECT_SUBAGENT',
    status: 'IDLE',
    totalChangesApplied: 2,
  },
} as unknown as ShadowSiSystemState;

test('model cooldown puts rate-limited models behind healthy fallback models', () => {
  clearModelCooldownsForTest();
  const now = 1_000_000;
  assert.deepEqual(selectOrderedModels(['gemini-4-hydrogen', 'gemini-3.1-flash-lite'], now), [
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ]);
  markModelRateLimited('gemini-4-hydrogen', now);
  assert.equal(isModelInCooldown('gemini-4-hydrogen', now + 1000), true);
  assert.deepEqual(selectOrderedModels(['gemini-4-hydrogen', 'gemini-3.1-flash-lite'], now + 1000), [
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ]);
  clearModelCooldownsForTest();
});

test('invokeNikolaFreeformChat falls back on 429 and returns natural conversation reply', async () => {
  clearModelCooldownsForTest();
  const attempted: string[] = [];
  const fakeAi = {
    models: {
      generateContent: async (req: { model: string }) => {
        attempted.push(req.model);
        if (req.model === 'gemini-4-hydrogen') {
          throw new Error('429 RESOURCE_EXHAUSTED quota exceeded');
        }
        return {
          text: 'Cześć Mateusz! Chętnie pomogę wyjaśnić WebSockety — to pełnodupleksowe połączenie TCP między klientem a serwerem.',
        };
      },
    },
  } as unknown as Pick<GoogleGenAI, 'models'>;

  const res = await invokeNikolaFreeformChat({
    prompt: 'Wyjaśnij mi prosto czym jest WebSocket',
    language: 'pl',
    state: sampleState,
    aiClient: fakeAi,
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.modelUsed, 'gemini-3.1-flash-lite');
    assert.match(res.text, /WebSocket/i);
  }
  assert.deepEqual(attempted, ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
  assert.equal(isModelInCooldown('gemini-4-hydrogen'), true);
  clearModelCooldownsForTest();
});

test('invokeNikolaTerminalCommand supports read-only project tool calling for arbitrary commands', async () => {
  clearModelCooldownsForTest();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nikola-bridge-test-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'notes.txt'), 'Shadow SI v3.0.0 terminal ready\n', 'utf-8');
    let step = 0;
    const fakeAi = {
      models: {
        generateContent: async () => {
          step += 1;
          if (step === 1) {
            return {
              functionCalls: [{ name: 'read_project_file', args: { path: 'notes.txt' } }],
            };
          }
          return {
            text: '### Wynik inspekcji\n- Plik `notes.txt` zawiera: **Shadow SI v3.0.0 terminal ready**.',
          };
        },
      },
    } as unknown as Pick<GoogleGenAI, 'models'>;

    const res = await invokeNikolaTerminalCommand({
      rawCommand: 'sprawdź co jest w notes.txt',
      cleanCommand: 'sprawdź co jest w notes.txt',
      isRootPrefixed: false,
      state: sampleState,
      workspaceRoot: tmpDir,
      aiClient: fakeAi,
    });

    assert.equal(res.ok, true);
    if (res.ok) {
      assert.deepEqual(res.filesInspected, ['notes.txt']);
      assert.match(res.output, /Shadow SI v3\.0\.0 terminal ready/);
      assert.doesNotMatch(res.output, /\*\*/);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    clearModelCooldownsForTest();
  }
});

test('evaluateSafeArithmeticExpression handles valid math safely and rejects invalid syntax', () => {
  assert.equal(evaluateSafeArithmeticExpression('256 * 12'), 3072);
  assert.equal(evaluateSafeArithmeticExpression('(100 + 50) / 3'), 50);
  assert.equal(evaluateSafeArithmeticExpression('2 ^ 10'), 1024);
  assert.equal(evaluateSafeArithmeticExpression('-5 + 12.5'), 7.5);
  assert.equal(evaluateSafeArithmeticExpression('10 / 0'), null);
  assert.equal(evaluateSafeArithmeticExpression('process.exit(1)'), null);
});
