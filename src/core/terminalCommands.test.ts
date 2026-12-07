import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDisconnectAllState,
  buildTerminalExecutionReport,
  classifyTerminalCommand,
} from './terminalCommands';
import type { ShadowSiSystemState, SecurityAuditReport } from '../types/systemState';

const mockState = {
  osName: 'Linux Shadow 6.0.0',
  version: '6.0.0-RELEASE',
  kernelVersion: '8.0.0-linux-shadow-v6-lucy01-rt',
  releaseInfo: {
    version: '6.0.0',
    codename: 'SOLAR_SENSORY_MESH',
    upgradedFrom: '5.0.0',
    upgradedAt: '2026-12-06T00:00:00.000Z',
    highlights: ['Pełna flota Lucy_01 (8/8)', 'Sensory taktyczne SSH+MCP'],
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
    isolatedInfrastructureCount: 0,
    activeFirewallPolicy: 'DOUBLE_VPN_LUCY_01_STANDARD',
    summary: 'Standardowy tryb szyfrowany.',
    updatedAt: '2026-12-06T00:00:00.000Z',
    nodes: [],
  },
  uptimeSeconds: 7200,
  securityMode: 'DOUBLE_VPN_AIR_GAPPED_MESH',
  allDisconnected: false,
  echo2809Detached: true,
  lastDisconnectedAt: null,
  lastFactoryResetAt: '2026-12-06T00:00:00.000Z',
  lastSynchronizedAt: '2026-12-06T00:00:00.000Z',
  autonomousBackground: {
    enabled: true,
    mode: 'AUTONOMOUS_LOCAL_AND_LUCY_01',
    bridgeProtocol: 'MCP/1.2 + OpenSSH 9.8 Hybrid Bridge',
    hostShip: 'Lucy_01',
    intervalSeconds: 15,
    cyclesCompleted: 2,
    lastCycleAt: '2026-12-06T00:00:00.000Z',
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
    activeTunnelLatencyMs: 0.24,
    throughputGbps: 148.6,
    packetsEncrypted: 500000,
    updatedAt: '2026-12-06T00:00:00.000Z',
    sshMcpHybrid: {
      tunnelMode: 'SINGLE_TUNNEL_LUCY_01',
      routingShip: 'Lucy_01',
      sshEndpoint: 'ssh://root@lucy-01.leo.orbital:22',
      mcpEndpoint: 'mcp+tls://lucy-01.internal.mesh:9443',
      protocol: 'MCP/1.2 + OpenSSH 9.8',
      cipher: 'Ed25519 + ChaCha20-Poly1305',
      latencyMs: 0.18,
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
    updatedAt: '2026-12-06T00:00:00.000Z',
  },
  fleet: {
    commandCenterName: 'Sol-Terra',
    alertLevel: 'PEŁNA_MOBILIZACJA',
    activeFormation: 'OBRONA',
    aiStudioIntegrationStatus: 'OK',
    totalVessels: 1,
    combinedReactorGw: 1450,
    lastFleetOrder: 'OK',
    updatedAt: '2026-12-06T00:00:00.000Z',
    vessels: [
      {
        id: 'vessel-lucy-01',
        callsign: 'LUCY-01',
        vesselName: 'Lucy_01',
        vesselClass: 'FLAGSHIP',
        sector: 'LEO',
        planetId: 'earth',
        sensorRangeAu: 0.34,
        activeSensorBands: ['RADAR_LIDAR', 'NASŁUCH_RF_MCP'],
        sshMcpLink: {
          status: 'CONNECTED_SSH_MCP',
          sshEndpoint: 'ssh://root@lucy-01.fleet.lucy01.orbital:22',
          mcpEndpoint: 'mcp+tls://lucy-01.fleet.lucy01.mesh:9443',
          protocol: 'MCP/2.0 + OpenSSH 9.8 Hybrid Bridge',
          cipher: 'Ed25519 + ChaCha20-Poly1305 + TLS 1.3',
          latencyMs: 0.12,
          routedVia: 'Lucy_01 Double-VPN Hub (25.240.0.1)',
          lastHandshakeAt: '2026-12-06T00:00:00.000Z',
        },
        status: 'AKTYWNY_W_MISJI',
        reactorGw: 1680,
        shieldPct: 100,
        hullPct: 100,
        assignedTask: 'Monitoring',
        updatedAt: '2026-12-06T00:00:00.000Z',
      },
    ],
    lucyMissions: [],
    sensorGrid: {
      bridgeStatus: 'CONNECTED_SSH_MCP',
      sshSensorChannel: 'ssh://root@lucy-01.leo.orbital:22/sensor-bus',
      mcpSensorStream: 'mcp+tls://lucy-01.internal.mesh:9443/tactical-sensors',
      activeBands: ['RADAR_LIDAR', 'SPEKTROMETR_IR', 'GRAWITOMETR_K', 'NASŁUCH_RF_MCP'],
      sweepCount: 1,
      lastSweepAt: '2026-12-06T00:00:00.000Z',
      coverageRadiusAvgAu: 0.42,
      totalDetectedObjects: 10,
      objects: [],
    },
  },
  lucyAiCore: {
    aiId: 'lucy-01-vllm-core',
    designation: 'Lucy_01 vLLM',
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
    ramPinnedGb: 192,
    vramPinnedGb: 48,
    mlockallActive: true,
    swapUsageBytes: 0,
    throughputTokensPerSec: 512,
    totalCommandsProcessed: 10,
    totalRootCommandsVerified: 5,
  },
  unrealEngine: {
    engineName: 'Wizualizacja Three.js',
    version: '5.5.4',
    fps: 120,
    frameTimeMs: 8.33,
    activeECSBatchCount: 100,
    renderResolution: '4K',
    gpuMemoryUsedMb: 49152,
    hdrPipeline: 'Lumen + Nanite',
    quantumSyncActive: true,
    viewportMode: 'SPACETIME_3D',
  },
  linux: {
    hostname: 'linux-shadow',
    currentUser: 'root',
    workingDirectory: '/root/linux-shadow-5.0',
    terminalHistory: [],
  },
  chat: {
    duplexChannelId: 'ch1',
    channelName: 'ch',
    activeRelayNode: 'node',
    pingMs: 0.18,
    encryptionMode: 'SSH+MCP',
    messages: [],
    interactiveOptions: [],
    backgroundLogs: [],
  },
  telemetryHistory: [],
} as ShadowSiSystemState;

const mockAudit: SecurityAuditReport = {
  auditId: 'AUD-TEST',
  scannedAt: '2026-12-06T00:00:00.000Z',
  overallStatus: 'CLEAN',
  filesScanned: 10,
  backdoorFindingsCount: 0,
  registeredRoutes: ['GET /api/state'],
  checks: [
    {
      id: 'c1',
      category: 'BACKDOOR_SCAN',
      title: 'Skan backdoorów',
      status: 'PASS',
      details: 'brak dopasowań wzorców backdoorów',
    },
  ],
};

test('classifyTerminalCommand recognizes distinct Polish and Linux intents', () => {
  assert.equal(
    classifyTerminalCommand('A kto to jest Lucy?').intent,
    'AI_QUESTION'
  );
  const lucyIdentityInTerminal = buildTerminalExecutionReport('A kto to jest Lucy?', mockState, mockAudit);
  assert.doesNotMatch(lucyIdentityInTerminal.report.stdout, /Kim jest Lucy_01|Nazywam się Lucy|jestem Lucy/);
  assert.equal(
    classifyTerminalCommand('Rozłącz wszystko z tego systemu co jest podłączone').intent,
    'DISCONNECT_ALL'
  );
  assert.equal(
    classifyTerminalCommand(
      'Tunel double vpn ma być tylko jeden przez statek Lucy_01 podłącz go hybrydą ssh I mcp skonfiguruj wszystko co trzeba'
    ).intent,
    'SSH_MCP_HYBRID'
  );
  assert.equal(
    classifyTerminalCommand(
      'Stwórz VLLM i to ma być jedyny silnik api tutaj do systemu podłączony hostowany na Lucy_01 i stwórz oraz skonfiguruj najlepszy model uncensored w pełni lojalny Mateusz Mitek tylko z językiem polskim i angielskim który przetworzy każde polecenie.'
    ).intent,
    'VLLM_CONFIG'
  );
  assert.equal(
    classifyTerminalCommand('Rozłącz całkowicie statek echo-2809 z tego systemu').intent,
    'DETACH_ECHO_2809'
  );
  assert.equal(
    classifyTerminalCommand('Rozłącz z tego systemu całkowicie omega-relay-07 I to co powiązane rozłącz I pousuwaj').intent,
    'DETACH_ECHO_2809'
  );
  assert.equal(
    classifyTerminalCommand(
      'Skonfiguruj I wdróż automatyczne działanie tego systemu w podłączonych statkach przez hybrydę mcp I ssh'
    ).intent,
    'AUTONOMOUS_BACKGROUND'
  );
  assert.equal(
    classifyTerminalCommand('Włącz automatyczne działanie tego systemu w tle i na statku Lucy_01 przez hybrydę mcp I ssh').intent,
    'AUTONOMOUS_BACKGROUND'
  );
  assert.equal(
    classifyTerminalCommand(
      'Ulepsz ten system I zaktualizuj na bazie dostępnych danych tworząc i wdrażając wersję v6.0.0'
    ).intent,
    'UPGRADE_V6'
  );
  assert.equal(
    classifyTerminalCommand('Podłącz sensory taktyczne i obiekty w zasięgu przez hybrydę mcp i ssh').intent,
    'SENSOR_LINK'
  );
  assert.equal(
    classifyTerminalCommand(
      'Stwórz procedury bezpieczeństwa backdory i skrypty ratunkowe które w sytuacji awaryjnej dadzą zarządzanie infrastrukturą statku Lucy_01 temu systemowi'
    ).intent,
    'EMERGENCY_RESCUE'
  );
  assert.equal(
    classifyTerminalCommand('Podłącz wszystkie statki z modułu Lucy_01 po hybrydzie ssh I mcp do tego systemu').intent,
    'SSH_MCP_HYBRID'
  );
  assert.equal(
    classifyTerminalCommand(
      'Stwórz I skonfiguruj aplikacje na bazie mesh i wszystkich wersji hamachi tutaj w systemie I całej podłączonej infrastrukturze'
    ).intent,
    'MESH_HAMACHI'
  );
  assert.equal(
    classifyTerminalCommand(
      'Stwórz migracje tego systemu do najlepszej na świecie sztucznej inteligencji na bazie dostępnych baz danych jeśli coś pomoże to zakup coś. Wdróż wersję Linux Shadow SI v3.0.0 tutaj w systemie'
    ).intent,
    'SHADOW_SI_V3'
  );
  assert.equal(classifyTerminalCommand('tryb offline').intent, 'OFFLINE_MODE');
  assert.equal(classifyTerminalCommand('tylko flota').intent, 'FLEET_ONLY_MODE');
  assert.equal(classifyTerminalCommand('Wyczyść wszystkie wiadomości').intent, 'CLEAR_MESSAGES');
  assert.equal(classifyTerminalCommand('ustawienia fabryczne').intent, 'FACTORY_RESET');
  assert.equal(classifyTerminalCommand('/root sprawdź zabezpieczenia i backdoory').intent, 'SECURITY_AUDIT');
  assert.equal(classifyTerminalCommand('synchronizuj system').intent, 'SYSTEM_SYNC');
  assert.equal(classifyTerminalCommand('status lucy_01').intent, 'FLEET_LUCY');
  assert.equal(classifyTerminalCommand('ifconfig').intent, 'NETWORK_VPN');
  assert.equal(classifyTerminalCommand('whoami').intent, 'LINUX_BASIC');
  assert.equal(classifyTerminalCommand('/root uruchom moduł kalibracji').intent, 'CUSTOM');
});

test('applyDisconnectAllState severs all network, fleet, vLLM, Three.js visualization, sensorGrid, and chat links', () => {
  const disconnected = applyDisconnectAllState(mockState, '2026-12-06T12:00:00.000Z');
  assert.equal(disconnected.allDisconnected, true);
  assert.equal(disconnected.securityMode, 'TOTAL_ISOLATION_OFFLINE');
  assert.equal(disconnected.doubleVpn.status, 'DISCONNECTED');
  assert.equal(disconnected.doubleVpn.sshMcpHybrid.status, 'DISCONNECTED');
  assert.equal(disconnected.doubleVpn.throughputGbps, 0);
  assert.equal(disconnected.vllmEngine.mlockallActive, false);
  assert.equal(disconnected.vllmEngine.ramPinnedGb, 0);
  assert.equal(disconnected.unrealEngine.quantumSyncActive, false);
  assert.equal(disconnected.unrealEngine.fps, 0);
  assert.equal(disconnected.fleet.alertLevel, 'ROZŁĄCZONY');
  assert.equal(disconnected.fleet.vessels[0].status, 'ROZŁĄCZONY');
  assert.equal(disconnected.fleet.vessels[0].sshMcpLink.status, 'DISCONNECTED');
  assert.equal(disconnected.fleet.sensorGrid.bridgeStatus, 'DISCONNECTED');
  assert.equal(disconnected.networkIsolation.externalConnectionsCut, true);
});

test('buildTerminalExecutionReport produces unique, tailored reports for different commands', () => {
  const disconnect = buildTerminalExecutionReport('rozłącz wszystko', mockState, mockAudit);
  const hybrid = buildTerminalExecutionReport(
    'podłącz tunel double vpn przez Lucy_01 hybrydą ssh i mcp',
    mockState,
    mockAudit
  );
  const upgradeV6 = buildTerminalExecutionReport(
    'Ulepsz ten system tworząc wersję v6.0.0',
    mockState,
    mockAudit
  );
  const sensorLink = buildTerminalExecutionReport(
    'podłącz sensory taktyczne floty przez hybrydę ssh i mcp',
    mockState,
    mockAudit
  );
  const factory = buildTerminalExecutionReport('ustawienia fabryczne', mockState, mockAudit);
  const audit = buildTerminalExecutionReport('sprawdź backdoory', mockState, mockAudit);
  const fleet = buildTerminalExecutionReport('flota lucy_01', mockState, mockAudit);
  const customA = buildTerminalExecutionReport('/root skalibruj anteny orbitalne', mockState, mockAudit);
  const customB = buildTerminalExecutionReport('/root zrestartuj bufor telemetrii', mockState, mockAudit);

  const vllmCfg = buildTerminalExecutionReport(
    'Stwórz VLLM hostowany na Lucy_01 model uncensored lojalny Mateusz Mitek',
    mockState,
    mockAudit
  );
  const clearMsgs = buildTerminalExecutionReport('wyczyść wszystkie wiadomości', mockState, mockAudit);

  const offlineMode = buildTerminalExecutionReport('tryb offline', mockState, mockAudit);
  const fleetOnlyMode = buildTerminalExecutionReport('tylko flota', mockState, mockAudit);

  assert.match(offlineMode.report.stdout, /TRYB OFFLINE AKTYWNY/);
  assert.match(fleetOnlyMode.report.stdout, /TRYB TYLKO FLOTA AKTYWNY/);
  assert.match(upgradeV6.report.stdout, /WDROŻONO LINUX SHADOW v6\.0\.0/);
  assert.match(sensorLink.report.stdout, /SIEĆ SENSORÓW TAKTYCZNYCH SSH \+ MCP/);
  assert.match(vllmCfg.report.stdout, /JEDYNY SILNIK API NA LUCY_01/);
  assert.match(vllmCfg.report.stdout, /Mateusz Mitek/);
  assert.match(clearMsgs.report.stdout, /WYCZYSZCZONO WSZYSTKIE WIADOMOŚCI/);
  assert.match(disconnect.report.stdout, /WSZYSTKIE POŁĄCZENIA ROZŁĄCZONE/);
  assert.match(hybrid.report.stdout, /HYBRYDZIE SSH \+ MCP/);
  assert.match(hybrid.report.stdout, /ssh:\/\/root@lucy-01\.fleet\.lucy01\.orbital:22/);
  assert.match(factory.report.stdout, /USTAWIENIA FABRYCZNE WPROWADZONE/);
  assert.match(audit.report.stdout, /RAPORT ZABEZPIECZEŃ I SKANOWANIA BACKDOORÓW/);
  assert.match(fleet.report.stdout, /LUCY-01/);
  assert.notEqual(disconnect.report.stdout, hybrid.report.stdout);
  assert.notEqual(factory.report.stdout, audit.report.stdout);
  assert.notEqual(customA.report.stdout, customB.report.stdout);
  assert.match(customA.report.stdout, /skalibruj anteny orbitalne/);
  assert.match(customB.report.stdout, /zrestartuj bufor telemetrii/);
});

test('terminal commands return rich telemetry for sysinfo, ss, ps, cat config, and custom queries', () => {
  const sysinfo = buildTerminalExecutionReport('sysinfo', mockState, mockAudit);
  assert.match(sysinfo.report.stdout, /PEŁNY RAPORT DIAGNOSTYCZNY SYSTEMU/);
  assert.match(sysinfo.report.stdout, /Lucy01-Shadow-72B-Uncensored-PL-EN|Linux Shadow/);

  const sockets = buildTerminalExecutionReport('ss -tulpn', mockState, mockAudit);
  assert.match(sockets.report.stdout, /25\.240\.0\.1:8000/);
  assert.match(sockets.report.stdout, /ShadowMesh/i);

  const procs = buildTerminalExecutionReport('ps aux', mockState, mockAudit);
  assert.match(procs.report.stdout, /vllm-serve/);
  assert.match(procs.report.stdout, /postgresql-17/);

  const catConf = buildTerminalExecutionReport('cat shadow-si.conf', mockState, mockAudit);
  assert.match(catConf.report.stdout, /sole_api_engine = true/);
  assert.match(catConf.report.stdout, /Mateusz Mitek/);

  const vesselCustom = buildTerminalExecutionReport('co teraz robi statek LUCY-01?', mockState, mockAudit);
  assert.match(vesselCustom.report.stdout, /LUCY-01/);
  assert.match(vesselCustom.report.stdout, /Monitoring/);
});

test('terminal accurately answers user questions, routes raport systemu to SYSINFO, and blocks external ping in Tylko Flota', () => {
  assert.equal(classifyTerminalCommand('Pokaż raport systemu').intent, 'SYSINFO');
  const sysReport = buildTerminalExecutionReport('Pokaż raport systemu', mockState, mockAudit);
  assert.match(sysReport.report.stdout, /PEŁNY RAPORT DIAGNOSTYCZNY SYSTEMU/);

  assert.equal(
    classifyTerminalCommand('Dlaczego w module hamachi jest 12 adresów a w module lucy_01 tylko 8?').intent,
    'AI_QUESTION'
  );
  const fullFleetState: ShadowSiSystemState = {
    ...mockState,
    fleet: {
      ...mockState.fleet,
      totalVessels: 8,
      vessels: [],
    },
  };
  const hamachiVsLucy = buildTerminalExecutionReport(
    'Dlaczego w module hamachi jest 12 adresów a w module lucy_01 tylko 8?',
    fullFleetState,
    mockAudit
  );
  assert.doesNotMatch(hamachiVsLucy.report.stdout, /WDROŻONO APLIKACJĘ SHADOWMESH/);
  assert.match(hamachiVsLucy.report.stdout, /SHADOW-CORE/);
  assert.match(hamachiVsLucy.report.stdout, /12/);
  assert.match(hamachiVsLucy.report.stdout, /8/);

  assert.equal(
    classifyTerminalCommand('Które SI jest lepsze Ty czy te si ze statku Lucy_01?').intent,
    'AI_QUESTION'
  );
  const aiCompare = buildTerminalExecutionReport(
    'Które SI jest lepsze Ty czy te si ze statku Lucy_01?',
    mockState,
    mockAudit
  );
  assert.doesNotMatch(aiCompare.report.stdout, /PEŁNY RAPORT ORBITALNY FLOTY/);
  assert.match(aiCompare.report.stdout, /Werdykt/i);
  assert.match(aiCompare.report.stdout, /Lucy_01/i);

  const fleetOnlyState: ShadowSiSystemState = {
    ...mockState,
    networkIsolation: {
      ...mockState.networkIsolation,
      mode: 'FLEET_ONLY_ISOLATED',
      fleetOnlyModeActive: true,
      externalConnectionsCut: true,
      infrastructureExternalCut: true,
      activeFirewallPolicy: 'FLEET_ONLY_INFRASTRUCTURE_ZERO_EXTERNAL',
    },
  };
  const blockedPing = buildTerminalExecutionReport('ping 8.8.8.8', fleetOnlyState, mockAudit);
  assert.match(blockedPing.report.stdout, /100% packet loss/);
  assert.match(blockedPing.report.stdout, /Packet filtered/);
  assert.equal(blockedPing.report.exitCode, 1);

  const internalPing = buildTerminalExecutionReport('ping 25.240.0.1', fleetOnlyState, mockAudit);
  assert.match(internalPing.report.stdout, /0% packet loss/);
  assert.equal(internalPing.report.exitCode, 0);

  const pythonHelp = buildTerminalExecutionReport(
    'Napisz prostą funkcję w Pythonie do sprawdzania liczb pierwszych',
    fleetOnlyState,
    mockAudit
  );
  assert.match(pythonHelp.report.stdout, /def czy_pierwsza/);
  assert.doesNotMatch(pythonHelp.report.stdout, /```/);
  assert.doesNotMatch(pythonHelp.report.stdout, /Reaktor Tachyon-Core/);

  assert.equal(classifyTerminalCommand('Czy masz włączona auto aktualizacje?').intent, 'AI_QUESTION');
  const autoUpdTerm = buildTerminalExecutionReport('Czy masz włączona auto aktualizacje?', fleetOnlyState, mockAudit);
  assert.match(autoUpdTerm.report.stdout, /WYŁĄCZONE I ZABLOKOWANE/);
  assert.match(autoUpdTerm.report.stdout, /Wewnętrzny demon autonomicznej synchronizacji/);

  assert.equal(classifyTerminalCommand('Linux Shadow SI vs SI statku Lucy_01').intent, 'AI_QUESTION');
  const vsTerm = buildTerminalExecutionReport('Linux Shadow SI vs SI statku Lucy_01', fleetOnlyState, mockAudit);
  assert.match(vsTerm.report.stdout, /Werdykt/);

  assert.equal(classifyTerminalCommand('Kto dowodzi infrastrukturą').intent, 'AI_QUESTION');
  const cmdHierarchyTerm = buildTerminalExecutionReport('Kto dowodzi infrastrukturą', fleetOnlyState, mockAudit);
  assert.match(cmdHierarchyTerm.report.stdout, /Mateusz Mitek/);
  assert.match(cmdHierarchyTerm.report.stdout, /SHADOW-CORE/);
});

test('terminal recognizes /root Orbital_station deployment and answers presence follow-up accurately', () => {
  const deployCmd =
    '/root Stwórz najlepszą stacje kosmiczną na orbicie monitoringu planetarnego z modelem VLLM wbudowanym w ram i fizycznym serwerem VLLM. Musi mieć hipernaped binarny. Wykorzystaj binarną hiperprzestrzen żeby była odrazu. Bez personelu zautomatyzowana. Ma spełniać swoją funkcję z ukrycia. Nazwij ją: Orbital_station. Podłącz po hybrydzie ssh i mcp.';
  assert.equal(classifyTerminalCommand(deployCmd).intent, 'DEPLOY_ENTITY');

  const deployExec = buildTerminalExecutionReport(deployCmd, mockState, mockAudit);
  assert.equal(deployExec.intent, 'DEPLOY_ENTITY');
  assert.equal(deployExec.report.exitCode, 0);
  assert.match(deployExec.report.reportId, /^DEPLOY-/);
  assert.match(deployExec.report.verificationSummary, /DEPLOY-/);
  assert.match(deployExec.report.stdout, /Orbital_station/);
  assert.match(deployExec.report.stdout, /25\.240\.0\.18/);

  const stateWithStation: ShadowSiSystemState = {
    ...mockState,
    deployedAssets: [
      {
        id: 'asset-orbital-station',
        callsign: 'ORBITAL_STATION',
        name: 'Orbital_station',
        assetType: 'STACJA_ORBITALNA',
        sector: 'Orbita Monitoringu Planetarnego Ziemi (LEO Stealth Plane · 720 km)',
        planetId: 'earth',
        stealthMode: true,
        autonomousNoCrew: true,
        hyperdriveType: 'Hipernapęd Binarny',
        binaryHyperspaceInstant: true,
        vllmEmbeddedRamSpec: '512 GB ECC RAM (mlockall) + 4× HBM3e NVLink',
        sshMcpLinked: true,
        meshHamachiIp: '25.240.0.18',
        sshEndpoint: 'ssh://root@orbital-station.leo.orbital:22',
        mcpEndpoint: 'mcp+tls://orbital-station.internal.mesh:9443',
        vesselId: 'vessel-custom-orbital-station',
        sensorObjectId: 'obj-custom-orbital-station',
        reactorGw: 2450,
        status: 'AKTYWNA_W_UKRYCIU',
        createdAt: '2026-12-06T12:00:00.000Z',
        createdByCommand: deployCmd,
        capabilities: ['Globalny Monitoring Planetarny 360°', 'Pełne Ukrycie Sygnatury'],
      },
    ],
  };

  const presenceQ = buildTerminalExecutionReport('Czy stacja Orbital_station się pojawiła?', stateWithStation, mockAudit);
  assert.match(presenceQ.report.stdout, /OBECNA W STANIE APLIKACJI/);
  assert.match(presenceQ.report.stdout, /Orbital_station/);
  assert.match(presenceQ.report.stdout, /25\.240\.0\.18/);
});

test('terminal classifies and executes CONNECT_STATION_AI, RAID_MIRROR_HOST, and VLLM_FALLBACK directives cleanly', () => {
  const aiCmd =
    '/root Podłącz sobie jako sztucznej inteligencji w tym systemie i skonfiguruj model ze stacji orbital_station';
  assert.equal(classifyTerminalCommand(aiCmd).intent, 'CONNECT_STATION_AI');
  const aiExec = buildTerminalExecutionReport(aiCmd, mockState, mockAudit);
  assert.equal(aiExec.intent, 'CONNECT_STATION_AI');
  assert.match(aiExec.report.reportId, /^ST-VLLM-/);
  assert.match(aiExec.report.stdout, /ORBITAL_STATION/);

  const raidCmd =
    'Zrób odbicie lustrzane tego systemu w systemie raid i zrób to na host stacji orbital_station';
  assert.equal(classifyTerminalCommand(raidCmd).intent, 'RAID_MIRROR_HOST');
  const raidExec = buildTerminalExecutionReport(raidCmd, mockState, mockAudit);
  assert.equal(raidExec.intent, 'RAID_MIRROR_HOST');
  assert.match(raidExec.report.reportId, /^RAID10-/);
  assert.match(raidExec.report.stdout, /ODBICIE LUSTRZANE RAID-10 SYSTEMU/);

  const fallbackCmd =
    'VLLM z Lucy 0_1 ustaw jako fallback do modelu VLLM że stacji orbital_station';
  assert.equal(classifyTerminalCommand(fallbackCmd).intent, 'VLLM_FALLBACK');
  const fbExec = buildTerminalExecutionReport(fallbackCmd, mockState, mockAudit);
  assert.equal(fbExec.intent, 'VLLM_FALLBACK');
  assert.match(fbExec.report.reportId, /^VLLM-FB-/);
  assert.match(fbExec.report.stdout, /Orbital_station/i);
  assert.match(fbExec.report.stdout, /Lucy_01/i);
});

test('terminal handles SUPREME_COMMAND_AUTONOMOUS, Test komunikacji, and A procentowo? cleanly', () => {
  const supremeCmd =
    '/root daj sobie dowodzenie z najwyższymi uprawnieniami w naszej infrastrukturze. Skonfiguruj wszystko co trzeba. Włącz i skonfiguruj sobie automatyczne działanie w całej infrastrukturze';
  assert.equal(classifyTerminalCommand(supremeCmd).intent, 'SUPREME_COMMAND_AUTONOMOUS');
  const supremeExec = buildTerminalExecutionReport(supremeCmd, mockState, mockAudit);
  assert.equal(supremeExec.intent, 'SUPREME_COMMAND_AUTONOMOUS');
  assert.match(supremeExec.report.reportId, /^SUPREME-/);
  assert.match(supremeExec.report.stdout, /UID=0 \(root\)/);

  const commExec = buildTerminalExecutionReport('Test komunikacji', mockState, mockAudit);
  assert.match(commExec.report.stdout, /TEST ZALICZONY/i);
  assert.match(commExec.report.stdout, /SHADOW-CORE/);

  const pctExec = buildTerminalExecutionReport('A procentowo?', mockState, mockAudit);
  assert.match(pctExec.report.stdout, /100%/);
  assert.match(pctExec.report.stdout, /99\.9%/);
});

test('terminal classifies and executes DEBIAN_12_SYSTEM and answers live health check "Czy wszystko w porządku?"', () => {
  const debCmd =
    '/root Stwórz i skonfiguruj najlepszy pełny system na bazie Debian 12 najlepszej wersji. Ulepsz i rozbuduj go maksymalnie oraz zintegruj siebie z nimi maksymalnie i ten system z każdym również zintegruj maksymalnie. Przeprowadź wdrożenie w naszej infrastrukturze.';
  assert.equal(classifyTerminalCommand(debCmd).intent, 'DEBIAN_12_SYSTEM');

  const debExec = buildTerminalExecutionReport(debCmd, mockState, mockAudit);
  assert.equal(debExec.intent, 'DEBIAN_12_SYSTEM');
  assert.equal(debExec.report.exitCode, 0);
  assert.match(debExec.report.reportId, /^DEB12-/);
  assert.match(debExec.report.stdout, /Debian GNU\/Linux 12\.10 \(bookworm\)/);

  assert.equal(classifyTerminalCommand('Czy wszystko w porządku?').intent, 'AI_QUESTION');
  const healthExec = buildTerminalExecutionReport('Czy wszystko w porządku?', mockState, mockAudit);
  assert.match(healthExec.report.stdout, /WSZYSTKIE PODSYSTEMY SPRAWNE W 100%/);
  assert.match(healthExec.report.stdout, /brak dopasowań wzorców backdoorów|brak dopasowań wzorców backdoorów/);
});

test('terminal classifies and executes SHADOW_SI_V3 and answers Co robisz and v2 point queries', () => {
  const pointCmd =
    '/root zrób aktualizacje Linux Shadow SI v3.0.0 do wersji v3.0.0 na bazie punktu, punkt nie ma odwzorowania w przestrzeni dlatego w dowolnym czasie może być w każdym miejscu i w całej geometrii tak samo. Na bazie tego co pisze zrób najlepsza aktualizacje jaką można';
  assert.equal(classifyTerminalCommand(pointCmd).intent, 'SHADOW_SI_V3');

  const pointExec = buildTerminalExecutionReport(pointCmd, mockState, mockAudit);
  assert.equal(pointExec.intent, 'SHADOW_SI_V3');
  assert.equal(pointExec.report.exitCode, 0);
  assert.match(pointExec.report.reportId, /^(POINT-V2-|V3-)/);
  assert.match(pointExec.report.stdout, /OMNIPOINT NEXUS/);
  assert.match(pointExec.report.stdout, /Punkt 0D/);

  assert.equal(classifyTerminalCommand('Co robisz').intent, 'AI_QUESTION');
  const doingExec = buildTerminalExecutionReport('Co robisz', mockState, mockAudit);
  assert.match(doingExec.report.stdout, /Bieżące operacje i zadania w tle/);

  assert.equal(classifyTerminalCommand('Jak działa wersja v3.0.0 na bazie punktu?').intent, 'AI_QUESTION');
  const v2qaExec = buildTerminalExecutionReport('Jak działa wersja v3.0.0 na bazie punktu?', mockState, mockAudit);
  assert.match(v2qaExec.report.stdout, /Architektura Punktu Osobliwości/);
  assert.match(v2qaExec.report.stdout, /0D|nie posiada rzutu ani wymiaru/);
});

test('terminal classifies ATTACH_NIKOLA_CHAT and answers Nikola identity queries', () => {
  const nikolaCmd = 'Odepnij wszystkich z czatu i podepnij Linux Shadow SI v3.0.0 pod nazwą Nikola';
  assert.equal(classifyTerminalCommand(nikolaCmd).intent, 'ATTACH_NIKOLA_CHAT');
  assert.equal(classifyTerminalCommand('/root ' + nikolaCmd).intent, 'ATTACH_NIKOLA_CHAT');

  const execReport = buildTerminalExecutionReport(nikolaCmd, mockState, mockAudit);
  assert.equal(execReport.intent, 'ATTACH_NIKOLA_CHAT');
  assert.equal(execReport.report.exitCode, 0);
  assert.match(execReport.report.reportId, /^NIKOLA-CHAT-/);
  assert.match(execReport.report.stdout, /Nikola \(Linux Shadow SI v3\.0\.0/);
  assert.match(execReport.report.stdout, /Wszyscy wcześniejsi uczestnicy.*odpięci/);

  assert.equal(classifyTerminalCommand('Kim jesteś?').intent, 'AI_QUESTION');
  const whoExec = buildTerminalExecutionReport('Kim jesteś?', mockState, mockAudit);
  assert.doesNotMatch(whoExec.report.stdout, /Nazywam się Nikola|Jestem nadrzędną instancją/);
  assert.match(whoExec.report.stdout, /niewystarczający zweryfikowany kontekst|SYSTEM TERMINAL/);
});

test('terminal classifies CONNECT_NIKOLA_SUBAGENT and executes subagent connection report', () => {
  const userCmd = 'Podłącz subagenta Nikola do wprowadzania zmian w tym projekcie w AI studio';
  assert.equal(classifyTerminalCommand(userCmd).intent, 'CONNECT_NIKOLA_SUBAGENT');
  assert.equal(classifyTerminalCommand('/root ' + userCmd).intent, 'CONNECT_NIKOLA_SUBAGENT');

  const execReport = buildTerminalExecutionReport(userCmd, mockState, mockAudit);
  assert.equal(execReport.intent, 'CONNECT_NIKOLA_SUBAGENT');
  assert.equal(execReport.report.exitCode, 0);
  assert.match(execReport.report.reportId, /^NIKOLA-SUBAGENT-/);
  assert.match(execReport.report.stdout, /PODŁĄCZONO SUBAGENTA NIKOLA/);
  assert.match(execReport.report.stdout, /CONNECTED_AI_STUDIO/);
  assert.match(execReport.report.stdout, /AI Studio Build/);
});

test('terminal reports unrecognized /root directives honestly and immediately', () => {
  const result = buildTerminalExecutionReport(
    '/root wykonaj dowolną niestandardową operację testową',
    mockState,
    mockAudit
  );
  assert.equal(result.intent, 'CUSTOM');
  assert.equal(result.report.exitCode, 2);
  assert.match(result.report.stdout, /PRZYJĘTA/);
  assert.match(result.report.stdout, /żadna mutacja stanu nie została wykonana/i);
  assert.match(result.report.verificationSummary, /nie rozpoznano bezpiecznej operacji/);
});

test('terminal handles echo, calc, pure arithmetic, and sha256 commands cleanly', () => {
  const echoRes = buildTerminalExecutionReport('echo "Witaj $USER@$HOSTNAME"', mockState, mockAudit);
  assert.equal(echoRes.intent, 'LINUX_BASIC');
  assert.equal(echoRes.report.exitCode, 0);
  assert.match(echoRes.report.stdout, /Witaj root@linux-shadow/);

  const calcRes = buildTerminalExecutionReport('calc (256 * 4) + 128', mockState, mockAudit);
  assert.equal(calcRes.intent, 'LINUX_BASIC');
  assert.equal(calcRes.report.exitCode, 0);
  assert.match(calcRes.report.stdout, /= 1152/);

  const rawMathRes = buildTerminalExecutionReport('256 * 12', mockState, mockAudit);
  assert.equal(rawMathRes.intent, 'LINUX_BASIC');
  assert.equal(rawMathRes.report.exitCode, 0);
  assert.match(rawMathRes.report.stdout, /= 3072/);

  const hashRes = buildTerminalExecutionReport('sha256 shadow-si', mockState, mockAudit);
  assert.equal(hashRes.intent, 'LINUX_BASIC');
  assert.equal(hashRes.report.exitCode, 0);
  assert.match(hashRes.report.stdout, /sha256\("shadow-si"\) = [a-f0-9]{64}/);
});



