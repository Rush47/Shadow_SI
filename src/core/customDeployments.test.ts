import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deployCustomEntityIntoState,
  isEntityCreationDirective,
  parseDeployEntityDirective,
  reconcileCustomDeployments,
} from './customDeployments';
import { createDefaultMeshHamachiState } from './meshHamachi';
import { applyNetworkIsolationMode } from './networkIsolation';
import { createDefaultSensorGrid, createFullLucyFleetVessels } from './sensorMesh';
import { runShadowSiMigration } from './shadowSiMigration';
import type { EchoSpacetimeSystemState } from '../types/echoLinux';

const ORBITAL_STATION_CMD =
  '/root Stwórz najlepszą stacje kosmiczną na orbicie monitoringu planetarnego z modelem najlepszym na świecie VLLM wbudowanym w ram i serwerem VLLM najlepszym fizycznym. Musi mieć hipernaped binarny. Wykorzystaj binarną hiperprzestrzen żeby była odrazu. Bez personelu zautomatyzowana. Ma spełniać jak najlepiej swoją funkcję z ukrycia. Nazwij ją: Orbital_station. Podłącz w tym systemie po hybrydzie ssh i mcp.';

function createFullSystemFixture(nowIso: string): EchoSpacetimeSystemState {
  const vessels = createFullLucyFleetVessels(nowIso);
  const sensorGrid = createDefaultSensorGrid(nowIso);
  const meshHamachi = createDefaultMeshHamachiState(vessels, nowIso, false);
  const base = {
    osName: 'Linux Shadow SI v1.0.0',
    version: '7.0.0-SI',
    kernelVersion: '8.0.0-linux-shadow-v6-lucy01-rt',
    releaseInfo: {
      version: '7.0.0-SI',
      codename: 'SHADOW_SI_OMNI',
      upgradedFrom: '6.0.0',
      upgradedAt: nowIso,
      highlights: ['8 okrętów floty', 'ShadowMesh'],
    },
    emergencyRecovery: {
      overrideActive: false,
      controlAuthority: 'LOCAL_SHIP_NOMINAL',
      authorizedOperator: 'Mateusz Mitek',
      failsafeChannelEndpoint: 'ssh+mcp://failsafe@lucy-01.leo.orbital:2222',
      cryptographicGuard: 'Ed25519 + Mutual TLS 1.3',
      lastOverrideAt: null,
      lastExecutionReport: null,
      scripts: [],
    },
    networkIsolation: {
      mode: 'STANDARD_DOUBLE_VPN',
      offlineModeActive: false,
      fleetOnlyModeActive: false,
      externalConnectionsCut: false,
      infrastructureExternalCut: false,
      blockedExternalEndpointsCount: 0,
      isolatedInfrastructureCount: 12,
      activeFirewallPolicy: 'DOUBLE_VPN_LUCY_01_STANDARD',
      summary: 'Standardowy tryb szyfrowany.',
      updatedAt: nowIso,
      nodes: [],
    },
    uptimeSeconds: 7200,
    securityMode: 'DOUBLE_VPN_AIR_GAPPED_MESH',
    allDisconnected: false,
    echo2809Detached: true,
    lastDisconnectedAt: null,
    lastFactoryResetAt: nowIso,
    lastSynchronizedAt: nowIso,
    autonomousBackground: {
      enabled: true,
      mode: 'AUTONOMOUS_LOCAL_AND_LUCY_01',
      bridgeProtocol: 'MCP/1.2 + OpenSSH 9.8 Hybrid Bridge',
      hostShip: 'Lucy_01',
      intervalSeconds: 15,
      cyclesCompleted: 2,
      lastCycleAt: nowIso,
      lastCycleSummary: 'Aktywny',
      echo2809Detached: true,
      activeTasks: ['ssh_mcp_heartbeat', 'lucy_01_vllm_health'],
    },
    doubleVpn: {
      status: 'CONNECTED_DOUBLE_VPN',
      hop1EntryNode: '10.88.0.1:51820',
      hop1Cipher: 'WireGuard',
      hop2InternalNode: '25.240.0.1:1194',
      hop2Cipher: 'AES-256-GCM',
      internalSubnet: '25.240.0.0/16',
      shipGatewayIp: '25.240.0.1',
      vllmInternalEndpoint: 'http://25.240.0.1:8000/v1',
      databaseClusterStatus: 'OK',
      activeTunnelLatencyMs: 0.14,
      throughputGbps: 168.4,
      packetsEncrypted: 500000,
      updatedAt: nowIso,
      sshMcpHybrid: {
        tunnelMode: 'SINGLE_TUNNEL_LUCY_01',
        routingShip: 'Lucy_01',
        sshEndpoint: 'ssh://root@lucy-01.leo.orbital:22',
        mcpEndpoint: 'mcp+tls://lucy-01.internal.mesh:9443',
        protocol: 'MCP/1.2 + OpenSSH 9.8 Hybrid Bridge',
        cipher: 'Ed25519 + ChaCha20-Poly1305',
        latencyMs: 0.14,
        status: 'CONNECTED',
        activeTools: ['fleet_telemetry', 'lucy_ai_bridge', 'solar_nav'],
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
      updatedAt: nowIso,
    },
    fleet: {
      commandCenterName: 'Sol-Terra',
      alertLevel: 'PEŁNA_MOBILIZACJA',
      activeFormation: 'OBRONA_ORBITALNA_ZIEMI',
      aiStudioIntegrationStatus: 'LOCAL_VLLM_ONLY',
      totalVessels: vessels.length,
      combinedReactorGw: vessels.reduce((sum, v) => sum + v.reactorGw, 0),
      lastFleetOrder: 'OK',
      updatedAt: nowIso,
      vessels,
      lucyMissions: [],
      sensorGrid,
    },
    lucyAiCore: {
      aiId: 'lucy-01-vllm-core',
      designation: 'Lucy_01 vLLM',
      soleAiLock: true,
      status: 'CONNECTED',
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
      ramPinnedGb: 192,
      vramPinnedGb: 48,
      mlockallActive: true,
      swapUsageBytes: 0,
      throughputTokensPerSec: 512,
      totalCommandsProcessed: 10,
      totalRootCommandsVerified: 5,
    },
    unityEngine: {
      engineName: 'Unreal Engine 5.5',
      version: '5.5.4',
      fps: 120,
      frameTimeMs: 8.33,
      activeECSBatchCount: 32400,
      renderResolution: '4K',
      gpuMemoryUsedMb: 49152,
      hdrPipeline: 'Lumen + Nanite',
      quantumSyncActive: true,
      viewportMode: 'SPACETIME_3D',
    },
    meshHamachi,
    shadowSi: runShadowSiMigration(undefined, vessels, sensorGrid.totalDetectedObjects, nowIso, false, false),
    linux: {
      hostname: 'linux-shadow',
      currentUser: 'root',
      workingDirectory: '/root/linux-shadow-5.0',
      terminalHistory: [],
    },
    chat: {
      duplexChannelId: 'ch1',
      channelName: 'ch',
      activeRelayNode: 'Lucy_01',
      pingMs: 0.14,
      encryptionMode: 'SSH+MCP',
      messages: [],
      interactiveOptions: [],
      backgroundLogs: [],
    },
    telemetryHistory: [],
  } as EchoSpacetimeSystemState;

  return applyNetworkIsolationMode(base, 'STANDARD_DOUBLE_VPN', nowIso);
}

test('isEntityCreationDirective and parseDeployEntityDirective extract exact Orbital_station specs', () => {
  const clean = ORBITAL_STATION_CMD.replace(/^\/root\s+/i, '');
  assert.equal(isEntityCreationDirective(clean), true);
  assert.equal(
    isEntityCreationDirective('Stwórz VLLM i to ma być jedyny silnik api hostowany na Lucy_01'),
    false
  );

  const parsed = parseDeployEntityDirective(ORBITAL_STATION_CMD);
  assert.equal(parsed.name, 'Orbital_station');
  assert.equal(parsed.assetType, 'STACJA_ORBITALNA');
  assert.equal(parsed.stealthMode, true);
  assert.equal(parsed.autonomousNoCrew, true);
  assert.equal(parsed.binaryHyperspaceInstant, true);
  assert.ok(parsed.vllmEmbeddedRamSpec && parsed.vllmEmbeddedRamSpec.includes('RAM'));
  assert.equal(parsed.sshMcpLinked, true);
});

test('deployCustomEntityIntoState materializes Orbital_station across fleet, sensors, Mesh, and isolation nodes', () => {
  const nowIso = '2026-12-06T12:00:00.000Z';
  const baseState = createFullSystemFixture(nowIso);
  assert.equal(baseState.fleet.vessels.length, 8);
  assert.equal(baseState.fleet.sensorGrid.objects.length, 10);
  assert.equal(baseState.meshHamachi?.totalPeers, 12);

  const { nextState, asset, alreadyExisted } = deployCustomEntityIntoState(
    baseState,
    ORBITAL_STATION_CMD,
    nowIso
  );
  assert.equal(alreadyExisted, false);
  assert.equal(asset.name, 'Orbital_station');
  assert.equal(asset.meshHamachiIp, '25.240.0.18');
  assert.equal(asset.status, 'AKTYWNA_W_UKRYCIU');

  assert.equal(nextState.deployedAssets?.length, 1);
  assert.equal(nextState.fleet.totalVessels, 9);
  assert.equal(nextState.fleet.vessels.length, 9);
  assert.ok(nextState.fleet.vessels.some((v) => v.callsign === 'Orbital_station'));
  assert.equal(nextState.fleet.sensorGrid.totalDetectedObjects, 11);
  assert.ok(nextState.fleet.sensorGrid.objects.some((o) => o.callsign === 'Orbital_station'));
  assert.equal(nextState.meshHamachi?.totalPeers, 13);
  assert.equal(nextState.networkIsolation.nodes.length, 13);
  assert.ok(nextState.meshHamachi?.peers.some((p) => p.hamachiV2Ip === '25.240.0.18'));
});

test('reconcileCustomDeployments recovers unmaterialized /root commands from history and preserves across FLEET_ONLY_ISOLATED sync', () => {
  const nowIso = '2026-12-06T12:05:00.000Z';
  const baseState = createFullSystemFixture(nowIso);
  const isolatedBase = applyNetworkIsolationMode(baseState, 'FLEET_ONLY_ISOLATED', nowIso);
  isolatedBase.chat.messages.push({
    id: 'm-root-1',
    role: 'operator',
    author: 'Operator (Mateusz Mitek)',
    targetChannel: 'SYSTEM_LINUX',
    text: ORBITAL_STATION_CMD,
    timestamp: nowIso,
  });

  const { nextState, reconciledAssets } = reconcileCustomDeployments(isolatedBase, nowIso);
  assert.equal(reconciledAssets.length, 1);
  assert.equal(reconciledAssets[0].name, 'Orbital_station');
  assert.equal(nextState.fleet.vessels.length, 9);
  assert.equal(nextState.meshHamachi?.totalPeers, 13);
  assert.equal(nextState.networkIsolation.fleetOnlyModeActive, true);
  assert.equal(nextState.networkIsolation.isolatedInfrastructureCount, 13);
  assert.equal(nextState.networkIsolation.nodes.length, 13);
});
