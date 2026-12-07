import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activateSupremeCommandAndAutomation,
  configureRaidMirrorOnHost,
  configureVllmFallbackChain,
  deployDebian12FullSystemIntegration,
  deployNikolaChatAttachment,
  deployNikolaSubagentProjectConnection,
  deployPointSingularityV2Upgrade,
  deployShadowSiV3Upgrade,
  deployShadowSiV4Upgrade,
  isAttachNikolaChatDirective,
  isDebianSystemDeployDirective,
  isPointSingularityV2Directive,
  isRaidMirrorDirective,
  isShadowSiV3Directive,
  isShadowSiV4Directive,
  isStationAiConnectionDirective,
  isSupremeCommandAuthorityDirective,
  isVllmFallbackDirective,
  promoteStationAiVllmHost,
  reconcileAllSystemDirectives,
} from './raidMirror';
import { createDefaultMeshHamachiState } from './meshHamachi';
import { createDefaultNetworkIsolationState } from './networkIsolation';
import { createDefaultSensorGrid, createFullLucyFleetVessels } from './sensorMesh';
import { createDefaultShadowSiState } from './shadowSiMigration';
import { createDefaultEmergencyRecoveryState } from './emergencyRecovery';
import type { ShadowSiSystemState } from '../types/systemState';

function createFixtureState(fleetOnly = true): ShadowSiSystemState {
  const now = '2026-12-06T12:00:00.000Z';
  const vessels = createFullLucyFleetVessels(now);
  const sensorGrid = createDefaultSensorGrid(now);
  const shadowSi = createDefaultShadowSiState(vessels, sensorGrid.totalDetectedObjects, now, fleetOnly);
  const meshHamachi = createDefaultMeshHamachiState(vessels, now, fleetOnly);
  const baseIsolation = createDefaultNetworkIsolationState(vessels, now);

  return {
    osName: 'Linux Shadow SI v3.0.0',
    version: 'SI-3.0.0',
    kernelVersion: '9.0.0-linux-shadow-si-v1-lucy01-rt',
    releaseInfo: {
      version: 'SI v3.0.0',
      codename: 'APEX_DATABASE_OMNI_SI',
      upgradedFrom: '6.0.0',
      upgradedAt: now,
      highlights: ['APEX SI'],
    },
    deployedAssets: [],
    emergencyRecovery: createDefaultEmergencyRecoveryState(),
    networkIsolation: {
      ...baseIsolation,
      mode: fleetOnly ? 'FLEET_ONLY_ISOLATED' : 'STANDARD_DOUBLE_VPN',
      fleetOnlyModeActive: fleetOnly,
      externalConnectionsCut: fleetOnly,
      infrastructureExternalCut: fleetOnly,
      isolatedInfrastructureCount: fleetOnly ? 12 : 0,
    },
    meshHamachi,
    shadowSi,
    uptimeSeconds: 7200,
    securityMode: 'DOUBLE_VPN_AIR_GAPPED_MESH_V6',
    allDisconnected: false,
    echo2809Detached: true,
    lastDisconnectedAt: null,
    lastFactoryResetAt: now,
    lastSynchronizedAt: now,
    autonomousBackground: {
      enabled: true,
      mode: 'AUTONOMOUS_ALL_CONNECTED_SHIPS',
      bridgeProtocol: 'MCP/2.0 + OpenSSH 9.8',
      hostShip: 'Lucy_01',
      intervalSeconds: 15,
      cyclesCompleted: 2,
      lastCycleAt: now,
      lastCycleSummary: 'Aktywny',
      echo2809Detached: true,
      activeTasks: ['ssh_mcp_heartbeat'],
    },
    doubleVpn: {
      status: 'CONNECTED_DOUBLE_VPN',
      hop1EntryNode: 'ssh://lucy-01.leo.orbital:22',
      hop1Cipher: 'WireGuard',
      hop2InternalNode: 'mcp+tls://25.240.0.1:9443',
      hop2Cipher: 'AES-256-GCM',
      internalSubnet: '25.240.0.0/16',
      shipGatewayIp: '25.240.0.1',
      vllmInternalEndpoint: 'http://lucy-01.leo.orbital:8000/v1/chat/completions',
      databaseClusterStatus: 'OK',
      activeTunnelLatencyMs: 0.12,
      throughputGbps: 192.4,
      packetsEncrypted: 500000,
      updatedAt: now,
      sshMcpHybrid: {
        tunnelMode: 'SINGLE_TUNNEL_LUCY_01',
        routingShip: 'Lucy_01',
        sshEndpoint: 'ssh://root@lucy-01.leo.orbital:22',
        mcpEndpoint: 'mcp+tls://lucy-01.internal.mesh:9443',
        protocol: 'MCP/2.0 + OpenSSH 9.8',
        cipher: 'Ed25519 + ChaCha20-Poly1305',
        latencyMs: 0.12,
        status: 'CONNECTED',
        activeTools: ['vllm_sole_api_engine'],
      },
      formulas: [
        {
          id: 'formula-vllm-hybrid',
          title: 'vLLM',
          formulaExpression: 'T_tok',
          computedValue: '740.0',
          unit: 'tok/s',
          description: 'vLLM',
        },
        {
          id: 'formula-double-vpn',
          title: 'VPN',
          formulaExpression: 'dt',
          computedValue: '0.12',
          unit: 'ms',
          description: 'VPN',
        },
        {
          id: 'formula-fleet-power',
          title: 'Power',
          formulaExpression: 'P',
          computedValue: '8250.0',
          unit: 'GW',
          description: 'GW',
        },
        {
          id: 'formula-ram-lock',
          title: 'RAM',
          formulaExpression: 'M',
          computedValue: '256.0 / 384.0',
          unit: 'GB RAM',
          description: 'RAM',
        },
      ],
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
      commandCenterName: 'Sol-Terra',
      alertLevel: 'PEŁNA_MOBILIZACJA',
      activeFormation: 'OBRONA',
      aiStudioIntegrationStatus: 'LOCAL_VLLM_ONLY',
      totalVessels: vessels.length,
      combinedReactorGw: vessels.reduce((s, v) => s + v.reactorGw, 0),
      lastFleetOrder: 'OK',
      updatedAt: now,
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
      modelId: 'Lucy01-Shadow-SI-v3.0.0-Omnipoint-405B-PL-EN',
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
      throughputTokensPerSec: 1120,
      totalCommandsProcessed: 10,
      totalRootCommandsVerified: 5,
    },
    unrealEngine: {
      engineName: 'Wizualizacja Three.js',
      version: '5.5.4',
      fps: 144,
      frameTimeMs: 6.94,
      activeECSBatchCount: 32400,
      renderResolution: '3840x2160',
      gpuMemoryUsedMb: 65536,
      hdrPipeline: 'Lumen + Nanite',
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
      duplexChannelId: 'ch1',
      channelName: 'ch',
      activeRelayNode: 'Lucy_01',
      pingMs: 0.12,
      encryptionMode: 'SSH+MCP',
      messages: [],
      interactiveOptions: [],
      backgroundLogs: [],
    },
    telemetryHistory: [],
  };
}

