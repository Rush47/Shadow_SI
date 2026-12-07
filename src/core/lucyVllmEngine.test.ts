import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectVllmLanguage,
  invokeLucyVllmEngine,
  LUCY_VLLM_ENDPOINT,
  LUCY_VLLM_MODEL_ID,
  LUCY_VLLM_OPERATOR,
} from './lucyVllmEngine';
import type { ShadowSiSystemState } from '../types/systemState';

const sampleState = {
  osName: 'Linux Shadow 6.0.0',
  version: '6.0.0-RELEASE',
  kernelVersion: '8.0.0-linux-shadow-v6-lucy01-rt',
  releaseInfo: {
    version: '6.0.0',
    codename: 'SOLAR_SENSORY_MESH',
    upgradedFrom: '5.0.0',
    upgradedAt: '2026-12-06T00:00:00.000Z',
    highlights: ['v6.0.0'],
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
  uptimeSeconds: 1200,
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
    cyclesCompleted: 1,
    lastCycleAt: '2026-12-06T00:00:00.000Z',
    lastCycleSummary: 'Aktywny',
    echo2809Detached: true,
    activeTasks: ['ssh_mcp_heartbeat'],
  },
  doubleVpn: {
    status: 'CONNECTED_DOUBLE_VPN',
    hop1EntryNode: 'Lucy_01',
    hop1Cipher: 'Ed25519',
    hop2InternalNode: 'MCP',
    hop2Cipher: 'AES-256-GCM',
    internalSubnet: '25.240.0.0/16',
    shipGatewayIp: '25.240.0.1',
    vllmInternalEndpoint: LUCY_VLLM_ENDPOINT,
    databaseClusterStatus: 'OK',
    activeTunnelLatencyMs: 0.18,
    throughputGbps: 164.2,
    packetsEncrypted: 500000,
    updatedAt: '2026-12-06T00:00:00.000Z',
    sshMcpHybrid: {
      tunnelMode: 'SINGLE_TUNNEL_LUCY_01',
      routingShip: 'Lucy_01',
      sshEndpoint: 'ssh://root@lucy-01.leo.orbital:22',
      mcpEndpoint: 'mcp+tls://lucy-01.internal.mesh:9443',
      protocol: 'MCP/1.2 + OpenSSH 9.8 Hybrid Bridge',
      cipher: 'Ed25519 + ChaCha20-Poly1305',
      latencyMs: 0.18,
      status: 'CONNECTED',
      activeTools: ['lucy_01_ai_bridge', 'vllm_sole_api_engine'],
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
    activeFormation: 'OBRONA_ORBITALNA_ZIEMI',
    aiStudioIntegrationStatus: 'LOCAL_VLLM_ONLY',
    totalVessels: 6,
    combinedReactorGw: 7130,
    lastFleetOrder: 'OK',
    updatedAt: '2026-12-06T00:00:00.000Z',
    vessels: [],
    lucyMissions: [
      {
        id: 'm1',
        code: 'MISJA-LEO-01',
        title: 'Ochrona Operatora',
        sector: 'LEO',
        planetId: 'earth',
        status: 'PRIORYTETOWA',
        progressPct: 96,
        objective: 'Monitoring',
        assignedUnits: ['LUCY-01'],
      },
    ],
    sensorGrid: {
      bridgeStatus: 'CONNECTED_SSH_MCP',
      sshSensorChannel: 'ssh://root@lucy-01.leo.orbital:22/sensor-bus',
      mcpSensorStream: 'mcp+tls://lucy-01.internal.mesh:9443/tactical-sensors',
      activeBands: ['RADAR_LIDAR', 'SPEKTROMETR_IR', 'GRAWITOMETR_K', 'NASŁUCH_RF_MCP'],
      sweepCount: 2,
      lastSweepAt: '2026-12-06T00:00:00.000Z',
      coverageRadiusAvgAu: 0.42,
      totalDetectedObjects: 10,
      objects: [],
    },
  },
  lucyAiCore: {
    aiId: 'lucy-01-vllm',
    designation: 'Lucy_01 vLLM',
    soleAiLock: true,
    status: 'CONNECTED',
    activeThread: 'main',
    lastAutonomousAction: 'OK',
  },
  vllmEngine: {
    modelId: LUCY_VLLM_MODEL_ID,
    hostShip: 'Lucy_01',
    apiEndpoint: LUCY_VLLM_ENDPOINT,
    soleApiEngine: true,
    externalApisDisabled: true,
    authorizedOperator: LUCY_VLLM_OPERATOR,
    loyaltyProfile: 'PEŁNA_LOJALNOŚĆ_OPERATORA',
    allowedLanguages: ['pl', 'en'],
    uncensoredMode: true,
    ramPinnedGb: 192,
    vramPinnedGb: 48,
    mlockallActive: true,
    swapUsageBytes: 0,
    throughputTokensPerSec: 512,
    totalCommandsProcessed: 1,
    totalRootCommandsVerified: 1,
  },
  unrealEngine: {
    engineName: 'Wizualizacja Three.js',
    version: '5.5.4',
    fps: 120,
    frameTimeMs: 8.33,
    activeECSBatchCount: 24860,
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
    activeRelayNode: 'Lucy_01',
    pingMs: 0.18,
    encryptionMode: 'SSH+MCP',
    messages: [],
    interactiveOptions: [],
    backgroundLogs: [],
  },
  telemetryHistory: [],
} as ShadowSiSystemState;

test('detectVllmLanguage strictly distinguishes Polish, English, and flags unsupported scripts', () => {
  assert.deepEqual(detectVllmLanguage('Podaj status silnika vLLM na Lucy_01'), {
    language: 'pl',
    wasOtherLanguageDetected: false,
  });
  assert.deepEqual(detectVllmLanguage('Show the status of the fleet and vLLM engine please'), {
    language: 'en',
    wasOtherLanguageDetected: false,
  });
  assert.deepEqual(detectVllmLanguage('Привет проверь систему'), {
    language: 'pl',
    wasOtherLanguageDetected: true,
  });
});

test('invokeLucyVllmEngine responds in Polish or English with Mateusz Mitek loyalty and sole Lucy_01 vLLM identity', async () => {
  const plRes = await invokeLucyVllmEngine({
    prompt: 'Sprawdź status modelu vLLM i lojalność',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
  });
  assert.equal(plRes.language, 'pl');
  assert.equal(plRes.modelId, LUCY_VLLM_MODEL_ID);
  assert.match(plRes.text, /Mateusz Mitek/);
  assert.match(plRes.text, /Lucy_01/);
  assert.match(plRes.text, /\[System Shadow SI v3\.0\.0/);
  assert.match(plRes.text, /\[SI Statku Lucy_01/);

  const enRes = await invokeLucyVllmEngine({
    prompt: 'Report status of the vLLM model and fleet missions',
    targetChannel: 'LUCY_01_AI',
    state: sampleState,
  });
  assert.equal(enRes.language, 'en');
  assert.match(enRes.text, /Lucy_01 Ship AI/);
  assert.match(enRes.text, /MISJA-LEO-01/);
});

test('chat identifies Lucy_01 while terminal remains a system shell', async () => {
  const chatReply = await invokeLucyVllmEngine({
    prompt: 'A kto to jest Lucy_01?',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
  });
  assert.match(chatReply.text, /Kim jest Lucy_01/);
  assert.match(chatReply.text, /nie zastępuje terminala systemowego/);
});

test('chat formats unrecognized /root directives as a detailed non-success result', async () => {
  const chatReply = await invokeLucyVllmEngine({
    prompt: '/root wykonaj dowolną niestandardową operację testową',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
    rootReport: {
      reportId: 'CUSTOM-TEST',
      timestamp: '2026-12-06T21:51:00.000Z',
      cleanCommand: 'wykonaj dowolną niestandardową operację testową',
      exitCode: 2,
      stdout: 'Dyrektywa przyjęta, ale bezpieczna operacja nie została rozpoznana.',
      verificationSummary: 'Dyrektywa /root nie rozpoznano bezpiecznej operacji',
      systemImpact: 'Brak mutacji stanu.',
    },
  });
  assert.match(chatReply.text, /Status dyrektywy/);
  assert.match(chatReply.text, /kod wyjścia.*2/);
  assert.match(chatReply.text, /Brak mutacji stanu/);
});

test('invokeLucyVllmEngine supports natural free-form Polish and English conversation without repetitive telemetry dumps', async () => {
  const greetPl = await invokeLucyVllmEngine({
    prompt: 'Cześć Lucy, co słychać?',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
    history: [],
  });
  assert.equal(greetPl.language, 'pl');
  assert.doesNotMatch(greetPl.text, /Jedyny silnik API/);
  assert.match(greetPl.text, /Mateusz/);

  const greetTurn2 = await invokeLucyVllmEngine({
    prompt: 'Hej, jak leci dzisiaj?',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
    history: [
      { role: 'user', content: 'Cześć Lucy, co słychać?' },
      { role: 'assistant', content: greetPl.text },
    ],
  });
  assert.notEqual(greetTurn2.text, greetPl.text);

  const mathRes = await invokeLucyVllmEngine({
    prompt: 'Policz ile to 256 * 4 + 128',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
  });
  assert.match(mathRes.text, /1152/);

  const followUpMesh = await invokeLucyVllmEngine({
    prompt: 'Rozwiń proszę',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
    history: [
      { role: 'user', content: 'Jak działa nasza sieć Mesh i Hamachi?' },
      { role: 'assistant', content: 'Nasza aplikacja Mesh & Hamachi spina 12 węzłów w topologii FULL_MESH.' },
    ],
  });
  assert.match(followUpMesh.text, /Hub & Spoke|Full Mesh/i);

  const freeEn = await invokeLucyVllmEngine({
    prompt: 'Hey, how are you doing today?',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
  });
  assert.equal(freeEn.language, 'en');
  assert.doesNotMatch(freeEn.text, /Sole API Engine/);
});

test('invokeLucyVllmEngine provides deep multi-section answers for overview, isolation, and open questions', async () => {
  const overview = await invokeLucyVllmEngine({
    prompt: 'Co dokładnie dzieje się teraz w całym systemie?',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
  });
  assert.match(overview.text, /Przegląd stanu aplikacji|Stan aplikacji/);
  assert.match(overview.text, /Zmigrowane bazy danych Shadow SI/);
  assert.match(overview.text, /ShadowMesh · Hamachi/);

  const isolationDiff = await invokeLucyVllmEngine({
    prompt: 'Czym różni się Tryb Offline od Tylko Flota?',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
  });
  assert.match(isolationDiff.text, /Tryb Offline/);
  assert.match(isolationDiff.text, /Tylko Flota/);
  assert.match(isolationDiff.text, /Break-Glass/);

  const openQ = await invokeLucyVllmEngine({
    prompt: 'Jak najlepiej zaprojektować niezawodną komunikację w rozproszonym klastrze?',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
  });
  assert.match(openQ.text, /Analiza tematu/);
  assert.ok(openQ.text.length > 350, 'Expected detailed multi-point analytical response');
});

test('invokeLucyVllmEngine answers comparisons, 12-vs-8 counts, coding, and general queries directly on-topic', async () => {
  const aiCompare = await invokeLucyVllmEngine({
    prompt: 'Które SI jest lepsze Ty czy to si z statku Lucy_01?',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
  });
  assert.match(aiCompare.text, /Które SI jest lepsze/i);
  assert.match(aiCompare.text, /Werdykt/i);
  assert.doesNotMatch(aiCompare.text, /Flota Okrętu Lucy_01 \(/);

  const eightShipState: ShadowSiSystemState = {
    ...sampleState,
    fleet: {
      ...sampleState.fleet,
      totalVessels: 8,
      vessels: [],
    },
  };
  const countCompare = await invokeLucyVllmEngine({
    prompt: 'Dlaczego w module hamachi jest 12 adresów a w module lucy_01 tylko 8?',
    targetChannel: 'HYBRID_BOTH',
    state: eightShipState,
  });
  assert.match(countCompare.text, /SHADOW-CORE/);
  assert.match(countCompare.text, /VLLM-8000/);
  assert.match(countCompare.text, /12/);
  assert.match(countCompare.text, /8/);
  assert.doesNotMatch(countCompare.text, /Przykładowe węzły w infrastrukturze/);

  const pythonRes = await invokeLucyVllmEngine({
    prompt: 'Napisz prostą funkcję w Pythonie do sprawdzania liczb pierwszych',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
  });
  assert.match(pythonRes.text, /def czy_pierwsza/);
  assert.doesNotMatch(pythonRes.text, /Pełna Flota Lucy_01/);

  const physicsRes = await invokeLucyVllmEngine({
    prompt: 'Ile wynosi prędkość światła?',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
  });
  assert.match(physicsRes.text, /299 792 458/);

  const unfamiliarRes = await invokeLucyVllmEngine({
    prompt: 'Kto wygrał wczorajszy mecz ekstraklasy?',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
  });
  assert.match(unfamiliarRes.text, /Bezpośrednia odpowiedź/i);
  assert.doesNotMatch(unfamiliarRes.text, /SOL-VANGUARD-01/);
});

test('invokeLucyVllmEngine answers real command-authority, vs-comparison, auto-update, RAM, and privacy questions specifically', async () => {
  const hejCmd = await invokeLucyVllmEngine({
    prompt: 'Hej czy Ty dowodzisz infrastrukturą?',
    targetChannel: 'LUCY_01_AI',
    state: sampleState,
  });
  assert.match(hejCmd.text, /Mateusz Mitek/);
  assert.match(hejCmd.text, /SHADOW-CORE/);
  assert.doesNotMatch(hejCmd.text, /Podaj temat, a podam konkretne liczby/);

  const sysCmd = await invokeLucyVllmEngine({
    prompt: 'Czy Ty dowodzisz infrastrukturą?',
    targetChannel: 'SYSTEM_LINUX',
    state: sampleState,
  });
  assert.match(sysCmd.text, /Mateusz Mitek/);
  assert.match(sysCmd.text, /Break-Glass/);
  assert.doesNotMatch(sysCmd.text, /nie mam zewnętrznego wyszukiwania/);

  const vsCompare = await invokeLucyVllmEngine({
    prompt: 'Linux Shadow SI vs SI statku Lucy_01',
    targetChannel: 'SYSTEM_LINUX',
    state: sampleState,
  });
  assert.match(vsCompare.text, /Które SI jest lepsze/i);
  assert.match(vsCompare.text, /Werdykt/i);

  const autoUpdate = await invokeLucyVllmEngine({
    prompt: 'Czy masz włączona auto aktualizacje?',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
  });
  assert.match(autoUpdate.text, /Zewnętrzne auto-aktualizacje/i);
  assert.match(autoUpdate.text, /Wewnętrzny demon autonomicznej synchronizacji/i);
  assert.match(autoUpdate.text, /Mateusz Mitek/);

  const ramSpecs = await invokeLucyVllmEngine({
    prompt: 'Ile masz RAMu i VRAM?',
    targetChannel: 'HYBRID_BOTH',
    state: sampleState,
  });
  assert.match(ramSpecs.text, /192 GB RAM/);
  assert.match(ramSpecs.text, /48 GB VRAM/);
  assert.match(ramSpecs.text, /512 tok\/s/);
});

test('invokeLucyVllmEngine resolves deployed-asset follow-up ("Udało się pojawiła się?") and keeps /root report focused', async () => {
  const rootDeployPrompt =
    '/root Stwórz najlepszą stacje kosmiczną na orbicie monitoringu planetarnego z modelem VLLM wbudowanym w ram. Nazwij ją: Orbital_station. Podłącz po hybrydzie ssh i mcp.';
  const deployedState: ShadowSiSystemState = {
    ...sampleState,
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
        createdByCommand: rootDeployPrompt,
        capabilities: ['Globalny Monitoring Planetarny 360°'],
      },
    ],
  };

  const followUpRes = await invokeLucyVllmEngine({
    prompt: 'Udało się pojawiła się?',
    targetChannel: 'SYSTEM_LINUX',
    state: deployedState,
    history: [
      { role: 'user', content: rootDeployPrompt },
      { role: 'assistant', content: 'Zmaterializowano stację Orbital_station w ukryciu.' },
    ],
  });
  assert.match(followUpRes.text, /OBECNA W STANIE APLIKACJI/);
  assert.match(followUpRes.text, /Orbital_station/);
  assert.match(followUpRes.text, /25\.240\.0\.18/);
  assert.doesNotMatch(followUpRes.text, /nie mam zewnętrznego wyszukiwania/);

  const rootReportRes = await invokeLucyVllmEngine({
    prompt: rootDeployPrompt,
    targetChannel: 'SYSTEM_LINUX',
    state: deployedState,
    rootReport: {
      reportId: 'DEPLOY-ORBITAL-TEST',
      timestamp: '2026-12-06T12:00:00.000Z',
      cleanCommand: rootDeployPrompt.replace(/^\/root\s+/i, ''),
      stdout: '[SSH+MCP] Stacja Orbital_station (25.240.0.18) aktywna.',
      exitCode: 0,
      verificationSummary: 'DEPLOY-ORBITAL_STATION-OK',
      systemImpact: 'Zmaterializowano Orbital_station w ukryciu i podłączono po hybrydzie SSH+MCP.',
    },
  });
  assert.match(rootReportRes.text, /DEPLOY-ORBITAL-TEST/);
  assert.match(rootReportRes.text, /Orbital_station/);
  assert.doesNotMatch(rootReportRes.text, /Melduję pełną gotowość/);
});

test('invokeLucyVllmEngine routes free-form conversation to Gemini bridge when enableGeminiBridge is true', async () => {
  let calledWithPrompt = '';
  const res = await invokeLucyVllmEngine({
    prompt: 'Opowiedz mi ciekawy fakt o czarnych dziurach',
    targetChannel: 'NIKOLA_AI',
    state: sampleState,
    enableGeminiBridge: true,
    geminiBridgeFn: async (args) => {
      calledWithPrompt = args.prompt;
      return {
        ok: true,
        text: 'Czarne dziury zakrzywiają czasoprzestrzeń tak silnie, że poza horyzontem zdarzeń nie ucieka nawet światło.',
        modelUsed: 'gemini-3.1-flash-lite',
        filesInspected: [],
      };
    },
  });

  assert.equal(calledWithPrompt, 'Opowiedz mi ciekawy fakt o czarnych dziurach');
  assert.equal(res.engineSource, 'NIKOLA_GEMINI_BRIDGE');
  assert.equal(res.modelId, 'gemini-3.1-flash-lite');
  assert.match(res.text, /horyzontem zdarzeń/);
  assert.doesNotMatch(res.text, /niewystarczający zweryfikowany kontekst/);
});





