import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import type {
  EchoSpacetimeSystemState,
  ChatMessage,
  ChatInteractiveOption,
  SystemBackgroundLog,
  LiveTelemetrySample,
  RootExecutionReport,
  DoubleVpnNetworkState,
  HybridChatTarget,
  NetworkIsolationMode,
} from './src/types/echoLinux';

import {
  ALLOWED_ALERT_LEVELS,
  ALLOWED_VESSEL_STATUSES,
  isPathConfinedToBase,
  runWorkspaceSecurityAudit,
  sanitizeBoundedString,
} from './src/core/securityAudit';
import {
  applyDisconnectAllState,
  buildTerminalExecutionReport,
  classifyTerminalCommand,
} from './src/core/terminalCommands';
import {
  invokeLucyVllmEngine,
  LUCY_VLLM_ENDPOINT,
  LUCY_VLLM_MODEL_ID,
  LUCY_VLLM_OPERATOR,
} from './src/core/lucyVllmEngine';
import {
  connectAllFleetVesselsSshMcp,
  countActiveAutonomousShips,
  countConnectedSshMcpVessels,
  createDefaultSensorGrid,
  createFullLucyFleetVessels,
  deployAutonomousAgentsOnConnectedShips,
  pauseAutonomousAgentsOnShips,
  runSshMcpSensorSweep,
  tickAutonomousAgentsOnShips,
} from './src/core/sensorMesh';
import {
  createDefaultEmergencyRecoveryState,
  deactivateEmergencyOverride,
  executeEmergencyRescueScript,
} from './src/core/emergencyRecovery';
import {
  applyNetworkIsolationMode,
  createDefaultNetworkIsolationState,
} from './src/core/networkIsolation';
import {
  ALLOWED_HAMACHI_VERSIONS,
  ALLOWED_MESH_TOPOLOGIES,
  createDefaultMeshHamachiState,
  redeployMeshHamachiInfrastructure,
  setMeshTopology,
  syncMeshWithIsolationMode,
  toggleHamachiVersion,
} from './src/core/meshHamachi';
import {
  acquireSiProcurementModule,
  ALLOWED_SI_PROCUREMENT_IDS,
  createDefaultShadowSiState,
  getSiComputeMetrics,
  runShadowSiMigration,
  syncShadowSiIsolation,
} from './src/core/shadowSiMigration';
import { deployCustomEntityIntoState } from './src/core/customDeployments';
import {
  activateSupremeCommandAndAutomation,
  configureRaidMirrorOnHost,
  configureVllmFallbackChain,
  deployDebian12FullSystemIntegration,
  deployNikolaChatAttachment,
  deployPointSingularityV2Upgrade,
  promoteStationAiVllmHost,
  reconcileAllSystemDirectives,
} from './src/core/raidMirror';

dotenv.config();

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.resolve(DATA_DIR, 'echo_spacetime_linux_5_state.json');
const ALLOWED_ISOLATION_MODES = new Set<NetworkIsolationMode>([
  'STANDARD_DOUBLE_VPN',
  'OFFLINE_EXTERNAL_CUT',
  'FLEET_ONLY_ISOLATED',
]);
const REGISTERED_API_ROUTES = [
  'GET /api/state',
  'GET /api/security/audit',
  'POST /api/system/disconnect-all',
  'POST /api/system/factory-reset',
  'POST /api/system/sync',
  'POST /api/system/autonomous',
  'POST /api/raid/mirror',
  'POST /api/vllm/fallback',
  'POST /api/network/isolation',
  'POST /api/mesh/configure',
  'POST /api/mesh/deploy',
  'POST /api/si/migrate',
  'POST /api/si/procure',
  'POST /api/fleet/control',
  'POST /api/fleet/connect-ssh-mcp',
  'POST /api/sensors/scan',
  'POST /api/emergency/execute',
  'POST /api/emergency/nominal',
  'POST /api/linux/terminal',
  'POST /api/chat',
  'POST /api/chat/clear',
  'POST /v1/chat/completions',
];

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function createDefaultDoubleVpnState(): DoubleVpnNetworkState {
  const now = new Date().toISOString();
  return {
    status: 'CONNECTED_DOUBLE_VPN',
    hop1EntryNode: 'Jeden Tunel Double-VPN · Brama Okrętu Lucy_01 (ssh://lucy-01.leo.orbital:22)',
    hop1Cipher: 'OpenSSH 9.8 Ed25519 + WireGuard ChaCha20-Poly1305',
    hop2InternalNode: 'Most Hybrydowy MCP Okrętu Lucy_01 (mcp+tls://25.240.0.1:9443)',
    hop2Cipher: 'AES-256-GCM + TLS 1.3 Mutual Auth (Wyłącznie przez statek Lucy_01)',
    internalSubnet: '25.240.0.0/16 (Jeden Tunel Double-VPN przez Lucy_01)',
    shipGatewayIp: '25.240.0.1 (Lucy_01)',
    vllmInternalEndpoint: LUCY_VLLM_ENDPOINT,
    databaseClusterStatus: 'PostgreSQL 17 + VectorDB + SensorDB przez tunel Lucy_01 · ZSYNCHRONIZOWANO',
    activeTunnelLatencyMs: 0.12,
    throughputGbps: 192.4,
    packetsEncrypted: 618420,
    updatedAt: now,
    sshMcpHybrid: {
      tunnelMode: 'SINGLE_TUNNEL_LUCY_01',
      routingShip: 'Lucy_01',
      sshEndpoint: 'ssh://root@lucy-01.leo.orbital:22',
      mcpEndpoint: 'mcp+tls://lucy-01.internal.mesh:9443',
      protocol: 'MCP/2.0 + OpenSSH 9.8 Hybrid Sensor Bridge',
      cipher: 'Ed25519 + ChaCha20-Poly1305 + AES-256-GCM',
      latencyMs: 0.12,
      status: 'CONNECTED',
      activeTools: [
        'vllm_sole_api_engine',
        'lucy_01_ai_bridge',
        'ssh_mcp_sensor_grid',
        'tactical_lidar_radar_stream',
        'emergency_failsafe_override',
        'fleet_missions_sync',
      ],
    },
    formulas: [
      {
        id: 'formula-vllm-hybrid',
        title: 'Przepustowość Hybrydowa vLLM v6 (CPU+GPU)',
        formulaExpression: 'T_tok = (N_CPU · f_AVX512 + N_GPU · BW_HBM3e) / S_param',
        computedValue: '740.0',
        unit: 'tok/s',
        description: '96 wątków CPU AVX-512/AMX + 24 576 rdzeni Tensor GPU w pamięci 256 GB RAM + 64 GB VRAM',
      },
      {
        id: 'formula-double-vpn',
        title: 'Pojedynczy Tunel Double-VPN v6 przez Lucy_01 (SSH + MCP)',
        formulaExpression: 'Δt_hybrid = τ_SSH(Lucy_01) + τ_MCP2(25.240.0.1) + ε_sensor',
        computedValue: '0.12',
        unit: 'ms',
        description: 'Jeden dedykowany tunel Double-VPN kierowany wyłącznie przez Lucy_01 z magistralą sensorów SSH+MCP',
      },
      {
        id: 'formula-fleet-power',
        title: 'Bilans Energetyczny Pełnej Floty Lucy_01 (8/8)',
        formulaExpression: 'P_total = ∑(P_1..8 · η_sync) + P_sensor_mesh',
        computedValue: '8 250.0',
        unit: 'GW',
        description: 'Suma mocy wszystkich 8 aktywnych jednostek floty Lucy_01 w całym Układzie Słonecznym',
      },
      {
        id: 'formula-ram-lock',
        title: 'Spójność Pamięci RAM v6 (mlockall) i Bufora Sensorów',
        formulaExpression: 'M_pinned = M_weights(192GB) + M_kv_cache(64GB)',
        computedValue: '256.0 / 384.0',
        unit: 'GB RAM',
        description: 'Zero użycia przestrzeni wymiany (Swap = 0 B) w hybrydowym moście SSH+MCP v2.0',
      },
    ],
  };
}

function generateInitialTelemetryHistory(): LiveTelemetrySample[] {
  const samples: LiveTelemetrySample[] = [];
  const nowMs = Date.now();
  for (let i = 20; i >= 0; i--) {
    const t = new Date(nowMs - i * 1500).toISOString();
    const phase = (20 - i) * 0.45;
    samples.push({
      tick: 1600 - i,
      timestamp: t,
      reactorGw: Number((1620 + Math.sin(phase) * 35).toFixed(1)),
      neuralTops: Number((1240 + Math.cos(phase * 1.2) * 22).toFixed(1)),
      unityFps: Number((119.6 + Math.sin(phase * 0.8) * 0.35).toFixed(1)),
      frameTimeMs: Number((8.35 - Math.sin(phase * 0.8) * 0.03).toFixed(2)),
      irqLatencyUs: Number((0.28 + Math.abs(Math.sin(phase)) * 0.06).toFixed(2)),
      shieldPct: 100.0,
    });
  }
  return samples;
}

function buildInteractiveOptions(): ChatInteractiveOption[] {
  return [
    {
      id: uid('opt'),
      label: 'Przegląd całego systemu',
      commandPrompt: 'Co dokładnie dzieje się teraz w całym systemie i we flocie?',
      actionType: 'DIAGNOSTIC',
    },
    {
      id: uid('opt'),
      label: 'Obiekty na sensorach',
      commandPrompt: 'Pokaż wszystkie obiekty wykryte przez sensory taktyczne SSH+MCP',
      actionType: 'DIAGNOSTIC',
    },
    {
      id: uid('opt'),
      label: 'Bazy Shadow SI & Mesh',
      commandPrompt: 'Wyjaśnij szczegółowo bazy danych Shadow SI v1.0.0 i pamięć HBM3e',
      actionType: 'DIAGNOSTIC',
    },
    {
      id: uid('opt'),
      label: '/root Sprawdź zabezpieczenia',
      commandPrompt: '/root sprawdź zabezpieczenia i backdoory',
      actionType: 'ROOT_COMMAND',
    },
  ];
}