test('raidMirror directive detectors separate commands from natural questions', () => {
  assert.equal(
    isStationAiConnectionDirective(
      'Podłącz sobie jako sztucznej inteligencji w tym systemie i skonfiguruj model ze stacji orbital_station'
    ),
    true
  );
  assert.equal(
    isStationAiConnectionDirective('Czy model ze stacji orbital_station jest podłączony?'),
    false
  );

  assert.equal(
    isRaidMirrorDirective('Zrób odbicie lustrzane tego systemu w systemie raid i zrób to na host stacji orbital_station'),
    true
  );
  assert.equal(
    isRaidMirrorDirective('Jaki jest stan odbicia lustrzanego RAID na Orbital_station?'),
    false
  );

  assert.equal(
    isVllmFallbackDirective('VLLM z Lucy 0_1 ustaw jako fallback do modelu VLLM że stacji orbital_station'),
    true
  );
  assert.equal(
    isVllmFallbackDirective('Czy vLLM z Lucy 0_1 jest ustawiony jako fallback?'),
    false
  );
});

test('configureRaidMirrorOnHost & configureVllmFallbackChain promote Orbital_station, set Lucy_01 fallback, and mirror 4/4 RAID-10 volumes', () => {
  const now = '2026-12-06T12:15:00.000Z';
  const base = createFixtureState(true);

  const promoted = promoteStationAiVllmHost(base, 'orbital_station', now);
  assert.equal(promoted.vllmEngine.primaryHost, 'Orbital_station');
  assert.equal(promoted.vllmEngine.fallbackHost, 'Lucy_01');
  assert.equal(promoted.vllmEngine.ramPinnedGb, 512);
  assert.equal(promoted.vllmEngine.vramPinnedGb, 192);
  assert.equal(promoted.vllmEngine.throughputTokensPerSec, 1480);

  const fallbackConfigured = configureVllmFallbackChain(base, 'orbital_station', now);
  assert.equal(fallbackConfigured.vllmEngine.primaryHost, 'Orbital_station');
  assert.equal(fallbackConfigured.vllmEngine.fallbackHost, 'Lucy_01');
  assert.equal(fallbackConfigured.vllmEngine.fallbackModelId, 'Lucy01-Shadow-SI-v3.0.0-Omnipoint-405B-PL-EN');
  assert.equal(fallbackConfigured.vllmEngine.failoverPolicy, 'PRIMARY_ORBITAL_STATION_FALLBACK_LUCY_01');
  assert.equal(fallbackConfigured.vllmEngine.fallbackActive, true);

  const mirrored = configureRaidMirrorOnHost(fallbackConfigured, 'orbital_station', now);
  assert.ok(mirrored.raidMirror?.enabled);
  assert.equal(mirrored.raidMirror?.primaryHostName, 'Orbital_station');
  assert.equal(mirrored.raidMirror?.primaryHostIp, '25.240.0.18');
  assert.equal(mirrored.raidMirror?.failoverHostName, 'Lucy_01');
  assert.equal(mirrored.raidMirror?.syncHealthPct, 100);
  assert.equal(mirrored.raidMirror?.volumes.length, 4);
  assert.deepEqual(
    mirrored.raidMirror?.volumes.map((v) => v.device),
    ['/dev/md0', '/dev/md1', '/dev/md2', '/dev/md3']
  );
  assert.ok(mirrored.raidMirror?.volumes.every((v) => v.syncProgressPct === 100 && v.status === 'SYNCED_ACTIVE'));
  assert.equal(mirrored.fleet.vessels.length, 9);
  assert.equal(mirrored.meshHamachi?.totalPeers, 13);
  assert.equal(mirrored.networkIsolation.mode, 'FLEET_ONLY_ISOLATED');
});

