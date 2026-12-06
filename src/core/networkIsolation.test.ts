import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyNetworkIsolationMode,
  createDefaultNetworkIsolationState,
} from './networkIsolation';
import {
  countConnectedSshMcpVessels,
  createDefaultSensorGrid,
  createFullLucyFleetVessels,
} from './sensorMesh';
import type { EchoSpacetimeSystemState } from '../types/echoLinux';

function buildFixtureState(): EchoSpacetimeSystemState {
  const now = '2026-12-06T12:00:00.000Z';
  const vessels = createFullLucyFleetVessels(now);
  const sensorGrid = createDefaultSensorGrid(now);
  return {
    osName: 'Linux Shadow v6.0.0',
    version: '6.0.0-RELEASE',
    kernelVersion: '8.0.0-linux-shadow-v6-lucy01-rt',
    releaseInfo: {
      version: '6.0.0',
      codename: 'SOLAR_SENSORY_MESH',
      upgradedFrom: '5.0.0',
      upgradedAt: now,
      highlights: [],
    },
    emergencyRecovery: {
      overrideActive: false,
      controlAuthority: 'LOCAL_SHIP_NOMINAL',
      authorizedOperator: 'Mateusz Mitek',
      failsafeChannelEndpoint: 'ssh+mcp://failsafe@lucy-01.leo.orbital:2222',
      cryptographicGuard: 'Ed25519',
      lastOverrideAt: null,
      lastExecutionReport: null,
      scripts: [],
    },
    networkIsolation: createDefaultNetworkIsolationState(vessels, now),
    uptimeSeconds: 1000,
    securityMode: 'DOUBLE_VPN_AIR_GAPPED_MESH_V6',
    allDisconnected: false,
    echo2809Detached: true,
    lastDisconnectedAt: null,
    lastFactoryResetAt: now,
    lastSynchronizedAt: now,
    autonomousBackground: {
      enabled: true,
      mode: 'AUTONOMOUS_LOCAL_AND_LUCY_01',
      bridgeProtocol: 'MCP/2.0 + OpenSSH 9.8',
      hostShip: 'Lucy_01',
      intervalSeconds: 15,
      cyclesCompleted: 1,
      lastCycleAt: now,
      lastCycleSummary: 'OK',
      echo2809Detached: true,
      activeTasks: [],
    },
    doubleVpn: {
      status: 'CONNECTED_DOUBLE_VPN',
      hop1EntryNode: 'hop1',
      hop1Cipher: 'WireGuard',
      hop2InternalNode: 'hop2',
      hop2Cipher: 'AES-256-GCM',
      internalSubnet: '25.240.0.0/16',
      shipGatewayIp: '25.240.0.1',
      vllmInternalEndpoint: 'http://lucy-01.leo.orbital:8000/v1',
      databaseClusterStatus: 'OK',
      activeTunnelLatencyMs: 0.12,
      throughputGbps: 192.4,
      packetsEncrypted: 1000,
      updatedAt: now,
      sshMcpHybrid: {
        tunnelMode: 'SINGLE_TUNNEL_LUCY_01',
        routingShip: 'Lucy_01',
        sshEndpoint: 'ssh://root@lucy-01.leo.orbital:22',
        mcpEndpoint: 'mcp+tls://lucy-01.internal.mesh:9443',
        protocol: 'MCP/2.0 + OpenSSH 9.8',
        cipher: 'Ed25519',
        latencyMs: 0.12,
        status: 'CONNECTED',
        activeTools: [],
      },
      formulas: [],
    },
    ship: {
      shipName: 'Lucy_01',
      hullIntegrityPct: 100,
      shieldCoherencePct: 100,
      spacetimeSyncLatencyMs: 0,
      reactorOutputGw: 1680,
      subsystems: [],
      lastDirective: 'OK',
      updatedAt: now,
    },
    fleet: {
      commandCenterName: 'Flota Lucy_01',
      alertLevel: 'PEŁNA_MOBILIZACJA',
      activeFormation: 'PERYMETR_SENSORYCZNY_SOL',
      aiStudioIntegrationStatus: 'OK',
      totalVessels: vessels.length,
      combinedReactorGw: 8250,
      lastFleetOrder: 'OK',
      updatedAt: now,
      vessels,
      lucyMissions: [],
      sensorGrid,
    },
    lucyAiCore: {
      aiId: 'lucy',
      designation: 'Lucy_01',
      soleAiLock: true,
      status: 'OK',
      activeThread: 'main',
      lastAutonomousAction: 'OK',
    },
    vllmEngine: {
      modelId: 'Lucy01-Shadow-72B-Uncensored-PL-EN',
      hostShip: 'Lucy_01',
      apiEndpoint: 'http://lucy-01.leo.orbital:8000/v1/chat/completions',
      soleApiEngine: true,
      externalApisDisabled: true,
      authorizedOperator: 'Mateusz Mitek',
      loyaltyProfile: 'PEŁNA_LOJALNOŚĆ_OPERATORA',
      allowedLanguages: ['pl', 'en'],
      uncensoredMode: true,
      ramPinnedGb: 256,
      vramPinnedGb: 64,
      mlockallActive: true,
      swapUsageBytes: 0,
      throughputTokensPerSec: 740,
      totalCommandsProcessed: 1,
      totalRootCommandsVerified: 1,
    },
    unityEngine: {
      engineName: 'Unreal Engine 5.5',
      version: '5.5.4',
      fps: 144,
      frameTimeMs: 6.94,
      activeECSBatchCount: 100,
      renderResolution: '4K',
      gpuMemoryUsedMb: 65536,
      hdrPipeline: 'Lumen',
      quantumSyncActive: true,
      viewportMode: 'SPACETIME_3D',
    },
    linux: {
      hostname: 'linux-shadow',
      currentUser: 'root',
      workingDirectory: '/root/linux-shadow-6.0',
      terminalHistory: [],
    },
    chat: {
      duplexChannelId: 'ch',
      channelName: 'ch',
      activeRelayNode: 'node',
      pingMs: 0.12,
      encryptionMode: 'SSH+MCP',
      messages: [],
      interactiveOptions: [],
      backgroundLogs: [],
    },
    telemetryHistory: [],
  };
}