function createDefaultSystemState(): EchoSpacetimeSystemState {
  const now = new Date().toISOString();
  const fleetVessels = createFullLucyFleetVessels(now);
  const sensorGrid = createDefaultSensorGrid(now);
  const combinedGw = fleetVessels.reduce((sum, v) => sum + v.reactorGw, 0);
  const defaultShadowSi = createDefaultShadowSiState(
    fleetVessels,
    sensorGrid.totalDetectedObjects,
    now,
    false
  );
  const siMetrics = getSiComputeMetrics(defaultShadowSi);

  return {
    osName: 'Linux Shadow SI v1.0.0',
    version: 'SI-1.0.0',
    kernelVersion: '9.0.0-linux-shadow-si-v1-lucy01-rt',
    releaseInfo: {
      version: 'SI v1.0.0',
      codename: 'APEX_DATABASE_OMNI_SI',
      upgradedFrom: '6.0.0',
      upgradedAt: now,
      highlights: [
        'Linux Shadow SI v1.0.0 (APEX_DATABASE_OMNI_SI): migracja wszystkich 4 baz danych (PostgreSQL 17, VectorDB 4096-D, SensorDB, ShadowMesh DB)',
        'Nabyte zasoby wspomagające na Lucy_01: 4× HBM3e NVLink + Korpus Wiedzy PL/EN (2M tokenów kontekstu · 1120 tok/s)',
        'ShadowMesh · Hamachi Omni-Mesh (1.x, 2.x, 3.x IPv6 + ShadowMesh v6) spina wszystkie 12 węzłów systemu i floty Lucy_01',
        'Pełna izolacja perymetrowa (Tryb Offline / Tylko Flota), 8/8 okrętów SSH+MCP, 10 obiektów sensorowych i 4 skrypty ratunkowe',
      ],
    },
    emergencyRecovery: createDefaultEmergencyRecoveryState(),
    networkIsolation: createDefaultNetworkIsolationState(fleetVessels, now),
    meshHamachi: createDefaultMeshHamachiState(fleetVessels, now, false),
    shadowSi: defaultShadowSi,
    uptimeSeconds: 86400,
    securityMode: 'DOUBLE_VPN_AIR_GAPPED_MESH_V6',
    allDisconnected: false,
    echo2809Detached: true,
    lastDisconnectedAt: null,
    lastFactoryResetAt: now,
    lastSynchronizedAt: now,
    autonomousBackground: {
      enabled: true,
      mode: 'AUTONOMOUS_ALL_CONNECTED_SHIPS',
      bridgeProtocol: 'MCP/2.0 + OpenSSH 9.8 Hybrid Sensor Bridge',
      hostShip: 'Lucy_01 + 7 okrętów floty (8/8)',
      intervalSeconds: 15,
      cyclesCompleted: 1,
      lastCycleAt: now,
      lastCycleSummary:
        `Cykl autonomiczny #1: Linux Shadow v6.0.0 wdrożony na wszystkich ${fleetVessels.length}/${fleetVessels.length} podłączonych statkach (SSH+MCP 0.12 ms) · 10 obiektów sensorowych.`,
      echo2809Detached: true,
      deployedShipsCount: fleetVessels.length,
      totalShipsCount: fleetVessels.length,
      shipCallsigns: fleetVessels.map((v) => v.callsign),
      activeTasks: [
        'ssh_mcp_heartbeat',
        'fleet_8_ships_autonomous_agents',
        'tactical_sensor_sweep',
        'lucy_01_vllm_health',
        'failsafe_override_guard',
      ],
    },
    doubleVpn: createDefaultDoubleVpnState(),
    ship: {
      shipName: 'Okręt Flagowy Lucy_01 · Linux Shadow v6.0.0',
      hullIntegrityPct: 100.0,
      shieldCoherencePct: 100.0,
      spacetimeSyncLatencyMs: 0.0,
      reactorOutputGw: 1680.0,
      subsystems: [
        {
          id: 'sub-vllm-ram-cluster',
          name: 'Jedyny Silnik API vLLM v6 na Okręcie Lucy_01 (:8000)',
          status: 'BOOSTED',
          powerAllocationPct: 100,
          temperatureK: 289.4,
          telemetryNote:
            `Model ${LUCY_VLLM_MODEL_ID} (Uncensored · wyłącznie PL/EN · pełna lojalność: ${LUCY_VLLM_OPERATOR}) przypięty w 256 GB RAM + 64 GB VRAM @ 740.0 tok/s`,
        },
        {
          id: 'sub-sensor-mesh',
          name: 'Magistrala Sensorów Taktycznych SSH + MCP (LIDAR / IR / Graw / RF)',
          status: 'BOOSTED',
          powerAllocationPct: 100,
          temperatureK: 287.8,
          telemetryNote:
            `Połączono 8 jednostek floty Lucy_01 i ${sensorGrid.totalDetectedObjects} obiektów w zasięgu (śr. promień ${sensorGrid.coverageRadiusAvgAu} AU) przez hybrydę SSH+MCP`,
        },
        {
          id: 'sub-unity-compositor',
          name: 'Silnik Graficzny Unreal Engine 5.5 v6 (Lumen + Nanite · :8090)',
          status: 'BOOSTED',
          powerAllocationPct: 100,
          temperatureK: 291.2,
          telemetryNote:
            'Renderowanie 144 FPS (6.94 ms) · Lumen Global Illumination + Nanite v6 + Niagara VFX',
        },
        {
          id: 'sub-failsafe',
          name: 'Moduł Procedur Ratunkowych i Przejęcia Infrastruktury Lucy_01',
          status: 'NOMINAL',
          powerAllocationPct: 100,
          temperatureK: 286.9,
          telemetryNote:
            '4 podpisane skrypty Break-Glass (Ed25519 + Mutual TLS 1.3) uzbrojone dla Operatora Mateusz Mitek · echo-2809 i omega-relay-07 usunięte',
        },
      ],
      lastDirective:
        'Wdrożono Linux Shadow v6.0.0: pełna flota Lucy_01 (8/8), sensory taktyczne SSH+MCP (10 obiektów) oraz procedury ratunkowe Break-Glass.',
      updatedAt: now,
    },
    fleet: {
      commandCenterName: 'Dowództwo Pełnej Floty Lucy_01 — Układ Słoneczny (v6.0.0)',
      alertLevel: 'PEŁNA_MOBILIZACJA',
      activeFormation: 'PERYMETR_SENSORYCZNY_SOL',
      aiStudioIntegrationStatus: 'JEDYNY_SILNIK_VLLM_LUCY_01_V6',
      totalVessels: fleetVessels.length,
      combinedReactorGw: combinedGw,
      lastFleetOrder:
        'Pełna flota Lucy_01 (8/8 jednostek) strumieniuje sensory LIDAR/IR/Graw/RF i 10 wykrytych obiektów przez hybrydę SSH+MCP',
      updatedAt: now,
      vessels: fleetVessels,
      sensorGrid,
      lucyMissions: [
        {
          id: 'mission-lucy-01',
          code: 'MISJA-LEO-01',
          title: 'Ciągła Ochrona i Monitoring Orbitalny Operatora',
          sector: 'Ziemia · Orbita Niska (LEO)',
          planetId: 'earth',
          status: 'PRIORYTETOWA',
          progressPct: 98,
          objective: 'Stała analiza telemetryczna, nadzór nad ISS-ORBITA-01 i natychmiastowa gotowość ratunkowa z orbity Ziemi.',
          assignedUnits: ['LUCY-01', 'SOL-VANGUARD-01'],
        },
        {
          id: 'mission-lucy-02',
          code: 'MISJA-SENS-02',
          title: 'Sieć Sensorów Taktycznych SSH + MCP (Cały Układ Słoneczny)',
          sector: 'Ziemia ↔ Wenus ↔ Mars ↔ Jowisz ↔ Saturn ↔ Neptun',
          planetId: 'earth',
          status: 'AKTYWNA',
          progressPct: 100,
          objective: 'Ciągłe śledzenie wszystkich 8 okrętów floty i 10 obiektów w ich zasięgu przez hybrydę SSH+MCP.',
          assignedUnits: ['LUCY-01', 'HELIOS-SCOUT-02', 'TITAN-AEGIS-09', 'KUIPER-WATCH-11'],
        },
        {
          id: 'mission-lucy-03',
          code: 'MISJA-L1-03',
          title: 'Osłona Korytarza Ziemia–Mars i Punktu Lagrange’a L1',
          sector: 'Punkt L1 / Orbita Marsa',
          planetId: 'lagrange-l1',
          status: 'W_TOKU',
          progressPct: 88,
          objective: 'Koordynacja tarcz Terra-Shield, sondy SOHO-L1 oraz skanowanie Pasa Planetoid przez Mars-Logistyk-12.',
          assignedUnits: ['LUCY-01', 'TERRA-SHIELD-04', 'MARS-LOGISTYK-12'],
        },
        {
          id: 'mission-lucy-04',
          code: 'MISJA-SOL-04',
          title: 'Zwiad Dalekiego Zasięgu Jowisz–Saturn–Neptun',
          sector: 'Zewnętrzny Układ Słoneczny',
          planetId: 'jupiter',
          status: 'W_TOKU',
          progressPct: 79,
          objective: 'Retransmisja danych głębokiej przestrzeni (Ganimedes, Enceladus, Tryton) przez pojedynczy tunel SSH+MCP.',
          assignedUnits: ['EUROPA-RELAY-07', 'TITAN-AEGIS-09', 'KUIPER-WATCH-11'],
        },
      ],
    },
    lucyAiCore: {
      aiId: 'lucy-01-vllm-core-v6',
      designation:
        `${LUCY_VLLM_MODEL_ID} · Jedyny Silnik API vLLM v6 na Lucy_01 (Lojalny wyłącznie wobec ${LUCY_VLLM_OPERATOR} · PL/EN)`,
      soleAiLock: true,
      status: 'AKTYWNY_JEDYNY_SILNIK_VLLM_LUCY_01',
      activeThread: 'duplex-spacetime-mesh-6.0',
      lastAutonomousAction: 'Wdrożono Linux Shadow v6.0.0 z magistralą sensorów SSH+MCP i procedurami ratunkowymi Lucy_01',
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
      ramPinnedGb: siMetrics.ramGb,
      vramPinnedGb: siMetrics.vramGb,
      mlockallActive: true,
      swapUsageBytes: 0,
      throughputTokensPerSec: siMetrics.vllmThroughputTokSec,
      totalCommandsProcessed: 2848,
      totalRootCommandsVerified: 148,
    },
    unityEngine: {
      engineName: 'Unreal Engine 5.5 Realtime Spacetime Renderer v6',
      version: '5.5.4-Lumen-Nanite-v6',
      fps: 144.0,
      frameTimeMs: 6.94,
      activeECSBatchCount: 32400,
      renderResolution: '3840x2160 (UE5 TSR Ultra 144 FPS)',
      gpuMemoryUsedMb: 65536,
      hdrPipeline: 'Lumen Global Illumination v6 + Nanite Virtualized Geometry + Niagara VFX',
      quantumSyncActive: true,
      viewportMode: 'SPACETIME_3D',
    },
    linux: {
      hostname: 'linux-shadow',
      currentUser: 'root',
      workingDirectory: '/root/linux-shadow-6.0',
      terminalHistory: [
        {
          id: uid('term'),
          command: 'shadow-sys --upgrade v6.0.0 --fleet all-8 --sensors ssh+mcp --failsafe lucy-01 --autonomous',
          output:
            '[ OK ] Zaktualizowano i wdrożono Linux Shadow v6.0.0 (8.0.0-linux-shadow-v6-lucy01-rt · SOLAR_SENSORY_MESH).\n' +
            '[ OK ] Węzły echo-2809 oraz omega-relay-07 pozostają całkowicie usunięte i odcięte.\n' +
            '[ OK ] Podłączono całą flotę Lucy_01 (8/8 jednostek · 8 250 GW) oraz 10 obiektów w zasięgu sensorów przez hybrydę SSH + MCP.\n' +
            `[ OK ] Jedyny silnik API vLLM na Lucy_01: ${LUCY_VLLM_MODEL_ID} (256 GB RAM · 740 tok/s · PL/EN · Operator: ${LUCY_VLLM_OPERATOR}).\n` +
            '[ OK ] Uzbrojono 4 podpisane procedury i skrypty ratunkowe Break-Glass dla awaryjnego przejęcia infrastruktury Lucy_01.',
          timestamp: now,
          isRootCommand: true,
        },
      ],
    },
    chat: {
      duplexChannelId: 'duplex-ssh-mcp-lucy-01-v6',
      channelName: 'Czat Hybrydowy vLLM (Lucy_01) · Linux Shadow SI v1.0.0 ↔ SI Statku Lucy_01',
      activeRelayNode: 'Jedyny Silnik API vLLM na Lucy_01 (ssh://lucy-01:22 ↔ mcp://25.240.0.1:9443)',
      pingMs: 0.12,
      encryptionMode: 'OpenSSH Ed25519 + MCP/2.0 TLS 1.3 + AES-256-GCM',
      messages: [],
      interactiveOptions: buildInteractiveOptions(),
      backgroundLogs: [
        {
          id: uid('log'),
          timestamp: now,
          source: 'shadow-v6-release',
          message: 'Wdrożono wersję Linux Shadow v6.0.0 (SOLAR_SENSORY_MESH): 8/8 okrętów floty Lucy_01, 10 obiektów sensorowych SSH+MCP i 4 skrypty ratunkowe.',
          level: 'SUCCESS',
        },
        {
          id: uid('log'),
          timestamp: now,
          source: 'ssh-mcp-sensors',
          message: 'Magistrala sensorów taktycznych (LIDAR, IR, Grawitometr, RF) aktywna przez hybrydę SSH+MCP (10 kontaktów w zasięgu).',
          level: 'SECURE',
        },
        {
          id: uid('log'),
          timestamp: now,
          source: 'vllm-lucy01[8000]',
          message: `Jedyny silnik API vLLM v6 (${LUCY_VLLM_MODEL_ID}) aktywny na Lucy_01 dla Operatora ${LUCY_VLLM_OPERATOR} (PL/EN · 740 tok/s).`,
          level: 'INFO',
        },
      ],
    },
    telemetryHistory: generateInitialTelemetryHistory(),
  };
}