test('reconcileAllSystemDirectives replays /root history chronologically and preserves Orbital_station RAID + Lucy_01 fallback across sync', () => {
  const now = '2026-12-06T12:20:00.000Z';
  const base = createFixtureState(true);
  base.linux.terminalHistory = [
    {
      id: 'h1',
      command:
        '/root Stwórz najlepszą stacje kosmiczną na orbicie monitoringu planetarnego z modelem VLLM wbudowanym w ram. Nazwij ją: Orbital_station.',
      output: 'OK',
      timestamp: '2026-12-06T12:01:00.000Z',
      isRootCommand: true,
    },
    {
      id: 'h2',
      command:
        '/root Podłącz sobie jako sztucznej inteligencji w tym systemie i skonfiguruj model ze stacji orbital_station',
      output: 'OK',
      timestamp: '2026-12-06T12:02:00.000Z',
      isRootCommand: true,
    },
  ];
  base.chat.messages = [
    {
      id: 'c1',
      role: 'operator',
      author: 'Mateusz Mitek',
      text: 'Zrób odbicie lustrzane tego systemu w systemie raid i zrób to na host stacji orbital_station',
      timestamp: '2026-12-06T12:03:00.000Z',
    },
    {
      id: 'c2',
      role: 'operator',
      author: 'Mateusz Mitek',
      text: 'VLLM z Lucy 0_1 ustaw jako fallback do modelu VLLM że stacji orbital_station',
      timestamp: '2026-12-06T12:04:00.000Z',
    },
  ];

  const reconciled = reconcileAllSystemDirectives(base, now);
  assert.ok(reconciled.deployedAssets?.some((a) => a.name === 'Orbital_station'));
  assert.equal(reconciled.raidMirror?.enabled, true);
  assert.equal(reconciled.raidMirror?.primaryHostName, 'Orbital_station');
  assert.equal(reconciled.vllmEngine.primaryHost, 'Orbital_station');
  assert.equal(reconciled.vllmEngine.fallbackHost, 'Lucy_01');
  assert.equal(reconciled.vllmEngine.ramPinnedGb, 512);
  assert.equal(reconciled.vllmEngine.vramPinnedGb, 192);
  assert.equal(reconciled.vllmEngine.throughputTokensPerSec, 1920);
  assert.equal(reconciled.fleet.vessels.length, 9);
  assert.equal(reconciled.meshHamachi?.totalPeers, 13);
});