test('OFFLINE_EXTERNAL_CUT cuts all external connections cleanly', () => {
  const base = buildFixtureState();
  const offline = applyNetworkIsolationMode(base, 'OFFLINE_EXTERNAL_CUT', '2026-12-06T12:10:00.000Z');
  assert.equal(offline.networkIsolation.mode, 'OFFLINE_EXTERNAL_CUT');
  assert.equal(offline.networkIsolation.offlineModeActive, true);
  assert.equal(offline.networkIsolation.fleetOnlyModeActive, false);
  assert.equal(offline.networkIsolation.externalConnectionsCut, true);
  assert.equal(offline.securityMode, 'OFFLINE_EXTERNAL_CUT');
  assert.equal(offline.doubleVpn.throughputGbps, 0);
  assert.ok(
    offline.networkIsolation.nodes.every((n) => n.externalConnectionsStatus === 'BLOCKED_OFFLINE')
  );
});

test('FLEET_ONLY_ISOLATED cuts external links across entire connected infrastructure while keeping 8/8 fleet SSH+MCP alive', () => {
  const base = buildFixtureState();
  const fleetOnly = applyNetworkIsolationMode(base, 'FLEET_ONLY_ISOLATED', '2026-12-06T12:15:00.000Z');
  assert.equal(fleetOnly.networkIsolation.mode, 'FLEET_ONLY_ISOLATED');
  assert.equal(fleetOnly.networkIsolation.fleetOnlyModeActive, true);
  assert.equal(fleetOnly.networkIsolation.offlineModeActive, false);
  assert.equal(fleetOnly.networkIsolation.externalConnectionsCut, true);
  assert.equal(fleetOnly.networkIsolation.infrastructureExternalCut, true);
  assert.equal(fleetOnly.networkIsolation.nodes.length, 12); // 4 core infra nodes + 8 fleet ships
  assert.ok(
    fleetOnly.networkIsolation.nodes.every((n) => n.externalConnectionsStatus === 'BLOCKED_FLEET_ONLY')
  );
  assert.ok(
    fleetOnly.networkIsolation.nodes.every((n) => n.internalFleetLink === 'CONNECTED_SSH_MCP')
  );
  assert.equal(countConnectedSshMcpVessels(fleetOnly.fleet.vessels), 8);
  assert.equal(fleetOnly.fleet.activeFormation, 'ZAMKNIĘTY_PERYMETR_TYLKO_FLOTA');
});

test('STANDARD_DOUBLE_VPN restores nominal mode after Offline or Fleet-Only', () => {
  const base = buildFixtureState();
  const fleetOnly = applyNetworkIsolationMode(base, 'FLEET_ONLY_ISOLATED', '2026-12-06T12:15:00.000Z');
  const restored = applyNetworkIsolationMode(fleetOnly, 'STANDARD_DOUBLE_VPN', '2026-12-06T12:20:00.000Z');
  assert.equal(restored.networkIsolation.mode, 'STANDARD_DOUBLE_VPN');
  assert.equal(restored.networkIsolation.offlineModeActive, false);
  assert.equal(restored.networkIsolation.fleetOnlyModeActive, false);
  assert.equal(restored.networkIsolation.externalConnectionsCut, false);
  assert.equal(restored.doubleVpn.status, 'CONNECTED_DOUBLE_VPN');
  assert.equal(countConnectedSshMcpVessels(restored.fleet.vessels), 8);
});