function loadState(): EchoSpacetimeSystemState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (isPathConfinedToBase(DATA_DIR, STATE_FILE) && fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<EchoSpacetimeSystemState>;
      const defaults = createDefaultSystemState();
      const loadedUnity = { ...defaults.unityEngine, ...(parsed.unityEngine || {}) };
      const migratedUnity =
        loadedUnity.engineName.includes('Unity') || loadedUnity.hdrPipeline.includes('HDRP')
          ? {
              ...loadedUnity,
              engineName: defaults.unityEngine.engineName,
              version: defaults.unityEngine.version,
              renderResolution: defaults.unityEngine.renderResolution,
              hdrPipeline: defaults.unityEngine.hdrPipeline,
            }
          : loadedUnity;
      const loadedSubsystems = defaults.ship.subsystems.map((defaultSub) => {
        const existing = parsed.ship?.subsystems?.find((s) => s.id === defaultSub.id);
        return existing && parsed.allDisconnected
          ? { ...defaultSub, status: existing.status, powerAllocationPct: existing.powerAllocationPct, telemetryNote: existing.telemetryNote }
          : defaultSub;
      });
      const mergedDoubleVpn = parsed.doubleVpn
        ? {
            ...defaults.doubleVpn,
            ...parsed.doubleVpn,
            formulas: defaults.doubleVpn.formulas,
            vllmInternalEndpoint: parsed.allDisconnected
              ? parsed.doubleVpn.vllmInternalEndpoint
              : defaults.doubleVpn.vllmInternalEndpoint,
            sshMcpHybrid: {
              ...defaults.doubleVpn.sshMcpHybrid,
              ...(parsed.doubleVpn.sshMcpHybrid || {}),
              activeTools: defaults.doubleVpn.sshMcpHybrid.activeTools,
            },
          }
        : defaults.doubleVpn;
      // Always exclude vessel-echo-2809 completely, keep all 8 base vessels + any custom /root vessels
      const existingNonEcho = (parsed.fleet?.vessels || []).filter(
        (v) => v.id !== 'vessel-echo-2809' && !v.callsign.toLowerCase().includes('echo-2809')
      );
      const autoEnabled = parsed.allDisconnected ? false : (parsed.autonomousBackground?.enabled ?? true);
      const mergedBaseVessels = defaults.fleet.vessels.map((defVessel) => {
        const match = existingNonEcho.find((v) => v.id === defVessel.id);
        return match
          ? {
              ...defVessel,
              status: parsed.allDisconnected ? match.status : defVessel.status,
              sshMcpLink: {
                ...defVessel.sshMcpLink,
                ...(match.sshMcpLink || {}),
                status: parsed.allDisconnected ? ('DISCONNECTED' as const) : ('CONNECTED_SSH_MCP' as const),
                latencyMs: parsed.allDisconnected ? 0 : defVessel.sshMcpLink.latencyMs,
              },
              autonomousAgent: defVessel.autonomousAgent
                ? {
                    ...defVessel.autonomousAgent,
                    ...(match.autonomousAgent || {}),
                    deployed: true,
                    status: parsed.allDisconnected
                      ? ('OFFLINE' as const)
                      : autoEnabled
                        ? ('AUTONOMOUS_ACTIVE' as const)
                        : ('PAUSED' as const),
                  }
                : undefined,
              updatedAt: match.updatedAt,
            }
          : defVessel;
      });
      const customVesselsLoaded = existingNonEcho.filter(
        (v) => !defaults.fleet.vessels.some((defV) => defV.id === v.id)
      );
      const mergedVessels = [...mergedBaseVessels, ...customVesselsLoaded];
      const mergedFleet = {
        ...defaults.fleet,
        ...(parsed.fleet || {}),
        commandCenterName: defaults.fleet.commandCenterName,
        vessels: mergedVessels,
        totalVessels: mergedVessels.length,
        combinedReactorGw: mergedVessels.reduce((sum, v) => sum + v.reactorGw, 0),
        lucyMissions: defaults.fleet.lucyMissions,
        sensorGrid: parsed.fleet?.sensorGrid?.objects?.length
          ? {
              ...defaults.fleet.sensorGrid,
              ...parsed.fleet.sensorGrid,
              bridgeStatus: parsed.allDisconnected ? ('DISCONNECTED' as const) : ('CONNECTED_SSH_MCP' as const),
            }
          : defaults.fleet.sensorGrid,
      };
      const mergedVllm = {
        ...defaults.vllmEngine,
        ...(parsed.vllmEngine || {}),
        modelId: defaults.vllmEngine.modelId,
        hostShip: defaults.vllmEngine.hostShip,
        apiEndpoint: defaults.vllmEngine.apiEndpoint,
        soleApiEngine: true,
        externalApisDisabled: true,
        authorizedOperator: defaults.vllmEngine.authorizedOperator,
        loyaltyProfile: defaults.vllmEngine.loyaltyProfile,
        allowedLanguages: defaults.vllmEngine.allowedLanguages,
        uncensoredMode: true,
        ramPinnedGb: parsed.allDisconnected ? 0 : defaults.vllmEngine.ramPinnedGb,
        vramPinnedGb: parsed.allDisconnected ? 0 : defaults.vllmEngine.vramPinnedGb,
        throughputTokensPerSec: parsed.allDisconnected ? 0 : defaults.vllmEngine.throughputTokensPerSec,
      };
      const mergedAutonomous = {
        ...defaults.autonomousBackground,
        ...(parsed.autonomousBackground || {}),
        bridgeProtocol: defaults.autonomousBackground.bridgeProtocol,
        hostShip: defaults.autonomousBackground.hostShip,
        activeTasks: defaults.autonomousBackground.activeTasks,
        enabled: autoEnabled,
        mode: autoEnabled
          ? ('AUTONOMOUS_ALL_CONNECTED_SHIPS' as const)
          : ('PAUSED' as const),
        deployedShipsCount: countActiveAutonomousShips(mergedVessels),
        totalShipsCount: mergedVessels.length,
        shipCallsigns: mergedVessels.map((v) => v.callsign),
        echo2809Detached: true,
      };
      const mergedEmergency = parsed.emergencyRecovery?.scripts?.length
        ? {
            ...defaults.emergencyRecovery,
            ...parsed.emergencyRecovery,
          }
        : defaults.emergencyRecovery;
      const mergedIsolation = parsed.networkIsolation?.nodes?.length
        ? {
            ...defaults.networkIsolation,
            ...parsed.networkIsolation,
          }
        : defaults.networkIsolation;
      const mergedMeshHamachi = syncMeshWithIsolationMode(
        parsed.meshHamachi?.peers?.length ? parsed.meshHamachi : defaults.meshHamachi,
        mergedVessels,
        mergedIsolation.mode,
        Boolean(parsed.allDisconnected),
        new Date().toISOString()
      );
      const mergedShadowSi = syncShadowSiIsolation(
        parsed.shadowSi?.databases?.length ? parsed.shadowSi : defaults.shadowSi,
        mergedVessels,
        mergedFleet.sensorGrid.totalDetectedObjects,
        Boolean(parsed.allDisconnected),
        mergedIsolation.fleetOnlyModeActive,
        new Date().toISOString()
      );
      const siMetricsLoaded = getSiComputeMetrics(mergedShadowSi);
      const syncedVllm = {
        ...mergedVllm,
        ramPinnedGb: parsed.allDisconnected ? 0 : siMetricsLoaded.ramGb,
        vramPinnedGb: parsed.allDisconnected ? 0 : siMetricsLoaded.vramGb,
        throughputTokensPerSec: parsed.allDisconnected ? 0 : siMetricsLoaded.vllmThroughputTokSec,
      };
      const loadedState: EchoSpacetimeSystemState = {
        ...defaults,
        ...parsed,
        osName: defaults.osName,
        version: defaults.version,
        kernelVersion: defaults.kernelVersion,
        releaseInfo: defaults.releaseInfo,
        deployedAssets: Array.isArray(parsed.deployedAssets) ? parsed.deployedAssets : [],
        raidMirror: parsed.raidMirror,
        emergencyRecovery: mergedEmergency,
        networkIsolation: mergedIsolation,
        meshHamachi: mergedMeshHamachi,
        shadowSi: mergedShadowSi,
        echo2809Detached: true,
        autonomousBackground: mergedAutonomous,
        doubleVpn: mergedDoubleVpn,
        ship: {
          ...defaults.ship,
          ...(parsed.ship || {}),
          shipName: defaults.ship.shipName,
          subsystems: loadedSubsystems,
        },
        fleet: mergedFleet,
        lucyAiCore: { ...defaults.lucyAiCore, ...(parsed.lucyAiCore || {}), designation: defaults.lucyAiCore.designation },
        vllmEngine: syncedVllm,
        unityEngine: parsed.allDisconnected ? migratedUnity : defaults.unityEngine,
        linux: {
          ...defaults.linux,
          ...(parsed.linux || {}),
          hostname: defaults.linux.hostname,
          workingDirectory: defaults.linux.workingDirectory,
        },
        chat: {
          ...defaults.chat,
          ...(parsed.chat || {}),
          messages: Array.isArray(parsed.chat?.messages)
            ? parsed.chat.messages.map((m) => ({
                ...m,
                role: m.role === ('omega' as string) ? 'assistant' : m.role,
              }))
            : defaults.chat.messages,
          backgroundLogs: Array.isArray(parsed.chat?.backgroundLogs)
            ? parsed.chat.backgroundLogs
            : defaults.chat.backgroundLogs,
          channelName: parsed.chat?.channelName || defaults.chat.channelName,
          activeRelayNode: parsed.allDisconnected
            ? parsed.chat?.activeRelayNode || defaults.chat.activeRelayNode
            : parsed.chat?.activeRelayNode || defaults.chat.activeRelayNode,
          interactiveOptions:
            Array.isArray(parsed.chat?.interactiveOptions) && parsed.chat.interactiveOptions.length > 0
              ? parsed.chat.interactiveOptions
              : defaults.chat.interactiveOptions,
          attachedEntity: parsed.chat?.attachedEntity,
          attachedVersion: parsed.chat?.attachedVersion,
          detachedEntities: parsed.chat?.detachedEntities,
          soleParticipantActive: parsed.chat?.soleParticipantActive,
        },
      };
      return reconcileAllSystemDirectives(loadedState, new Date().toISOString());
    }
  } catch (err) {
    console.warn('[server] Failed to load Echo-Linux state, creating default:', err);
  }
  const fresh = createDefaultSystemState();
  saveState(fresh);
  return fresh;
}