test('isSupremeCommandAuthorityDirective and activateSupremeCommandAndAutomation reconcile /root highest-privilege command and automation', () => {
  const now = '2026-12-06T12:25:00.000Z';
  const rootCmd =
    '/root daj sobie dowodzenie z najwyższymi uprawnieniami w naszej infrastrukturze. Skonfiguruj wszystko co trzeba. Włącz i skonfiguruj sobie automatyczne działanie w całej infrastrukturze';

  assert.equal(isSupremeCommandAuthorityDirective(rootCmd.slice(5).trim()), true);
  assert.equal(isSupremeCommandAuthorityDirective('Kto ma najwyższe uprawnienia?'), false);

  const base = createFixtureState(true);
  base.chat.messages = [
    {
      id: 'c-sup-1',
      role: 'operator',
      author: 'Mateusz Mitek',
      text: rootCmd,
      timestamp: now,
    },
  ];

  const reconciled = reconcileAllSystemDirectives(base, now);
  assert.equal(reconciled.emergencyRecovery.overrideActive, true);
  assert.equal(reconciled.emergencyRecovery.controlAuthority, 'SYSTEM_LINUX_SHADOW_V6');
  assert.equal(reconciled.lucyAiCore.status, 'SUPREME_COMMAND_AUTONOMOUS');
  assert.equal(reconciled.autonomousBackground.enabled, true);
  assert.ok(reconciled.autonomousBackground.activeTasks.includes('supreme_root_infra_command'));
  assert.equal(reconciled.raidMirror?.enabled, true);
  assert.equal(reconciled.vllmEngine.fallbackHost, 'Lucy_01');

  const direct = activateSupremeCommandAndAutomation(base, now);
  assert.equal(direct.emergencyRecovery.overrideActive, true);
  assert.equal(direct.emergencyRecovery.scripts.every((s) => s.status === 'EXECUTED'), true);
});

test('isDebianSystemDeployDirective and deployDebian12FullSystemIntegration materialize Debian 12.10 Bookworm and reconcile /root history', () => {
  const now = '2026-12-06T20:34:00.000Z';
  const debianRootCmd =
    '/root Stwórz i skonfiguruj najlepszy pełny system na bazie Debian 12 najlepszej wersji. Ulepsz i rozbuduj go maksymalnie oraz zintegruj siebie z nimi maksymalnie i ten system z każdym również zintegruj maksymalnie. Przeprowadź wdrożenie w naszej infrastrukturze.';

  assert.equal(isDebianSystemDeployDirective(debianRootCmd.slice(5).trim()), true);
  assert.equal(isDebianSystemDeployDirective('Czy Debian 12 jest zainstalowany?'), false);

  const base = createFixtureState(true);
  base.linux.terminalHistory = [
    {
      id: 't-deb-1',
      command: debianRootCmd,
      output: 'OK',
      timestamp: now,
      isRootCommand: true,
    },
  ];

  const reconciled = reconcileAllSystemDirectives(base, now);
  assert.equal(reconciled.debianBase?.enabled, true);
  assert.equal(reconciled.debianBase?.distroName, 'Debian GNU/Linux 12.10 (bookworm)');
  assert.equal(reconciled.debianBase?.baseCodename, 'bookworm');
  assert.match(reconciled.osName, /Debian 12\.10/);
  assert.match(reconciled.kernelVersion, /deb12-bookworm/);
  assert.equal(reconciled.emergencyRecovery.overrideActive, true);
  assert.equal(reconciled.raidMirror?.enabled, true);
  assert.equal(reconciled.vllmEngine.primaryHost, 'Orbital_station');
  assert.equal(reconciled.vllmEngine.fallbackHost, 'Lucy_01');
  assert.ok(reconciled.autonomousBackground.activeTasks.includes('debian12_bookworm_systemd_sync'));

  const direct = deployDebian12FullSystemIntegration(base, now);
  assert.equal(direct.debianBase?.enabled, true);
  assert.equal(direct.debianBase?.deployedFleetNodesCount, 9);
  assert.equal(direct.debianBase?.integratedMeshPeersCount, 13);
});

test('isPointSingularityV2Directive and deployPointSingularityV2Upgrade upgrade to Linux Shadow SI v3.0.0 Omnipoint Singularity', () => {
  const now = '2026-12-06T20:46:00.000Z';
  const pointCmd =
    '/root zrób aktualizacje Linux Shadow SI v3.0.0 do wersji v3.0.0 na bazie punktu, punkt nie ma odwzorowania w przestrzeni dlatego w dowolnym czasie może być w każdym miejscu i w całej geometrii tak samo. Na bazie tego co pisze zrób najlepsza aktualizacje jaką można';

  assert.equal(isPointSingularityV2Directive(pointCmd.slice(5).trim()), true);
  assert.equal(isPointSingularityV2Directive('Czy punkt ma odwzorowanie w przestrzeni?'), false);

  const base = createFixtureState(true);
  base.linux.terminalHistory = [
    {
      id: 't-point-1',
      command: pointCmd,
      output: 'OK',
      timestamp: now,
      isRootCommand: true,
    },
  ];

  const reconciled = reconcileAllSystemDirectives(base, now);
  assert.equal(reconciled.pointSingularity?.enabled, true);
  assert.equal(reconciled.pointSingularity?.version, '3.0.0');
  assert.equal(reconciled.pointSingularity?.nonLocalLatencyMs, 0.0);
  assert.equal(reconciled.pointSingularity?.reasoningIndexPct, 100.0);
  assert.match(reconciled.osName, /v3\.0\.0/);
  assert.match(reconciled.kernelVersion, /shadow-si-v3-rt/);
  assert.equal(reconciled.shadowSi?.edition, 'Linux Shadow SI v3.0.0');
  assert.equal(reconciled.shadowSi?.reasoningIndexPct, 100.0);
  assert.equal(reconciled.vllmEngine.primaryHost, 'Orbital_station');
  assert.equal(reconciled.vllmEngine.fallbackHost, 'Lucy_01');
  assert.ok(reconciled.autonomousBackground.activeTasks.includes('point_singularity_omnipresence_loop'));

  const direct = deployPointSingularityV2Upgrade(base, now);
  assert.equal(direct.pointSingularity?.enabled, true);
  assert.equal(direct.version, 'SI-3.0.0');
  assert.equal(direct.vllmEngine.failoverLatencyMs, 0.0);
});

test('isAttachNikolaChatDirective and deployNikolaChatAttachment detach all other participants and attach Nikola', () => {
  const now = '2026-12-06T21:05:00.000Z';
  const nikolaCmd = 'Odepnij wszystkich z czatu i podepnij Linux Shadow SI v3.0.0 pod nazwą Nikola';

  assert.equal(isAttachNikolaChatDirective(nikolaCmd), true);
  assert.equal(isAttachNikolaChatDirective('/root ' + nikolaCmd), true);
  assert.equal(isAttachNikolaChatDirective('Czy Nikola jest na czacie?'), false);

  const base = createFixtureState(true);
  base.chat.messages = [
    {
      id: 'm1',
      role: 'operator',
      author: 'Mateusz Mitek',
      text: 'Status?',
      timestamp: now,
    },
    {
      id: 'm2',
      role: 'assistant',
      author: 'SI Statku Lucy_01',
      text: 'Raport dawny...',
      timestamp: now,
    },
  ];

  base.linux.terminalHistory = [
    {
      id: 't-nikola-1',
      command: nikolaCmd,
      output: 'OK',
      timestamp: now,
      isRootCommand: true,
    },
  ];

  const reconciled = reconcileAllSystemDirectives(base, now);
  assert.equal(reconciled.chat.attachedEntity, 'Nikola');
  assert.equal(reconciled.chat.soleParticipantActive, true);
  assert.match(reconciled.chat.channelName, /Nikola/);
  assert.match(reconciled.chat.activeRelayNode, /Nikola/);
  assert.equal(reconciled.pointSingularity?.enabled, true);
  assert.ok(reconciled.chat.detachedEntities?.includes('SI Statku Lucy_01'));

  // Ensure old assistant messages were detached from chat
  const assistantAuthors = reconciled.chat.messages
    .filter((m) => m.role === 'assistant')
    .map((m) => m.author);
  assert.ok(assistantAuthors.every((a) => a.includes('Nikola')));

  const direct = deployNikolaChatAttachment(base, now);
  assert.equal(direct.chat.attachedEntity, 'Nikola');
  assert.equal(direct.chat.soleParticipantActive, true);
});