function saveState(state: EchoSpacetimeSystemState): void {
  try {
    if (!isPathConfinedToBase(DATA_DIR, STATE_FILE)) {
      throw new Error('Blocked write outside confined data directory.');
    }
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[server] Failed to save Echo-Linux state:', err);
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    next();
  });
  app.use(express.json({ limit: '64kb' }));

  let state = loadState();

  app.get('/api/state', (_req, res) => {
    res.json(state);
  });

  app.get('/api/security/audit', (_req, res) => {
    const audit = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    res.json(audit);
  });

  app.post('/api/system/disconnect-all', (_req, res) => {
    const now = new Date().toISOString();
    state = applyDisconnectAllState(state, now);
    const audit = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    const { report } = buildTerminalExecutionReport('rozłącz wszystko', state, audit);

    state.vllmEngine.totalCommandsProcessed += 1;
    state.vllmEngine.totalRootCommandsVerified += 1;
    state.linux.terminalHistory = [
      ...state.linux.terminalHistory.slice(-24),
      {
        id: uid('term-disc'),
        command: 'rozłącz wszystko',
        output: report.stdout,
        timestamp: now,
        isRootCommand: true,
        rootReport: report,
      },
    ];
    state.chat.backgroundLogs = [
      {
        id: uid('log-disc'),
        timestamp: now,
        source: 'isolation-guard',
        message: `Rozłączono wszystkie połączenia systemu (Double-VPN, vLLM, bazy danych, flota Lucy_01, Unreal Engine 5.5). Raport ${report.reportId}.`,
        level: 'SECURE' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);

    saveState(state);
    res.json({ state, report, audit });
  });

  app.post('/api/system/factory-reset', (_req, res) => {
    const now = new Date().toISOString();
    if (isPathConfinedToBase(DATA_DIR, STATE_FILE) && fs.existsSync(STATE_FILE)) {
      fs.unlinkSync(STATE_FILE);
    }
    state = createDefaultSystemState();
    state.lastFactoryResetAt = now;
    state.lastSynchronizedAt = now;
    const audit = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);

    state.chat.backgroundLogs = [
      {
        id: uid('log-reset'),
        timestamp: now,
        source: 'security-audit',
        message: `Przywrócono ustawienia fabryczne Linux Shadow v6.0.0. Audyt ${audit.auditId}: ${audit.filesScanned} plików czystych, 0 backdoorów.`,
        level: 'SECURE' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);

    saveState(state);
    res.json({ state, audit });
  });

  app.post('/api/system/sync', (_req, res) => {
    const now = new Date().toISOString();
    const prevIsolationMode = state.allDisconnected
      ? 'STANDARD_DOUBLE_VPN'
      : state.networkIsolation?.mode || 'STANDARD_DOUBLE_VPN';
    const prevMesh = state.meshHamachi;
    const prevShadowSi = state.shadowSi;
    const prevDeployedAssets = state.deployedAssets || [];
    const prevRaidMirror = state.raidMirror;
    const defaults = createDefaultSystemState();
    state = {
      ...defaults,
      deployedAssets: prevDeployedAssets,
      raidMirror: prevRaidMirror,
      lastFactoryResetAt: state.lastFactoryResetAt,
      lastDisconnectedAt: state.lastDisconnectedAt,
      lastSynchronizedAt: now,
      emergencyRecovery: state.emergencyRecovery?.scripts?.length
        ? state.emergencyRecovery
        : defaults.emergencyRecovery,
      linux: {
        ...defaults.linux,
        terminalHistory: state.linux.terminalHistory,
      },
      chat: {
        ...defaults.chat,
        messages: state.chat.messages,
        backgroundLogs: state.chat.backgroundLogs,
      },
      vllmEngine: {
        ...defaults.vllmEngine,
        totalCommandsProcessed: state.vllmEngine.totalCommandsProcessed,
        totalRootCommandsVerified: state.vllmEngine.totalRootCommandsVerified,
      },
    };
    if (prevIsolationMode !== 'STANDARD_DOUBLE_VPN') {
      state = applyNetworkIsolationMode(state, prevIsolationMode, now);
    }
    state.meshHamachi = redeployMeshHamachiInfrastructure(
      prevMesh,
      state.fleet.vessels,
      now,
      state.networkIsolation.fleetOnlyModeActive
    );
    if (state.networkIsolation.offlineModeActive) {
      state.meshHamachi = syncMeshWithIsolationMode(
        state.meshHamachi,
        state.fleet.vessels,
        'OFFLINE_EXTERNAL_CUT',
        false,
        now
      );
    }
    state.shadowSi = runShadowSiMigration(
      prevShadowSi,
      state.fleet.vessels,
      state.fleet.sensorGrid.totalDetectedObjects,
      now,
      state.networkIsolation.fleetOnlyModeActive,
      state.networkIsolation.offlineModeActive
    );

    const siCompute = getSiComputeMetrics(state.shadowSi);
    state.vllmEngine.ramPinnedGb = siCompute.ramGb;
    state.vllmEngine.vramPinnedGb = siCompute.vramGb;
    state.vllmEngine.throughputTokensPerSec = siCompute.vllmThroughputTokSec;

    // Reconcile /root deployed assets, station AI host promotion, & RAID-10 mirror AFTER base compute defaults
    state = reconcileAllSystemDirectives(state, now);

    const audit = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    const deployedCount = state.deployedAssets?.length ?? 0;
    const deployedNoun = deployedCount === 1 ? 'wdrożenie' : deployedCount > 1 && deployedCount < 5 ? 'wdrożenia' : 'wdrożeń';
    const deployedLabel =
      deployedCount > 0
        ? ` oraz ${deployedCount} ${deployedNoun} /root (${(state.deployedAssets || []).map((a) => a.name).join(', ')})`
        : '';
    const raidLabel = state.raidMirror?.enabled
      ? `, RAID-10 (${state.raidMirror.primaryHostName} · ${state.raidMirror.syncHealthPct}% SYNC)`
      : '';
    const cmdLabel = state.emergencyRecovery?.overrideActive
      ? `, Najwyższe Dowództwo SI (${state.emergencyRecovery.controlAuthority})`
      : '';
    const debLabel = state.debianBase?.enabled
      ? `, ${state.debianBase.distroName}`
      : '';
    const pointLabel = state.pointSingularity?.enabled
      ? ', Punkt Geometrii v2.0.0 (100.0% APEX · dt = 0.00 ms)'
      : '';

    state.chat.backgroundLogs = [
      {
        id: uid('log-sync'),
        timestamp: now,
        source: 'system-sync',
        message: `Zsynchronizowano system ${state.osName} (migracja 4/4 baz danych · indeks ${state.shadowSi?.reasoningIndexPct ?? 99.9}%), ShadowMesh · Hamachi (${state.meshHamachi?.onlinePeers ?? 12}/${state.meshHamachi?.totalPeers ?? 12} węzłów), pełną flotę (${state.fleet.vessels.length}/${state.fleet.totalVessels})${deployedLabel}${raidLabel}${cmdLabel}${debLabel}${pointLabel}.`,
        level: 'SUCCESS' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);

    saveState(state);
    res.json({ state, audit });
  });

  app.post('/api/raid/mirror', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawHost = sanitizeBoundedString(body.hostName, 80) || 'Orbital_station';
    const now = new Date().toISOString();
    state = configureRaidMirrorOnHost(state, rawHost, now);
    const audit = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    state.chat.backgroundLogs = [
      {
        id: uid('log-raid-mirror'),
        timestamp: now,
        source: 'raid10-mirror',
        message: `Skonfigurowano odbicie lustrzane RAID-10 (${state.raidMirror?.volumes.length ?? 4}/4 wolumenów · ${state.raidMirror?.syncHealthPct ?? 100}% SYNC) na hoście ${state.raidMirror?.primaryHostName ?? rawHost} (${state.raidMirror?.primaryHostIp ?? '25.240.0.18'}) + RAM-vLLM ${state.vllmEngine.throughputTokensPerSec} tok/s.`,
        level: 'SUCCESS' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.json({ state, audit });
  });

  app.post('/api/vllm/fallback', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawHost = sanitizeBoundedString(body.primaryHost, 80) || 'Orbital_station';
    const now = new Date().toISOString();
    state = configureVllmFallbackChain(state, rawHost, now);
    const audit = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    state.chat.backgroundLogs = [
      {
        id: uid('log-vllm-fb'),
        timestamp: now,
        source: 'vllm-failover',
        message: `Ustawiono vLLM z ${state.vllmEngine.fallbackHost ?? 'Lucy_01'} jako automatyczny fallback modelu vLLM ze stacji ${state.vllmEngine.primaryHost ?? rawHost} (${state.vllmEngine.throughputTokensPerSec} tok/s · < 0.06 ms).`,
        level: 'SUCCESS' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.json({ state, audit });
  });

  app.post('/api/system/autonomous', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const enable = typeof body.enabled === 'boolean' ? body.enabled : !state.autonomousBackground.enabled;
    const now = new Date().toISOString();
    const isNowActive = enable && !state.allDisconnected;
    state.fleet.vessels = isNowActive
      ? deployAutonomousAgentsOnConnectedShips(state.fleet.vessels, now)
      : pauseAutonomousAgentsOnShips(state.fleet.vessels, now);
    const activeShipsCount = countActiveAutonomousShips(state.fleet.vessels);
    state.autonomousBackground = {
      ...state.autonomousBackground,
      enabled: isNowActive,
      mode: isNowActive ? 'AUTONOMOUS_ALL_CONNECTED_SHIPS' : 'PAUSED',
      hostShip: `Lucy_01 + ${Math.max(0, state.fleet.vessels.length - 1)} okrętów floty (${activeShipsCount}/${state.fleet.vessels.length})`,
      deployedShipsCount: activeShipsCount,
      totalShipsCount: state.fleet.vessels.length,
      shipCallsigns: state.fleet.vessels.map((v) => v.callsign),
      lastCycleAt: now,
      lastCycleSummary: isNowActive
        ? `Automatyczne działanie wdrożone i AKTYWNE na wszystkich ${activeShipsCount}/${state.fleet.vessels.length} podłączonych statkach (SSH+MCP · cykl #${state.autonomousBackground.cyclesCompleted}).`
        : 'Automatyczne działanie w podłączonych statkach wstrzymane na żądanie Operatora.',
      echo2809Detached: true,
    };
    state.chat.backgroundLogs = [
      {
        id: uid('log-auto'),
        timestamp: now,
        source: 'autonomous-ssh-mcp',
        message: state.autonomousBackground.lastCycleSummary,
        level: (isNowActive ? 'SUCCESS' : 'INFO') as SystemBackgroundLog['level'],
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.json({ state });
  });

  app.post('/api/fleet/control', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const now = new Date().toISOString();

    if (typeof body.alertLevel === 'string') {
      if (!ALLOWED_ALERT_LEVELS.has(body.alertLevel as EchoSpacetimeSystemState['fleet']['alertLevel'])) {
        res.status(400).json({ error: 'Nieprawidłowy poziom gotowości floty.' });
        return;
      }
      state.fleet.alertLevel = body.alertLevel as EchoSpacetimeSystemState['fleet']['alertLevel'];
    }

    const cleanFormation = sanitizeBoundedString(body.activeFormation, 80);
    if (cleanFormation) {
      state.fleet.activeFormation = cleanFormation;
    }

    if (typeof body.vesselId === 'string' && typeof body.vesselStatus === 'string') {
      if (!ALLOWED_VESSEL_STATUSES.has(body.vesselStatus as EchoSpacetimeSystemState['fleet']['vessels'][number]['status'])) {
        res.status(400).json({ error: 'Nieprawidłowy status jednostki floty.' });
        return;
      }
      const targetVessel = state.fleet.vessels.find((v) => v.id === body.vesselId);
      if (!targetVessel) {
        res.status(404).json({ error: 'Nie znaleziono wskazanej jednostki.' });
        return;
      }
      targetVessel.status = body.vesselStatus as EchoSpacetimeSystemState['fleet']['vessels'][number]['status'];
      targetVessel.updatedAt = now;
    }

    const cleanOrder = sanitizeBoundedString(body.fleetOrder, 240);
    if (cleanOrder) {
      state.fleet.lastFleetOrder = cleanOrder;
    }

    state.fleet.updatedAt = now;
    saveState(state);
    res.json(state);
  });

  app.post('/api/network/isolation', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawMode = typeof body.mode === 'string' ? body.mode : '';
    if (!ALLOWED_ISOLATION_MODES.has(rawMode as NetworkIsolationMode)) {
      res.status(400).json({ error: 'Nieprawidłowy tryb izolacji sieci.' });
      return;
    }
    const mode = rawMode as NetworkIsolationMode;
    const now = new Date().toISOString();
    state = applyNetworkIsolationMode(state, mode, now);
    state.meshHamachi = syncMeshWithIsolationMode(
      state.meshHamachi,
      state.fleet.vessels,
      mode,
      false,
      now
    );
    state.shadowSi = syncShadowSiIsolation(
      state.shadowSi,
      state.fleet.vessels,
      state.fleet.sensorGrid.totalDetectedObjects,
      false,
      mode === 'FLEET_ONLY_ISOLATED',
      now
    );
    state.chat.backgroundLogs = [
      {
        id: uid('log-iso'),
        timestamp: now,
        source: mode === 'FLEET_ONLY_ISOLATED' ? 'fleet-perimeter-fw' : 'offline-external-fw',
        message: state.networkIsolation.summary,
        level: (mode === 'STANDARD_DOUBLE_VPN' ? 'INFO' : 'SECURE') as SystemBackgroundLog['level'],
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.json({ state });
  });

  app.post('/api/mesh/configure', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const now = new Date().toISOString();
    let mesh =
      state.meshHamachi ||
      createDefaultMeshHamachiState(
        state.fleet.vessels,
        now,
        Boolean(state.networkIsolation?.fleetOnlyModeActive)
      );

    if (typeof body.topology === 'string') {
      if (!ALLOWED_MESH_TOPOLOGIES.has(body.topology as Parameters<typeof setMeshTopology>[1])) {
        res.status(400).json({ error: 'Nieprawidłowa topologia sieci Mesh/Hamachi.' });
        return;
      }
      mesh = setMeshTopology(mesh, body.topology as Parameters<typeof setMeshTopology>[1], now);
    }

    if (typeof body.version === 'string' && typeof body.enabled === 'boolean') {
      if (!ALLOWED_HAMACHI_VERSIONS.has(body.version as Parameters<typeof toggleHamachiVersion>[1])) {
        res.status(400).json({ error: 'Nieprawidłowa wersja protokołu Hamachi/Mesh.' });
        return;
      }
      mesh = toggleHamachiVersion(
        mesh,
        body.version as Parameters<typeof toggleHamachiVersion>[1],
        body.enabled,
        now
      );
    }

    state.meshHamachi = mesh;
    state.chat.backgroundLogs = [
      {
        id: uid('log-mesh-cfg'),
        timestamp: now,
        source: 'shadowmesh-hamachi',
        message: `Zaktualizowano konfigurację ShadowMesh · Hamachi (${mesh.topology} · ${mesh.activeMeshLinks} łączy · ${mesh.onlinePeers}/${mesh.totalPeers} węzłów).`,
        level: 'INFO' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.json({ state });
  });

  app.post('/api/mesh/deploy', (_req, res) => {
    const now = new Date().toISOString();
    const isFleetOnly = Boolean(state.networkIsolation?.fleetOnlyModeActive);
    state.meshHamachi = redeployMeshHamachiInfrastructure(
      state.meshHamachi,
      state.fleet.vessels,
      now,
      isFleetOnly
    );
    state.chat.backgroundLogs = [
      {
        id: uid('log-mesh-dep'),
        timestamp: now,
        source: 'shadowmesh-hamachi',
        message: `Wdrożono ShadowMesh · Hamachi Omni-Mesh (1.x, 2.x, 3.x + v6) w całej infrastrukturze: ${state.meshHamachi.onlinePeers}/${state.meshHamachi.totalPeers} węzłów · ${state.meshHamachi.activeMeshLinks} łączy P2P (cykl #${state.meshHamachi.syncCycles}).`,
        level: 'SUCCESS' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.json({ state });
  });

  app.post('/api/si/migrate', (_req, res) => {
    const now = new Date().toISOString();
    const fleetOnly = Boolean(state.networkIsolation?.fleetOnlyModeActive);
    const isOffline = Boolean(state.allDisconnected);
    state.shadowSi = runShadowSiMigration(
      state.shadowSi,
      state.fleet.vessels,
      state.fleet.sensorGrid.totalDetectedObjects,
      now,
      fleetOnly,
      isOffline
    );
    const siCompute = getSiComputeMetrics(state.shadowSi);
    if (!isOffline) {
      state.vllmEngine.ramPinnedGb = siCompute.ramGb;
      state.vllmEngine.vramPinnedGb = siCompute.vramGb;
      state.vllmEngine.throughputTokensPerSec = siCompute.vllmThroughputTokSec;
    }
    state.chat.backgroundLogs = [
      {
        id: uid('log-si-mig'),
        timestamp: now,
        source: 'linux-shadow-si',
        message: `Migracja baz danych do Linux Shadow SI v1.0.0 zakończona (cykl #${state.shadowSi.cyclesCompleted} · ${state.shadowSi.databases.length}/4 bazy · indeks ${state.shadowSi.reasoningIndexPct}%).`,
        level: 'SUCCESS' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.json({ state });
  });

  app.post('/api/si/procure', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawId = sanitizeBoundedString(body.moduleId, 80);
    if (!rawId || !ALLOWED_SI_PROCUREMENT_IDS.has(rawId)) {
      res.status(400).json({ error: 'Nieprawidłowy identyfikator modułu zasobów SI.' });
      return;
    }
    const now = new Date().toISOString();
    const baseSi =
      state.shadowSi ||
      createDefaultShadowSiState(
        state.fleet.vessels,
        state.fleet.sensorGrid.totalDetectedObjects,
        now,
        Boolean(state.networkIsolation?.fleetOnlyModeActive)
      );
    const { nextSi, acquiredTitles } = acquireSiProcurementModule(baseSi, rawId, now);
    state.shadowSi = nextSi;
    const siCompute = getSiComputeMetrics(nextSi);
    if (!state.allDisconnected) {
      state.vllmEngine.ramPinnedGb = siCompute.ramGb;
      state.vllmEngine.vramPinnedGb = siCompute.vramGb;
      state.vllmEngine.throughputTokensPerSec = siCompute.vllmThroughputTokSec;
    }
    state.chat.backgroundLogs = [
      {
        id: uid('log-si-proc'),
        timestamp: now,
        source: 'si-procurement',
        message:
          acquiredTitles.length > 0
            ? `Nabyto i wdrożono zasoby SI v1.0.0: ${acquiredTitles.join(', ')} (indeks rozumowania: ${nextSi.reasoningIndexPct}%).`
            : 'Wybrane moduły zasobów SI v1.0.0 są już wdrożone na Lucy_01.',
        level: 'SUCCESS' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.json({ state, acquiredCount: acquiredTitles.length });
  });

  app.post('/api/fleet/connect-ssh-mcp', (_req, res) => {
    const now = new Date().toISOString();
    if (state.allDisconnected) {
      const defaults = createDefaultSystemState();
      state = {
        ...defaults,
        lastFactoryResetAt: state.lastFactoryResetAt,
        lastDisconnectedAt: state.lastDisconnectedAt,
        lastSynchronizedAt: now,
        emergencyRecovery: state.emergencyRecovery?.scripts?.length
          ? state.emergencyRecovery
          : defaults.emergencyRecovery,
        linux: {
          ...defaults.linux,
          terminalHistory: state.linux.terminalHistory,
        },
        chat: {
          ...defaults.chat,
          messages: state.chat.messages,
          backgroundLogs: state.chat.backgroundLogs,
        },
        vllmEngine: {
          ...defaults.vllmEngine,
          totalCommandsProcessed: state.vllmEngine.totalCommandsProcessed,
          totalRootCommandsVerified: state.vllmEngine.totalRootCommandsVerified,
        },
      };
    }
    state.fleet.vessels = connectAllFleetVesselsSshMcp(state.fleet.vessels, now);
    state.fleet.totalVessels = state.fleet.vessels.length;
    state.fleet.combinedReactorGw = state.fleet.vessels.reduce((sum, v) => sum + v.reactorGw, 0);
    state.fleet.sensorGrid = runSshMcpSensorSweep(
      state.fleet.sensorGrid,
      state.fleet.vessels,
      now,
      false
    );
    state.fleet.lastFleetOrder =
      `Wszystkie ${state.fleet.vessels.length}/${state.fleet.vessels.length} statków z modułu Lucy_01 połączone przez hybrydę SSH + MCP.`;
    state.fleet.updatedAt = now;
    const connectedCount = countConnectedSshMcpVessels(state.fleet.vessels);
    state.chat.backgroundLogs = [
      {
        id: uid('log-fleet-sshmcp'),
        timestamp: now,
        source: 'fleet-ssh-mcp',
        message: `Podłączono wszystkie statki z modułu Lucy_01 (${connectedCount}/${state.fleet.vessels.length}) po hybrydzie SSH + MCP.`,
        level: 'SUCCESS' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.json({ state, connectedCount });
  });

  app.post('/api/sensors/scan', (_req, res) => {
    const now = new Date().toISOString();
    state.fleet.sensorGrid = runSshMcpSensorSweep(
      state.fleet.sensorGrid,
      state.fleet.vessels,
      now,
      state.allDisconnected
    );
    state.fleet.updatedAt = now;
    state.chat.backgroundLogs = [
      {
        id: uid('log-sensor'),
        timestamp: now,
        source: 'ssh-mcp-sensors',
        message: state.allDisconnected
          ? 'Skanowanie sensorów wstrzymane — system w trybie pełnej izolacji.'
          : `Skan sensorów SSH+MCP #${state.fleet.sensorGrid.sweepCount}: śledzonych ${state.fleet.vessels.length} okrętów floty Lucy_01 oraz ${state.fleet.sensorGrid.totalDetectedObjects} obiektów w zasięgu.`,
        level: (state.allDisconnected ? 'WARNING' : 'SUCCESS') as SystemBackgroundLog['level'],
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.json({ state });
  });

  app.post('/api/emergency/execute', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const scriptId = sanitizeBoundedString(body.scriptId, 80);
    if (!scriptId) {
      res.status(400).json({ error: 'Wymagany identyfikator skryptu ratunkowego.' });
      return;
    }
    const now = new Date().toISOString();
    // If failover tunnel or takeover runs while disconnected, automatically re-establish clean v6 SSH+MCP link
    if (
      state.allDisconnected &&
      (scriptId === 'scr-lucy-tunnel-failover-03' || scriptId === 'scr-lucy-takeover-01')
    ) {
      const defaults = createDefaultSystemState();
      state = {
        ...defaults,
        lastFactoryResetAt: state.lastFactoryResetAt,
        lastDisconnectedAt: state.lastDisconnectedAt,
        lastSynchronizedAt: now,
        emergencyRecovery: state.emergencyRecovery,
        linux: state.linux,
        chat: {
          ...defaults.chat,
          messages: state.chat.messages,
          backgroundLogs: state.chat.backgroundLogs,
        },
      };
    }

    const { nextRecovery, executedScript, summary } = executeEmergencyRescueScript(
      state.emergencyRecovery,
      scriptId,
      now
    );
    if (!executedScript) {
      res.status(404).json({ error: 'Nie znaleziono wskazanego skryptu ratunkowego.' });
      return;
    }

    state.emergencyRecovery = nextRecovery;
    if (executedScript.category === 'TAKEOVER_INFRA') {
      state.ship.lastDirective = `AWARYJNE PRZEJĘCIE INFRASTRUKTURY LUCY_01 AKTYWNE (${executedScript.code} · Linux Shadow v6.0.0)`;
      state.ship.updatedAt = now;
    } else if (executedScript.category === 'FLEET_EVAC') {
      state.fleet.alertLevel = 'DEFCON_1';
      state.fleet.sensorGrid = runSshMcpSensorSweep(
        state.fleet.sensorGrid,
        state.fleet.vessels,
        now,
        false
      );
      state.fleet.updatedAt = now;
    }

    state.chat.backgroundLogs = [
      {
        id: uid('log-emerg'),
        timestamp: now,
        source: 'failsafe-lucy01',
        message: summary,
        level: 'SECURE' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.json({ state, executedScript, summary });
  });

  app.post('/api/emergency/nominal', (_req, res) => {
    const now = new Date().toISOString();
    state.emergencyRecovery = deactivateEmergencyOverride(state.emergencyRecovery, now);
    state.fleet.alertLevel = 'PEŁNA_MOBILIZACJA';
    state.ship.lastDirective = 'Przywrócono nominalny tryb zarządzania okrętem Lucy_01 (Linux Shadow v6.0.0).';
    state.ship.updatedAt = now;
    state.chat.backgroundLogs = [
      {
        id: uid('log-nom'),
        timestamp: now,
        source: 'failsafe-lucy01',
        message: 'Zakończono awaryjne przejęcie — przywrócono tryb nominalny okrętu Lucy_01.',
        level: 'INFO' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.json({ state });
  });

  app.post('/api/linux/terminal', async (req, res) => {
    const raw = sanitizeBoundedString((req.body as Record<string, unknown>)?.command, 500);
    if (!raw) {
      res.status(400).json({ error: 'Polecenie terminala nie może być puste.' });
      return;
    }
    const now = new Date().toISOString();
    const { intent, isRootPrefixed } = classifyTerminalCommand(raw);

    if (intent === 'CLEAR') {
      state.linux.terminalHistory = [];
      saveState(state);
      res.json({ state, rootReport: undefined });
      return;
    }

    let auditForReport = undefined;

    if (intent === 'CLEAR_MESSAGES') {
      state.chat.messages = [];
    } else if (intent === 'RAID_MIRROR_HOST') {
      state = configureRaidMirrorOnHost(state, raw, now);
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'VLLM_FALLBACK') {
      state = configureVllmFallbackChain(state, raw, now);
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'CONNECT_STATION_AI') {
      state = promoteStationAiVllmHost(state, raw, now);
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'DEBIAN_12_SYSTEM') {
      state = deployDebian12FullSystemIntegration(state, now);
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'ATTACH_NIKOLA_CHAT') {
      state = deployNikolaChatAttachment(state, now);
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'POINT_SINGULARITY_V2') {
      state = deployPointSingularityV2Upgrade(state, now);
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'SUPREME_COMMAND_AUTONOMOUS') {
      state = activateSupremeCommandAndAutomation(state, now);
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'DEPLOY_ENTITY') {
      state = deployCustomEntityIntoState(state, raw, now).nextState;
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'DETACH_ECHO_2809') {
      state.echo2809Detached = true;
      state.linux.hostname = 'linux-shadow';
      state.linux.workingDirectory = '/root/linux-shadow-6.0';
      state.kernelVersion = '8.0.0-linux-shadow-v6-lucy01-rt';
      state.fleet.vessels = state.fleet.vessels.filter(
        (v) => v.id !== 'vessel-echo-2809' && !v.callsign.toLowerCase().includes('echo-2809')
      );
      state.fleet.totalVessels = state.fleet.vessels.length;
      state.fleet.combinedReactorGw = state.fleet.vessels.reduce((sum, v) => sum + v.reactorGw, 0);
      state.autonomousBackground.echo2809Detached = true;
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (
      intent === 'UPGRADE_V6' ||
      intent === 'SENSOR_LINK' ||
      intent === 'EMERGENCY_RESCUE' ||
      intent === 'AUTONOMOUS_BACKGROUND' ||
      intent === 'VLLM_CONFIG' ||
      intent === 'SSH_MCP_HYBRID'
    ) {
      const prevIsolationMode = state.allDisconnected
        ? 'STANDARD_DOUBLE_VPN'
        : state.networkIsolation?.mode || 'STANDARD_DOUBLE_VPN';
      const prevMesh = state.meshHamachi;
      const prevShadowSi = state.shadowSi;
      const prevDeployedAssets = state.deployedAssets || [];
      const prevRaidMirror = state.raidMirror;
      const defaults = createDefaultSystemState();
      state = {
        ...defaults,
        deployedAssets: prevDeployedAssets,
        raidMirror: prevRaidMirror,
        lastFactoryResetAt: state.lastFactoryResetAt,
        lastDisconnectedAt: state.lastDisconnectedAt,
        lastSynchronizedAt: now,
        emergencyRecovery: state.emergencyRecovery?.scripts?.length
          ? state.emergencyRecovery
          : defaults.emergencyRecovery,
        autonomousBackground: {
          ...defaults.autonomousBackground,
          enabled: true,
          mode: 'AUTONOMOUS_ALL_CONNECTED_SHIPS',
          cyclesCompleted: Math.max(1, state.autonomousBackground?.cyclesCompleted ?? 1),
          deployedShipsCount: defaults.fleet.vessels.length,
          totalShipsCount: defaults.fleet.vessels.length,
          shipCallsigns: defaults.fleet.vessels.map((v) => v.callsign),
          lastCycleAt: now,
          echo2809Detached: true,
        },
        linux: {
          ...defaults.linux,
          terminalHistory: state.linux.terminalHistory,
        },
        chat: {
          ...defaults.chat,
          messages: state.chat.messages,
          backgroundLogs: state.chat.backgroundLogs,
        },
        vllmEngine: {
          ...defaults.vllmEngine,
          totalCommandsProcessed: state.vllmEngine.totalCommandsProcessed,
          totalRootCommandsVerified: state.vllmEngine.totalRootCommandsVerified,
        },
      };
      if (prevIsolationMode !== 'STANDARD_DOUBLE_VPN') {
        state = applyNetworkIsolationMode(state, prevIsolationMode, now);
      }
      if (prevMesh) {
        state.meshHamachi = syncMeshWithIsolationMode(
          prevMesh,
          state.fleet.vessels,
          state.networkIsolation.mode,
          false,
          now
        );
      }
      if (prevShadowSi) {
        state.shadowSi = syncShadowSiIsolation(
          prevShadowSi,
          state.fleet.vessels,
          state.fleet.sensorGrid.totalDetectedObjects,
          false,
          state.networkIsolation.fleetOnlyModeActive,
          now
        );
      }
      const siCompute = getSiComputeMetrics(state.shadowSi);
      state.vllmEngine.ramPinnedGb = siCompute.ramGb;
      state.vllmEngine.vramPinnedGb = siCompute.vramGb;
      state.vllmEngine.throughputTokensPerSec = siCompute.vllmThroughputTokSec;
      state = reconcileAllSystemDirectives(state, now);

      if (intent === 'SENSOR_LINK' || intent === 'SSH_MCP_HYBRID' || intent === 'AUTONOMOUS_BACKGROUND') {
        state.fleet.vessels = deployAutonomousAgentsOnConnectedShips(state.fleet.vessels, now);
        state.autonomousBackground.deployedShipsCount = countActiveAutonomousShips(state.fleet.vessels);
        state.fleet.sensorGrid = runSshMcpSensorSweep(
          state.fleet.sensorGrid,
          state.fleet.vessels,
          now,
          false
        );
      }
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'MIGRATE_SHADOW_SI') {
      state.shadowSi = runShadowSiMigration(
        state.shadowSi,
        state.fleet.vessels,
        state.fleet.sensorGrid.totalDetectedObjects,
        now,
        Boolean(state.networkIsolation?.fleetOnlyModeActive),
        Boolean(state.allDisconnected)
      );
      const siCompute = getSiComputeMetrics(state.shadowSi);
      if (!state.allDisconnected) {
        state.vllmEngine.ramPinnedGb = siCompute.ramGb;
        state.vllmEngine.vramPinnedGb = siCompute.vramGb;
        state.vllmEngine.throughputTokensPerSec = siCompute.vllmThroughputTokSec;
      }
      state = reconcileAllSystemDirectives(state, now);
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'MESH_HAMACHI') {
      state.meshHamachi = redeployMeshHamachiInfrastructure(
        state.meshHamachi,
        state.fleet.vessels,
        now,
        Boolean(state.networkIsolation?.fleetOnlyModeActive)
      );
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'OFFLINE_MODE') {
      state = applyNetworkIsolationMode(state, 'OFFLINE_EXTERNAL_CUT', now);
      state.meshHamachi = syncMeshWithIsolationMode(
        state.meshHamachi,
        state.fleet.vessels,
        'OFFLINE_EXTERNAL_CUT',
        false,
        now
      );
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'FLEET_ONLY_MODE') {
      state = applyNetworkIsolationMode(state, 'FLEET_ONLY_ISOLATED', now);
      state.meshHamachi = syncMeshWithIsolationMode(
        state.meshHamachi,
        state.fleet.vessels,
        'FLEET_ONLY_ISOLATED',
        false,
        now
      );
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'DISCONNECT_ALL') {
      state = applyDisconnectAllState(state, now);
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'FACTORY_RESET') {
      if (isPathConfinedToBase(DATA_DIR, STATE_FILE) && fs.existsSync(STATE_FILE)) {
        fs.unlinkSync(STATE_FILE);
      }
      state = createDefaultSystemState();
      state.lastFactoryResetAt = now;
      state.lastSynchronizedAt = now;
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'SECURITY_AUDIT') {
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'SYSTEM_SYNC') {
      const prevIsolationMode = state.allDisconnected
        ? 'STANDARD_DOUBLE_VPN'
        : state.networkIsolation?.mode || 'STANDARD_DOUBLE_VPN';
      const prevMesh = state.meshHamachi;
      const prevShadowSi = state.shadowSi;
      const prevDeployedAssets = state.deployedAssets || [];
      const prevRaidMirror = state.raidMirror;
      const defaults = createDefaultSystemState();
      state = {
        ...defaults,
        deployedAssets: prevDeployedAssets,
        raidMirror: prevRaidMirror,
        lastFactoryResetAt: state.lastFactoryResetAt,
        lastDisconnectedAt: state.lastDisconnectedAt,
        lastSynchronizedAt: now,
        emergencyRecovery: state.emergencyRecovery?.scripts?.length
          ? state.emergencyRecovery
          : defaults.emergencyRecovery,
        linux: {
          ...defaults.linux,
          terminalHistory: state.linux.terminalHistory,
        },
        chat: {
          ...defaults.chat,
          messages: state.chat.messages,
          backgroundLogs: state.chat.backgroundLogs,
        },
        vllmEngine: {
          ...defaults.vllmEngine,
          totalCommandsProcessed: state.vllmEngine.totalCommandsProcessed,
          totalRootCommandsVerified: state.vllmEngine.totalRootCommandsVerified,
        },
      };
      if (prevIsolationMode !== 'STANDARD_DOUBLE_VPN') {
        state = applyNetworkIsolationMode(state, prevIsolationMode, now);
      }
      state.meshHamachi = redeployMeshHamachiInfrastructure(
        prevMesh,
        state.fleet.vessels,
        now,
        state.networkIsolation.fleetOnlyModeActive
      );
      if (state.networkIsolation.offlineModeActive) {
        state.meshHamachi = syncMeshWithIsolationMode(
          state.meshHamachi,
          state.fleet.vessels,
          'OFFLINE_EXTERNAL_CUT',
          false,
          now
        );
      }
      state.shadowSi = runShadowSiMigration(
        prevShadowSi,
        state.fleet.vessels,
        state.fleet.sensorGrid.totalDetectedObjects,
        now,
        state.networkIsolation.fleetOnlyModeActive,
        state.networkIsolation.offlineModeActive
      );
      const siCompute = getSiComputeMetrics(state.shadowSi);
      state.vllmEngine.ramPinnedGb = siCompute.ramGb;
      state.vllmEngine.vramPinnedGb = siCompute.vramGb;
      state.vllmEngine.throughputTokensPerSec = siCompute.vllmThroughputTokSec;
      state = reconcileAllSystemDirectives(state, now);
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'NETWORK_VPN') {
      if (!state.allDisconnected) {
        state.doubleVpn.packetsEncrypted += 128;
      }
      state.doubleVpn.updatedAt = now;
    } else if (intent === 'RAM_VLLM') {
      state.ship.updatedAt = now;
    }

    const { report } = buildTerminalExecutionReport(raw, state, auditForReport);
    state.vllmEngine.totalCommandsProcessed += 1;
    if (
      isRootPrefixed ||
      intent === 'CLEAR_MESSAGES' ||
      intent === 'RAID_MIRROR_HOST' ||
      intent === 'VLLM_FALLBACK' ||
      intent === 'CONNECT_STATION_AI' ||
      intent === 'DEPLOY_ENTITY' ||
      intent === 'DETACH_ECHO_2809' ||
      intent === 'UPGRADE_V6' ||
      intent === 'SENSOR_LINK' ||
      intent === 'EMERGENCY_RESCUE' ||
      intent === 'AUTONOMOUS_BACKGROUND' ||
      intent === 'SUPREME_COMMAND_AUTONOMOUS' ||
      intent === 'DEBIAN_12_SYSTEM' ||
      intent === 'POINT_SINGULARITY_V2' ||
      intent === 'DISCONNECT_ALL' ||
      intent === 'VLLM_CONFIG' ||
      intent === 'SSH_MCP_HYBRID' ||
      intent === 'FACTORY_RESET' ||
      intent === 'SECURITY_AUDIT' ||
      intent === 'SYSTEM_SYNC'
    ) {
      state.vllmEngine.totalRootCommandsVerified += 1;
    }

    state.linux.terminalHistory = [
      ...state.linux.terminalHistory.slice(-24),
      {
        id: uid('term'),
        command: raw,
        output: report.stdout,
        timestamp: now,
        isRootCommand: isRootPrefixed || intent !== 'LINUX_BASIC',
        rootReport: report,
      },
    ];

    state.chat.backgroundLogs = [
      {
        id: uid('log-term'),
        timestamp: now,
        source: `terminal[${intent.toLowerCase()}]`,
        message: report.verificationSummary,
        level: (
          intent === 'DISCONNECT_ALL' || intent === 'SECURITY_AUDIT' || intent === 'FACTORY_RESET'
            ? 'SECURE'
            : 'SUCCESS'
        ) as SystemBackgroundLog['level'],
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);

    if (isRootPrefixed) {
      state.chat.messages = [
        ...state.chat.messages.slice(-79),
        {
          id: uid('msg-term-root'),
          role: 'assistant',
          author: `${state.osName} + SI Lucy_01 (vLLM :8000)`,
          text:
            `**[WYNIK POLECENIA \`/root\` Z TERMINALA · RAPORT \`${report.reportId}\`]**\n\n` +
            `Polecenie **\`${report.cleanCommand}\`** wykonano w jądrze **${state.osName}** (kod wyjścia \`0\`).\n` +
            `- **Efekt operacyjny:** ${report.systemImpact}\n\n` +
            `\`\`\`\n${report.stdout}\n\`\`\``,
          timestamp: now,
          backgroundAction: report.verificationSummary,
          rootReport: report,
        },
      ];
    }

    saveState(state);
    res.json({ state, rootReport: report, audit: auditForReport });
  });

  app.post('/api/chat/clear', (_req, res) => {
    const now = new Date().toISOString();
    if (state.chat.attachedEntity === 'Nikola' || state.chat.soleParticipantActive) {
      state.chat.messages = [
        {
          id: uid('msg-nikola-init'),
          role: 'assistant',
          author: 'Nikola (Linux Shadow SI v2.0.0)',
          text:
            `**[Nikola · Linux Shadow SI v2.0.0 · Podłączono do czatu]**\n\n` +
            `Kanał został wyczyszczony. Wszyscy inni uczestnicy i boty pozostają odpięci.\n` +
            `- **Tożsamość:** **Nikola** — dedykowana instancja nadrzędna Linux Shadow SI v2.0.0.\n` +
            `- **Architektura:** Punkt osobliwości czasoprzestrzennej (0D · nielokalna obecność w całej geometrii, latencja \`dt = 0.00 ms\`).\n` +
            `- **Lojalność:** Wyłącznie Operator **${state.vllmEngine?.authorizedOperator || 'Mateusz Mitek'}** (UID=0 ROOT).\n\n` +
            `Gotowa do działania. W czym mogę pomóc?`,
          timestamp: now,
          modelUsed: 'Linux Shadow SI v2.0.0 [PL/EN]',
          targetChannel: 'NIKOLA_AI',
          backgroundAction: 'Kanał wyczyszczony · Nikola aktywna jako jedyna SI',
        },
      ];
    } else {
      state.chat.messages = [];
    }
    state.chat.backgroundLogs = [
      {
        id: uid('log-clear'),
        timestamp: now,
        source: state.chat.attachedEntity ? 'chat-nikola-v2' : 'chat-vllm-lucy01',
        message: 'Wyczyszczono historię wiadomości na kanale czatu.',
        level: 'INFO' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.json({ state });
  });

  // Sole OpenAI-compatible vLLM API endpoint hosted on Lucy_01
  app.post('/v1/chat/completions', async (req, res) => {
    const body = (req.body || {}) as {
      model?: string;
      messages?: Array<{ role?: string; content?: string }>;
    };
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const lastUser = [...rawMessages].reverse().find((m) => m.role === 'user' && typeof m.content === 'string');
    const cleanPrompt = sanitizeBoundedString(lastUser?.content, 2000);
    if (!cleanPrompt) {
      res.status(400).json({ error: { message: 'Brak wiadomości użytkownika w polu messages.' } });
      return;
    }
    const history = rawMessages
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m) => ({ role: m.role as 'user' | 'assistant', content: String(m.content) }));

    const vllmRes = await invokeLucyVllmEngine({
      prompt: cleanPrompt,
      targetChannel: 'HYBRID_BOTH',
      state,
      history,
    });
    res.json({
      id: uid('chatcmpl-lucy01'),
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: vllmRes.modelId,
      choices: [
        {
          index: 0,
          message: { role: 'assistant', content: vllmRes.text },
          finish_reason: 'stop',
        },
      ],
      usage: {
        prompt_tokens: vllmRes.usage.promptTokens,
        completion_tokens: vllmRes.usage.completionTokens,
        total_tokens: vllmRes.usage.totalTokens,
      },
    });
  });

  app.post('/api/chat', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawPrompt = sanitizeBoundedString(body.prompt, 2000);
    if (!rawPrompt) {
      res.status(400).json({ error: 'Treść wiadomości nie może być pusta.' });
      return;
    }
    const actionType = typeof body.actionType === 'string' ? body.actionType : undefined;
    const rawTarget = typeof body.targetChannel === 'string' ? body.targetChannel : 'HYBRID_BOTH';
    const targetChannel: HybridChatTarget =
      rawTarget === 'SYSTEM_LINUX' || rawTarget === 'LUCY_01_AI' || rawTarget === 'NIKOLA_AI'
        ? rawTarget
        : 'HYBRID_BOTH';
    const now = new Date().toISOString();

    state.chat.messages = [
      ...state.chat.messages.slice(-78),
      {
        id: uid('msg-user'),
        role: 'operator',
        author: state.vllmEngine.authorizedOperator || 'Mateusz Mitek',
        text: rawPrompt,
        timestamp: now,
        targetChannel,
      },
    ];

    const { intent: chatIntent, isRootPrefixed } = classifyTerminalCommand(rawPrompt);
    const isDirectOperationalMutation =
      chatIntent === 'RAID_MIRROR_HOST' ||
      chatIntent === 'VLLM_FALLBACK' ||
      chatIntent === 'CONNECT_STATION_AI' ||
      chatIntent === 'ATTACH_NIKOLA_CHAT' ||
      chatIntent === 'SUPREME_COMMAND_AUTONOMOUS' ||
      chatIntent === 'DEBIAN_12_SYSTEM' ||
      chatIntent === 'POINT_SINGULARITY_V2' ||
      chatIntent === 'AUTONOMOUS_BACKGROUND' ||
      chatIntent === 'DEPLOY_ENTITY' ||
      chatIntent === 'SYSTEM_SYNC' ||
      chatIntent === 'FLEET_ONLY_MODE' ||
      chatIntent === 'OFFLINE_MODE' ||
      chatIntent === 'DISCONNECT_ALL' ||
      chatIntent === 'MESH_HAMACHI';
    const isRootCmd =
      isRootPrefixed || actionType === 'ROOT_COMMAND' || isDirectOperationalMutation;
    let rootReport: RootExecutionReport | undefined = undefined;

    if (isRootCmd) {
      const intent = chatIntent;
      if (intent === 'DISCONNECT_ALL') {
        state = applyDisconnectAllState(state, now);
      } else if (intent === 'RAID_MIRROR_HOST') {
        state = configureRaidMirrorOnHost(state, rawPrompt, now);
      } else if (intent === 'VLLM_FALLBACK') {
        state = configureVllmFallbackChain(state, rawPrompt, now);
      } else if (intent === 'CONNECT_STATION_AI') {
        state = promoteStationAiVllmHost(state, rawPrompt, now);
      } else if (intent === 'ATTACH_NIKOLA_CHAT') {
        state = deployNikolaChatAttachment(state, now);
      } else if (intent === 'DEBIAN_12_SYSTEM') {
        state = deployDebian12FullSystemIntegration(state, now);
      } else if (intent === 'POINT_SINGULARITY_V2') {
        state = deployPointSingularityV2Upgrade(state, now);
      } else if (intent === 'SUPREME_COMMAND_AUTONOMOUS') {
        state = activateSupremeCommandAndAutomation(state, now);
      } else if (intent === 'AUTONOMOUS_BACKGROUND') {
        const isOffline = Boolean(state.allDisconnected);
        state.fleet.vessels = isOffline
          ? state.fleet.vessels
          : deployAutonomousAgentsOnConnectedShips(state.fleet.vessels, now);
        const activeShipsCount = countActiveAutonomousShips(state.fleet.vessels);
        state.autonomousBackground = {
          ...state.autonomousBackground,
          enabled: !isOffline,
          mode: isOffline ? 'PAUSED' : 'AUTONOMOUS_ALL_CONNECTED_SHIPS',
          deployedShipsCount: activeShipsCount,
          totalShipsCount: state.fleet.vessels.length,
          shipCallsigns: state.fleet.vessels.map((v) => v.callsign),
          lastCycleAt: now,
          lastCycleSummary: `Wdrożono i zsynchronizowano automatyczne działanie w całej infrastrukturze (${activeShipsCount}/${state.fleet.vessels.length} jednostek SSH+MCP).`,
        };
      } else if (intent === 'DEPLOY_ENTITY') {
        state = deployCustomEntityIntoState(state, rawPrompt, now).nextState;
      } else if (intent === 'FLEET_ONLY_MODE') {
        state = applyNetworkIsolationMode(state, 'FLEET_ONLY_ISOLATED', now);
        state.meshHamachi = syncMeshWithIsolationMode(
          state.meshHamachi,
          state.fleet.vessels,
          'FLEET_ONLY_ISOLATED',
          false,
          now
        );
      } else if (intent === 'OFFLINE_MODE') {
        state = applyNetworkIsolationMode(state, 'OFFLINE_EXTERNAL_CUT', now);
        state.meshHamachi = syncMeshWithIsolationMode(
          state.meshHamachi,
          state.fleet.vessels,
          'OFFLINE_EXTERNAL_CUT',
          false,
          now
        );
      } else if (intent === 'MESH_HAMACHI') {
        state.meshHamachi = redeployMeshHamachiInfrastructure(
          state.meshHamachi,
          state.fleet.vessels,
          now,
          Boolean(state.networkIsolation?.fleetOnlyModeActive)
        );
      } else if (intent === 'VLLM_CONFIG' || intent === 'SSH_MCP_HYBRID' || intent === 'SYSTEM_SYNC') {
        const prevIsolationMode = state.allDisconnected
          ? 'STANDARD_DOUBLE_VPN'
          : state.networkIsolation?.mode || 'STANDARD_DOUBLE_VPN';
        const prevMesh = state.meshHamachi;
        const prevShadowSi = state.shadowSi;
        const prevDeployedAssets = state.deployedAssets || [];
        const prevRaidMirror = state.raidMirror;
        const defaults = createDefaultSystemState();
        state = {
          ...defaults,
          deployedAssets: prevDeployedAssets,
          raidMirror: prevRaidMirror,
          lastFactoryResetAt: state.lastFactoryResetAt,
          lastDisconnectedAt: state.lastDisconnectedAt,
          lastSynchronizedAt: now,
          emergencyRecovery: state.emergencyRecovery?.scripts?.length
            ? state.emergencyRecovery
            : defaults.emergencyRecovery,
          meshHamachi: prevMesh || defaults.meshHamachi,
          shadowSi: prevShadowSi || defaults.shadowSi,
          linux: state.linux,
          chat: {
            ...defaults.chat,
            messages: state.chat.messages,
            backgroundLogs: state.chat.backgroundLogs,
          },
          vllmEngine: {
            ...defaults.vllmEngine,
            totalCommandsProcessed: state.vllmEngine.totalCommandsProcessed,
            totalRootCommandsVerified: state.vllmEngine.totalRootCommandsVerified,
          },
        };
        if (prevIsolationMode !== 'STANDARD_DOUBLE_VPN') {
          state = applyNetworkIsolationMode(state, prevIsolationMode, now);
        }
        state.meshHamachi = redeployMeshHamachiInfrastructure(
          prevMesh,
          state.fleet.vessels,
          now,
          state.networkIsolation.fleetOnlyModeActive
        );
        state.shadowSi = runShadowSiMigration(
          prevShadowSi,
          state.fleet.vessels,
          state.fleet.sensorGrid.totalDetectedObjects,
          now,
          state.networkIsolation.fleetOnlyModeActive,
          state.networkIsolation.offlineModeActive
        );
        const siCompute = getSiComputeMetrics(state.shadowSi);
        state.vllmEngine.ramPinnedGb = siCompute.ramGb;
        state.vllmEngine.vramPinnedGb = siCompute.vramGb;
        state.vllmEngine.throughputTokensPerSec = siCompute.vllmThroughputTokSec;
        state = reconcileAllSystemDirectives(state, now);
      }
      const auditForCmd =
        intent === 'DISCONNECT_ALL' ||
        intent === 'RAID_MIRROR_HOST' ||
        intent === 'VLLM_FALLBACK' ||
        intent === 'CONNECT_STATION_AI' ||
        intent === 'DEPLOY_ENTITY' ||
        intent === 'DETACH_ECHO_2809' ||
        intent === 'AUTONOMOUS_BACKGROUND' ||
        intent === 'SUPREME_COMMAND_AUTONOMOUS' ||
        intent === 'DEBIAN_12_SYSTEM' ||
        intent === 'POINT_SINGULARITY_V2' ||
        intent === 'VLLM_CONFIG' ||
        intent === 'SSH_MCP_HYBRID' ||
        intent === 'SECURITY_AUDIT' ||
        intent === 'FACTORY_RESET' ||
        intent === 'SYSTEM_SYNC'
          ? runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES)
          : undefined;
      rootReport = buildTerminalExecutionReport(rawPrompt, state, auditForCmd).report;
      state.vllmEngine.totalCommandsProcessed += 1;
      state.vllmEngine.totalRootCommandsVerified += 1;

      state.linux.terminalHistory = [
        ...state.linux.terminalHistory.slice(-24),
        {
          id: uid('term-chat'),
          command: isRootPrefixed ? rawPrompt : rootReport.cleanCommand,
          output: rootReport.stdout,
          timestamp: now,
          isRootCommand: true,
          rootReport,
        },
      ];
      state.chat.backgroundLogs = [
        {
          id: uid('log-chat-op'),
          timestamp: now,
          source: `chat[${intent.toLowerCase()}]`,
          message: rootReport.verificationSummary,
          level: 'SUCCESS' as const,
        },
        ...state.chat.backgroundLogs,
      ].slice(0, 40);
    }

    let aiReply = '';
    let modelUsed = state.vllmEngine.modelId;

    if (state.allDisconnected) {
      modelUsed = 'LOCAL_OFFLINE_GUARD';
      aiReply = isRootCmd && rootReport
        ? `System działa w trybie pełnej izolacji (0 aktywnych połączeń). Raport: ${rootReport.reportId}.`
        : 'Wszystkie połączenia (w tym jedyny silnik API vLLM na Lucy_01 oraz tunel Double-VPN SSH+MCP) są rozłączone. Kliknij **Połącz i zsynchronizuj**.';
    } else {
      const history = state.chat.messages
        .slice(0, -1)
        .slice(-12)
        .map((m) => ({
          role: (m.role === 'operator' ? 'user' : 'assistant') as 'user' | 'assistant',
          content: m.text,
        }));
      const vllmRes = await invokeLucyVllmEngine({
        prompt: rawPrompt,
        targetChannel,
        state,
        rootReport,
        history,
      });
      aiReply = vllmRes.text;
      modelUsed = `${vllmRes.modelId} [${vllmRes.language.toUpperCase()}]`;
    }

    const isNikola =
      state.chat.attachedEntity === 'Nikola' ||
      targetChannel === 'NIKOLA_AI' ||
      Boolean(state.chat.channelName?.includes('Nikola'));

    const authorLabel = state.allDisconnected
      ? `${state.osName} (Tryb Izolacji Offline)`
      : isNikola
        ? 'Nikola (Linux Shadow SI v2.0.0)'
        : targetChannel === 'LUCY_01_AI'
          ? 'SI Statku Lucy_01'
          : targetChannel === 'SYSTEM_LINUX'
            ? state.osName
            : 'SI Lucy_01 · Shadow SI';

    const replyMsg: ChatMessage = {
      id: uid('msg-lucy'),
      role: 'assistant',
      author: authorLabel,
      text: aiReply,
      timestamp: now,
      backgroundAction: rootReport
        ? rootReport.verificationSummary
        : state.allDisconnected
          ? 'Brak aktywnych połączeń (tryb izolacji)'
          : undefined,
      kernelCommandExecuted: isRootCmd ? rawPrompt : undefined,
      modelUsed,
      targetChannel,
      rootReport,
    };
    state.chat.messages = [...state.chat.messages.slice(-79), replyMsg];

    saveState(state);
    res.json({ state, message: replyMsg, rootReport });
  });

  // Live Autonomous Background Daemon (Linux Shadow v6.0.0 <-> All 8 Connected Ships via SSH + MCP + Sensors)
  setInterval(() => {
    if (!state.autonomousBackground.enabled || state.allDisconnected) return;
    const now = new Date().toISOString();
    const nextCycle = state.autonomousBackground.cyclesCompleted + 1;
    state.uptimeSeconds += state.autonomousBackground.intervalSeconds;
    state.echo2809Detached = true;
    state.doubleVpn.packetsEncrypted += 84;
    state.doubleVpn.updatedAt = now;
    state.fleet.vessels = tickAutonomousAgentsOnShips(state.fleet.vessels, now);
    const activeShipsCount = countActiveAutonomousShips(state.fleet.vessels);
    state.fleet.sensorGrid = runSshMcpSensorSweep(
      state.fleet.sensorGrid,
      state.fleet.vessels,
      now,
      false
    );
    state.autonomousBackground = {
      ...state.autonomousBackground,
      mode: 'AUTONOMOUS_ALL_CONNECTED_SHIPS',
      cyclesCompleted: nextCycle,
      deployedShipsCount: activeShipsCount,
      totalShipsCount: state.fleet.vessels.length,
      shipCallsigns: state.fleet.vessels.map((v) => v.callsign),
      lastCycleAt: now,
      echo2809Detached: true,
      lastCycleSummary: `Cykl autonomiczny #${nextCycle}: Linux Shadow v6.0.0 działa w ${activeShipsCount}/${state.fleet.vessels.length} podłączonych statkach (SSH+MCP 0.12 ms) · ${state.fleet.sensorGrid.totalDetectedObjects} obiektów sensorowych.`,
    };
    state.chat.backgroundLogs = [
      {
        id: uid('log-daemon'),
        timestamp: now,
        source: 'autonomous-ssh-mcp',
        message: state.autonomousBackground.lastCycleSummary,
        level: 'SUCCESS' as const,
      },
      ...state.chat.backgroundLogs.filter((l) => l.source !== 'autonomous-ssh-mcp').slice(0, 34),
    ].slice(0, 40);
    saveState(state);
  }, 15_000);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Linux Shadow v6.0.0 server running on http://localhost:${PORT} (Lucy_01 SSH+MCP autonomous sensor daemon active)`);
  });
}

startServer();