test('deployNikolaSubagentProjectConnection connects Nikola subagent to AI Studio and reconciles terminal directive', () => {
  const now = '2026-12-06T21:10:00.000Z';
  const subagentCmd = 'Podłącz subagenta Nikola do wprowadzania zmian w tym projekcie w AI studio';

  const base = createFixtureState(true);
  base.linux.terminalHistory = [
    {
      id: 't-subagent-1',
      command: subagentCmd,
      output: 'OK',
      timestamp: now,
      isRootCommand: true,
    },
  ];

  const reconciled = reconcileAllSystemDirectives(base, now);
  assert.equal(reconciled.nikolaAgent?.bridgeStatus, 'CONNECTED_AI_STUDIO');
  assert.equal(reconciled.nikolaAgent?.bridgeMode, 'AI_STUDIO_PROJECT_SUBAGENT');
  assert.equal(reconciled.nikolaAgent?.displayName, 'Nikola');
  assert.ok(reconciled.nikolaAgent?.capabilities && reconciled.nikolaAgent.capabilities.length > 0);
  assert.ok(reconciled.chat.messages.some((m) => m.text.includes('Podłączono do wprowadzania zmian w projekcie w AI Studio')));

  const direct = deployNikolaSubagentProjectConnection(base, now);
  assert.equal(direct.nikolaAgent?.bridgeStatus, 'CONNECTED_AI_STUDIO');
  assert.equal(direct.nikolaAgent?.bridgeMode, 'AI_STUDIO_PROJECT_SUBAGENT');
});

test('isShadowSiV3Directive and deployShadowSiV3Upgrade upgrade to Linux Shadow SI v3.0.0 Omnipoint Nexus with Operator Vault', () => {
  const now = '2026-12-06T22:00:00.000Z';
  const v3Cmd = 'Ulepsz Linux AI Shadow do wersji v3.0.0 oraz system cały moimi projektami i notatkami';
  assert.equal(isShadowSiV3Directive(v3Cmd), true);
  assert.equal(isShadowSiV3Directive('Czy wersja v3.0.0 jest aktywna?'), false);

  const base = createFixtureState(true);
  base.linux.terminalHistory = [
    {
      id: 't-v3-1',
      command: `/root ${v3Cmd}`,
      output: 'OK',
      timestamp: now,
      isRootCommand: true,
    },
  ];

  const reconciled = reconcileAllSystemDirectives(base, now);
  assert.equal(reconciled.version, 'SI-3.0.0');
  assert.match(reconciled.osName, /v3\.0\.0/);
  assert.match(reconciled.kernelVersion, /shadow-si-v3-rt/);
  assert.equal(reconciled.shadowSi?.edition, 'Linux Shadow SI v3.0.0');
  assert.equal(reconciled.shadowSi?.ragContextTokens, 8388608);
  assert.equal(reconciled.vllmEngine.throughputTokensPerSec, 1920);
  assert.equal(reconciled.operatorVault?.version, '3.0.0');
  assert.match(reconciled.chat.channelName, /v3\.0\.0/);

  const direct = deployShadowSiV3Upgrade(base, now);
  assert.equal(direct.version, 'SI-3.0.0');
  assert.equal(direct.pointSingularity?.version, '3.0.0');
});

test('isShadowSiV4Directive and deployShadowSiV4Upgrade upgrade to Linux Shadow SI v4.0.0 Quantum Omnipoint Core', () => {
  const now = '2026-12-06T22:30:00.000Z';
  const v4Cmd = 'Synchronizuj proszę Linux Shadow SI v4.0.0';
  assert.equal(isShadowSiV4Directive(v4Cmd), true);
  assert.equal(isShadowSiV4Directive('Czy wersja v4.0.0 jest dostępna?'), false);

  const base = createFixtureState(true);
  base.linux.terminalHistory = [
    {
      id: 't-v4-1',
      command: `/root ${v4Cmd}`,
      output: 'OK',
      timestamp: now,
      isRootCommand: true,
    },
  ];

  const reconciled = reconcileAllSystemDirectives(base, now);
  assert.equal(reconciled.version, 'SI-4.0.0');
  assert.match(reconciled.osName, /v4\.0\.0/);
  assert.match(reconciled.kernelVersion, /shadow-si-v4-rt/);
  assert.equal(reconciled.shadowSi?.edition, 'Linux Shadow SI v4.0.0');
  assert.equal(reconciled.shadowSi?.ragContextTokens, 16777216);
  assert.equal(reconciled.vllmEngine.throughputTokensPerSec, 2400);
  assert.equal(reconciled.operatorVault?.version, '4.0.0');
  assert.match(reconciled.chat.channelName, /v4\.0\.0/);

  const direct = deployShadowSiV4Upgrade(base, now);
  assert.equal(direct.version, 'SI-4.0.0');
  assert.equal(direct.shadowSi?.ragContextTokens, 16777216);
});


