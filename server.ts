import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import type {
  ShadowSiSystemState,
  ChatMessage,
  ChatInteractiveOption,
  SystemBackgroundLog,
  LiveTelemetrySample,
  RootExecutionReport,
  DoubleVpnNetworkState,
  HybridChatTarget,
  NikolaAgentTask,
  NetworkIsolationMode,
} from './src/types/systemState';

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
  makeReportId,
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
  createNikolaAgentState,
  createNikolaTask,
  finishNikolaTask,
  recoverNikolaAgentState,
} from './src/core/nikolaAgent';
import {
  activateSupremeCommandAndAutomation,
  configureRaidMirrorOnHost,
  configureVllmFallbackChain,
  deployDebian12FullSystemIntegration,
  deployNikolaChatAttachment,
  deployNikolaSubagentProjectConnection,
  deployPointSingularityV2Upgrade,
  deployShadowSiV3Upgrade,
  promoteStationAiVllmHost,
  reconcileAllSystemDirectives,
} from './src/core/raidMirror';
import {
  listProjectFilesTool,
  readProjectFileTool,
  runNikolaProjectSubagent,
  searchProjectCodeTool,
  type NikolaProjectToolContext,
} from './src/core/nikolaProjectAgent';
import { invokeNikolaTerminalCommand } from './src/core/nikolaAiBridge';
import {
  addVaultItemToState,
  ALLOWED_IMAGE_MIME_TYPES,
  createDefaultOperatorVaultState,
  getVaultCategoryCounts,
  normalizeVaultTags,
  parseImportedTextFile,
  removeVaultItemFromState,
  sanitizeVaultCategory,
  updateVaultItemInState,
  validateBase64ImagePayload,
} from './src/core/operatorVault';

dotenv.config();

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.resolve(DATA_DIR, 'shadow-si-state.json');
const VAULT_MEDIA_DIR = path.resolve(DATA_DIR, 'vault-media');
const LEGACY_STATE_FILE = path.resolve(DATA_DIR, 'echo_spacetime_linux_5_state.json');
const ALLOWED_ISOLATION_MODES = new Set<NetworkIsolationMode>([
  'STANDARD_DOUBLE_VPN',
  'OFFLINE_EXTERNAL_CUT',
  'FLEET_ONLY_ISOLATED',
]);
const REGISTERED_API_ROUTES = [
  'GET /api/state',
  'GET /api/health',
  'GET /api/ready',
  'GET /api/security/audit',
  'GET /api/unreal/status',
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
  'GET /api/nikola/tasks',
  'POST /api/nikola/tasks',
  'GET /api/vault',
  'POST /api/vault/items',
  'PATCH /api/vault/items/:id',
  'DELETE /api/vault/items/:id',
  'POST /api/vault/import',
  'POST /api/vault/photo',
  'GET /api/vault/media/:filename',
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
        computedValue: '740.0 (wartość formuły konfiguracji)',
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
      unrealFps: Number((119.6 + Math.sin(phase * 0.8) * 0.35).toFixed(1)),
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
      commandPrompt: 'Wyjaśnij szczegółowo bazy danych Shadow SI v3.0.0 i pamięć HBM3e',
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

function createDefaultSystemState(): ShadowSiSystemState {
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
    osName: 'Linux Shadow SI v3.0.0 · Debian 12.10 (Bookworm)',
    version: 'SI-3.0.0',
    kernelVersion: '6.12.12-deb12-bookworm-shadow-si-v3-rt',
    operatorVault: createDefaultOperatorVaultState(now),
    debianBase: {
      enabled: true,
      distroName: 'Debian GNU/Linux 12.10 (bookworm)',
      baseCodename: 'bookworm',
      debianVersion: '12.10 LTS (Hardened · Bookworm Backports Kernel)',
      kernelRelease: '6.12.12-deb12-bookworm-shadow-si-v3-rt',
      architecture: 'x86_64 + ARM64-Neoverse Hybrid Fleet',
      initSystem: 'systemd 252.38-deb12 (Hardened Root Orchestrator + cgroups v2)',
      macSecurity: 'AppArmor 3.0 Enforcing + nftables Fleet-Only + seccomp-bpf + eBPF LSM',
      storageLayer: 'RAID-10 mdadm (/dev/md0–md3 100% SYNC) + ZFS 2.2',
      networkStack: 'WireGuard Double-VPN + ShadowMesh v6 + OpenSSH 9.8 + MCP/2.0',
      aiIntegrationDepth: 'DEEP_BILATERAL_KERNEL_EBPF_MCP_ROOT',
      deployedFleetNodesCount: 8,
      integratedMeshPeersCount: 12,
      integratedSubsystems: [
        'Debian 12.10 Bookworm Core (systemd 252 + libc6 + APT Pinned Local Mirror)',
        'Kernel 6.12.12-deb12-bookworm-shadow-si-v3-rt (PREEMPT_RT + eBPF + WireGuard + NVMe RDMA)',
        'Primary vLLM Orbital_station → Fallback Lucy_01',
        'RAID-10 /dev/md0–md3 Mirror (100% SYNC)',
        'Shadow SI 5/5 DBs (PostgreSQL 17, VectorDB 4096-D, SensorDB, ShadowMesh DB, OperatorVault DB v3)',
        'All 8/8 Fleet Vessels + 12/12 ShadowMesh Peers + Wizualizacja Three.js',
      ],
      upgradedAt: now,
    },
    releaseInfo: {
      version: 'SI v3.0.0 · Debian 12.10',
      codename: 'OMNIPOINT_NEXUS_OMNIPRESENT_v4',
      upgradedFrom: 'SI v3.0.0',
      upgradedAt: now,
      highlights: [
        'Linux Shadow SI v3.0.0 (OMNIPOINT_NEXUS_OMNIPRESENT_v4): zintegrowany lokalny Skarbiec Operatora (projekty, pomysły, własne systemy OS, notatki, import Google Takeout i galeria zdjęć)',
        'Nabyte zasoby wspomagające na Lucy_01: 4× HBM3e NVLink + Korpus Wiedzy PL/EN (8M tokenów kontekstu RAG · 1920 tok/s)',
        'ShadowMesh · Hamachi Omni-Mesh (1.x, 2.x, 3.x IPv6 + ShadowMesh v6) spina wszystkie węzły systemu i floty Lucy_01',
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
        `Cykl autonomiczny #1: Shadow SI v3.0.0 wdrożony na wszystkich ${fleetVessels.length}/${fleetVessels.length} podłączonych statkach (SSH+MCP 0.12 ms) · 10 obiektów sensorowych.`,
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
      shipName: 'Okręt Flagowy Lucy_01 · Shadow SI v3.0.0',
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
            `Model ${LUCY_VLLM_MODEL_ID} (konfiguracja aplikacji · PL/EN · pełna lojalność: ${LUCY_VLLM_OPERATOR}) — wartość symulowana: ${siMetrics.vllmThroughputTokSec} tok/s`,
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
          id: 'sub-unreal-compositor',
          name: 'Silnik Graficzny Wizualizacja Three.js v6 (Lumen + Nanite · :8090)',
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
        'Wdrożono Shadow SI v3.0.0: pełna flota Lucy_01 (8/8), sensory taktyczne SSH+MCP (10 obiektów) oraz procedury ratunkowe Break-Glass.',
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
      lastAutonomousAction: 'Wdrożono Shadow SI v3.0.0 z magistralą sensorów SSH+MCP i procedurami ratunkowymi Lucy_01',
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
    unrealEngine: {
      engineName: 'Wizualizacja Three.js Realtime Spacetime Renderer v6',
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
      currentUser: 'Root',
      workingDirectory: '/home/Root/linux-shadow-v3.0.0',
      terminalHistory: [
        {
          id: uid('term'),
          command: 'shadow-sys --upgrade v3.0.0 --fleet all-8 --sensors ssh+mcp --vault local --autonomous',
          output:
            '[ OK ] Zaktualizowano i wdrożono Shadow SI v3.0.0 (6.12.12-deb12-bookworm-shadow-si-v3-rt · OMNIPOINT_NEXUS_OMNIPRESENT_v4).\n' +
            '[ OK ] Węzły echo-2809 oraz omega-relay-07 pozostają całkowicie usunięte i odcięte.\n' +
            '[ OK ] Podłączono całą flotę Lucy_01 (8/8 jednostek · 8 250 GW) oraz 10 obiektów w zasięgu sensorów przez hybrydę SSH + MCP.\n' +
            `[ OK ] Konfiguracja lokalnego silnika vLLM na Lucy_01: ${LUCY_VLLM_MODEL_ID} (${siMetrics.ramGb} GB RAM · ${siMetrics.vllmThroughputTokSec} tok/s · wartość konfiguracyjna/symulowana · PL/EN · Operator: ${LUCY_VLLM_OPERATOR}).\n` +
            '[ OK ] Aktywowano lokalny Skarbiec Operatora v3.0.0 (projekty, pomysły, systemy OS, notatki, Google Takeout i galeria zdjęć).',
          timestamp: now,
          isRootCommand: true,
        },
      ],
    },
    chat: {
      duplexChannelId: 'duplex-ssh-mcp-lucy-01-v6',
      channelName: 'Nikola · Shadow SI v3.0.0',
      activeRelayNode: 'Shadow SI v3.0.0',
      pingMs: 0.12,
      encryptionMode: 'OpenSSH Ed25519 + MCP/2.0 TLS 1.3 + AES-256-GCM',
      messages: [],
      attachedEntity: 'Nikola',
      attachedVersion: 'Shadow SI v3.0.0',
      detachedEntities: ['Lucy_01'],
      soleParticipantActive: true,
      interactiveOptions: buildInteractiveOptions(),
      backgroundLogs: [
        {
          id: uid('log'),
          timestamp: now,
          source: 'shadow-v6-release',
          message: 'Wdrożono wersję Shadow SI v3.0.0 (SOLAR_SENSORY_MESH): 8/8 okrętów floty Lucy_01, 10 obiektów sensorowych SSH+MCP i 4 skrypty ratunkowe.',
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
          message: `Konfiguracja silnika vLLM Shadow SI (${LUCY_VLLM_MODEL_ID}) dla Lucy_01; Operator ${LUCY_VLLM_OPERATOR} (wartość symulowana: ${siMetrics.vllmThroughputTokSec} tok/s).`,
          level: 'INFO',
        },
      ],
    },
    nikolaAgent: createNikolaAgentState(),
    telemetryHistory: generateInitialTelemetryHistory(),
  };
}

function loadState(): ShadowSiSystemState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (
      isPathConfinedToBase(DATA_DIR, STATE_FILE) &&
      isPathConfinedToBase(DATA_DIR, LEGACY_STATE_FILE) &&
      !fs.existsSync(STATE_FILE) &&
      fs.existsSync(LEGACY_STATE_FILE)
    ) {
      fs.copyFileSync(LEGACY_STATE_FILE, STATE_FILE);
      console.info('[server] Migrated legacy Echo/Linux Shadow state to data/shadow-si-state.json');
    }
    if (isPathConfinedToBase(DATA_DIR, STATE_FILE) && fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<ShadowSiSystemState>;
      const defaults = createDefaultSystemState();
      const loadedUnreal = { ...defaults.unrealEngine, ...(parsed.unrealEngine || {}) };
      const migratedUnreal =
        loadedUnreal.engineName.includes('Legacy') || loadedUnreal.hdrPipeline.includes('LEGACY')
          ? {
              ...loadedUnreal,
              engineName: defaults.unrealEngine.engineName,
              version: defaults.unrealEngine.version,
              renderResolution: defaults.unrealEngine.renderResolution,
              hdrPipeline: defaults.unrealEngine.hdrPipeline,
            }
          : loadedUnreal;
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
      const loadedState: ShadowSiSystemState = {
        ...defaults,
        ...parsed,
        osName: defaults.osName,
        version: defaults.version,
        kernelVersion: defaults.kernelVersion,
        releaseInfo: defaults.releaseInfo,
        operatorVault: parsed.operatorVault?.items
          ? {
              ...defaults.operatorVault!,
              ...parsed.operatorVault,
              version: '3.0.0',
              cloudSyncEnabled: false,
            }
          : defaults.operatorVault,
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
        unrealEngine: parsed.allDisconnected ? migratedUnreal : defaults.unrealEngine,
        linux: {
          ...defaults.linux,
          ...(parsed.linux || {}),
          hostname: defaults.linux.hostname,
          currentUser: defaults.linux.currentUser,
          workingDirectory: defaults.linux.workingDirectory,
        },
        chat: {
          ...defaults.chat,
          ...(parsed.chat || {}),
          messages: Array.isArray(parsed.chat?.messages)
            ? parsed.chat.messages.map((m) => ({
                ...m,
                role: m.role === ('omega' as string) ? 'assistant' : m.role,
                author: m.role === 'assistant' || m.role === ('omega' as string)
                  ? 'Nikola · Shadow SI v3.0.0'
                  : m.author,
              }))
            : defaults.chat.messages,
          backgroundLogs: Array.isArray(parsed.chat?.backgroundLogs)
            ? parsed.chat.backgroundLogs
            : defaults.chat.backgroundLogs,
          channelName: 'Nikola · Shadow SI v3.0.0',
          activeRelayNode: 'Nikola · Shadow SI v3.0.0',
          interactiveOptions:
            Array.isArray(parsed.chat?.interactiveOptions) && parsed.chat.interactiveOptions.length > 0
              ? parsed.chat.interactiveOptions
              : defaults.chat.interactiveOptions,
          attachedEntity: 'Nikola',
          attachedVersion: 'Shadow SI v3.0.0',
          detachedEntities: ['Lucy_01'],
          soleParticipantActive: true,
        },
        nikolaAgent: recoverNikolaAgentState(parsed.nikolaAgent || defaults.nikolaAgent),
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

function saveState(state: ShadowSiSystemState): void {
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
  const defaultJsonParser = express.json({ limit: '64kb' });
  app.use((req, res, next) => {
    if (req.path === '/api/vault/photo' || req.path === '/api/vault/import') {
      next();
      return;
    }
    defaultJsonParser(req, res, next);
  });

  let state = loadState();

  const runNikolaTask = async (task: NikolaAgentTask) => {
    let outcome: NonNullable<Parameters<typeof finishNikolaTask>[2]> | undefined = undefined;
    const runnerAddress = process.env.NIKOLA_AGENT_API_URL?.trim();

    // 1. Sprawdź opcjonalny zewnętrzny runner subagenta, jeśli został skonfigurowany
    if (runnerAddress) {
      try {
        const runnerUrl = new URL(runnerAddress);
        if (['http:', 'https:'].includes(runnerUrl.protocol) && !runnerUrl.username && !runnerUrl.password) {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 4 * 60 * 1000);
          try {
            const response = await fetch(runnerUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                taskId: task.id,
                agentName: 'Nikola',
                prompt: task.prompt,
                workspace: process.cwd(),
              }),
              signal: controller.signal,
            });
            if (response.ok) {
              const responseBody = (await response.json()) as {
                status?: unknown;
                result?: unknown;
                error?: unknown;
                sessionId?: unknown;
              };
              const result =
                typeof responseBody.result === 'string'
                  ? sanitizeBoundedString(responseBody.result, 6000)
                  : '';
              const rawSessionId =
                typeof responseBody.sessionId === 'string'
                  ? sanitizeBoundedString(responseBody.sessionId, 120)
                  : undefined;
              const sessionId = rawSessionId || undefined;
              if (responseBody.status === 'SUCCEEDED' && result) {
                outcome = {
                  status: 'SUCCEEDED',
                  completedAt: new Date().toISOString(),
                  sessionId,
                  result,
                  executionMode: 'EXTERNAL_RUNNER',
                };
              }
            }
          } finally {
            clearTimeout(timeout);
          }
        }
      } catch (err) {
        console.warn('[server] Zewnętrzny runner Nikoli niedostępny, przełączanie na most AI Studio:', err);
      }
    }

    // 2. Wbudowany most wykonawczy subagenta Nikola z prawdziwymi narzędziami plików projektu w AI Studio
    if (!outcome) {
      const subagentOutcome = await runNikolaProjectSubagent({
        workspaceRoot: process.cwd(),
        prompt: task.prompt,
        operatorName: state.vllmEngine.authorizedOperator || 'Mateusz Mitek',
      });
      outcome = {
        status: subagentOutcome.status,
        completedAt: new Date().toISOString(),
        sessionId: subagentOutcome.sessionId,
        result: subagentOutcome.result,
        error: subagentOutcome.error,
        executionMode: 'AI_STUDIO_PROJECT_BRIDGE',
        filesInspected: subagentOutcome.filesInspected,
        filesModified: subagentOutcome.filesModified,
      };
    }

    if (!outcome) return;
    const nextAgentState = finishNikolaTask(state.nikolaAgent, task.id, outcome);
    if (!nextAgentState) return;
    state.nikolaAgent = nextAgentState;
    const isSuccess = outcome.status === 'SUCCEEDED';
    const now = outcome.completedAt;
    const modifiedSummary =
      outcome.filesModified && outcome.filesModified.length > 0
        ? `\n\n**Zmodyfikowane pliki (${outcome.filesModified.length}):** \`${outcome.filesModified.join('`, `')}\``
        : '';
    const inspectedSummary =
      outcome.filesInspected && outcome.filesInspected.length > 0
        ? `\n**Sprawdzone pliki (${outcome.filesInspected.length}):** \`${outcome.filesInspected.slice(0, 8).join('`, `')}\``
        : '';
    const completionMessage = isSuccess
      ? `**Zadanie zakończone.**\n\n${outcome.result}${modifiedSummary}${inspectedSummary}`
      : `**Zadanie zablokowane.**\n\n${outcome.error}`;
    state.chat.messages = [
      ...state.chat.messages.slice(-79),
      {
        id: uid('msg-nikola-task-result'),
        role: 'assistant',
        author: 'Nikola · Shadow SI v3.0.0',
        text: completionMessage,
        timestamp: now,
        backgroundAction: isSuccess
          ? outcome.filesModified && outcome.filesModified.length > 0
            ? `Sukces · zmodyfikowano ${outcome.filesModified.length} plik(i) projektu`
            : 'Sukces · sesja subagenta zakończona'
          : 'Blokada · sesja subagenta',
        targetChannel: 'NIKOLA_AI',
      },
    ];
    state.chat.backgroundLogs = [
      {
        id: uid('log-nikola-task'),
        timestamp: now,
        source: 'nikola-subagent',
        message: isSuccess
          ? `Nikola zakończyła zadanie ${task.id}${outcome.sessionId ? ` (sesja ${outcome.sessionId})` : ''}.`
          : `Zadanie ${task.id} zostało zablokowane: ${outcome.error}`,
        level: isSuccess ? ('SUCCESS' as const) : ('WARNING' as const),
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
  };

  app.get('/api/nikola/tasks', (_req, res) => {
    res.json({
      agent: state.nikolaAgent || createNikolaAgentState(),
    });
  });

  app.post('/api/nikola/tasks', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const prompt = sanitizeBoundedString(body.prompt, 2000);
    if (!prompt) {
      res.status(400).json({ error: 'Polecenie dla Nikoli nie może być puste.' });
      return;
    }
    if (state.nikolaAgent?.tasks.some((task) => task.status === 'RUNNING')) {
      res.status(409).json({ error: 'Nikola realizuje już inne zadanie.' });
      return;
    }
    const taskId = uid('nikola-task');
    const createdAt = new Date().toISOString();
    state.nikolaAgent = createNikolaTask(state.nikolaAgent, taskId, prompt, createdAt);
    state.chat.messages = [
      ...state.chat.messages.slice(-78),
      {
        id: uid('msg-nikola-task-prompt'),
        role: 'operator',
        author: state.vllmEngine.authorizedOperator || 'Operator',
        text: prompt,
        timestamp: createdAt,
        targetChannel: 'NIKOLA_AI',
      },
    ];
    state.chat.backgroundLogs = [
      {
        id: uid('log-nikola-task-start'),
        timestamp: createdAt,
        source: 'nikola-subagent',
        message: `Nikola rozpoczyna zadanie ${taskId}.`,
        level: 'INFO' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    const task = state.nikolaAgent.tasks[0];
    res.status(202).json({ task, state });
    void runNikolaTask(task);
  });

  const synchronizeGlobalState = (now: string) => {
    const prevIsolationMode = state.allDisconnected
      ? 'STANDARD_DOUBLE_VPN'
      : state.networkIsolation?.mode || 'STANDARD_DOUBLE_VPN';
    const prevMesh = state.meshHamachi;
    const prevShadowSi = state.shadowSi;
    const prevDeployedAssets = state.deployedAssets || [];
    const prevRaidMirror = state.raidMirror;
    const prevVault = state.operatorVault;
    const defaults = createDefaultSystemState();

    state = {
      ...defaults,
      operatorVault: prevVault || defaults.operatorVault,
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
      nikolaAgent: state.nikolaAgent || defaults.nikolaAgent,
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
    const audit = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    state.chat.backgroundLogs = [
      {
        id: uid('log-sync'),
        timestamp: now,
        source: 'system-sync',
        message: `Zsynchronizowano system ${state.osName}: jądro, 4/4 bazy SI, ShadowMesh/Hamachi, flota ${state.fleet.vessels.length}/${state.fleet.totalVessels}, wdrożenia /root, Debian, RAID-10 i tryb izolacji ${state.networkIsolation.mode}.`,
        level: 'SUCCESS' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    return { state, audit };
  };

  app.get('/api/state', (_req, res) => {
    res.json(state);
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      product: 'Shadow SI v3.0.0',
      timestamp: new Date().toISOString(),
    });
  });

  // --- OPERATOR KNOWLEDGE VAULT v3.0.0 (100% LOCAL · ZERO CLOUD OAUTH) ---
  app.get('/api/vault', (_req, res) => {
    const now = new Date().toISOString();
    const vault = state.operatorVault || createDefaultOperatorVaultState(now);
    res.json({
      vault,
      counts: getVaultCategoryCounts(vault),
    });
  });

  app.post('/api/vault/items', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const category = sanitizeVaultCategory(body.category);
    const title = sanitizeBoundedString(body.title, 140);
    const content = sanitizeBoundedString(body.content, 16000);
    if (!category || category === 'PHOTO') {
      res.status(400).json({ error: 'Wybierz poprawną kategorię (PROJECT, IDEA, OS_SYSTEM lub NOTE).' });
      return;
    }
    if (!title || !content) {
      res.status(400).json({ error: 'Tytuł oraz treść wpisu są wymagane.' });
      return;
    }
    const now = new Date().toISOString();
    const rawOsMeta = (body.osMeta && typeof body.osMeta === 'object' ? body.osMeta : {}) as Record<string, unknown>;
    const osMeta =
      category === 'OS_SYSTEM'
        ? {
            baseDistro: sanitizeBoundedString(rawOsMeta.baseDistro, 80) || undefined,
            kernelOrArch: sanitizeBoundedString(rawOsMeta.kernelOrArch, 80) || undefined,
            versionLabel: sanitizeBoundedString(rawOsMeta.versionLabel, 40) || undefined,
          }
        : undefined;

    const item = {
      id: uid('vault'),
      category,
      title,
      content,
      tags: normalizeVaultTags(body.tags),
      sourceLabel: sanitizeBoundedString(body.sourceLabel, 100) || 'Wpis operatora (Skarbiec v3.0.0)',
      ...(osMeta ? { osMeta } : {}),
      createdAt: now,
      updatedAt: now,
    };

    state.operatorVault = addVaultItemToState(state.operatorVault, item, now);
    state.chat.backgroundLogs = [
      {
        id: uid('log-vault'),
        timestamp: now,
        source: 'operator-vault-v3',
        message: `Dodano do Skarbca v3.0.0 [${category}]: ${title}.`,
        level: 'SUCCESS' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.status(201).json({ item, state });
  });

  app.patch('/api/vault/items/:id', (req, res) => {
    const id = sanitizeBoundedString(req.params.id, 80);
    if (!id) {
      res.status(400).json({ error: 'Nieprawidłowy identyfikator wpisu.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const patch: Record<string, unknown> = {};
    if (body.title !== undefined) {
      const t = sanitizeBoundedString(body.title, 140);
      if (!t) {
        res.status(400).json({ error: 'Tytuł nie może być pusty.' });
        return;
      }
      patch.title = t;
    }
    if (body.content !== undefined) {
      const c = sanitizeBoundedString(body.content, 16000);
      if (!c) {
        res.status(400).json({ error: 'Treść nie może być pusta.' });
        return;
      }
      patch.content = c;
    }
    if (body.category !== undefined) {
      const cat = sanitizeVaultCategory(body.category);
      if (!cat) {
        res.status(400).json({ error: 'Nieprawidłowa kategoria.' });
        return;
      }
      patch.category = cat;
    }
    if (body.tags !== undefined) {
      patch.tags = normalizeVaultTags(body.tags);
    }
    const now = new Date().toISOString();
    const result = updateVaultItemInState(state.operatorVault, id, patch, now);
    if (!result.updated) {
      res.status(404).json({ error: 'Nie znaleziono wpisu w Skarbcu.' });
      return;
    }
    state.operatorVault = result.nextVault;
    saveState(state);
    res.json({ item: result.updated, state });
  });

  app.delete('/api/vault/items/:id', (req, res) => {
    const id = sanitizeBoundedString(req.params.id, 80);
    if (!id) {
      res.status(400).json({ error: 'Nieprawidłowy identyfikator wpisu.' });
      return;
    }
    const now = new Date().toISOString();
    const { nextVault, removed } = removeVaultItemFromState(state.operatorVault, id, now);
    if (!removed) {
      res.status(404).json({ error: 'Nie znaleziono wpisu do usunięcia.' });
      return;
    }
    if (removed.media?.fileName) {
      const targetPath = path.resolve(VAULT_MEDIA_DIR, path.basename(removed.media.fileName));
      if (isPathConfinedToBase(VAULT_MEDIA_DIR, targetPath) && fs.existsSync(targetPath)) {
        try {
          fs.unlinkSync(targetPath);
        } catch {
          // ignore cleanup failure
        }
      }
    }
    state.operatorVault = nextVault;
    saveState(state);
    res.json({ removedId: removed.id, state });
  });

  app.post('/api/vault/import', express.json({ limit: '1mb' }), (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawFiles = Array.isArray(body.files) ? body.files.slice(0, 25) : [];
    const defaultCategory = sanitizeVaultCategory(body.category);
    if (rawFiles.length === 0) {
      res.status(400).json({ error: 'Nie przekazano żadnych plików do zaimportowania.' });
      return;
    }
    const now = new Date().toISOString();
    const importedIds: string[] = [];

    for (const entry of rawFiles) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Record<string, unknown>;
      const fileName = typeof rec.name === 'string' ? rec.name : 'plik.txt';
      const rawText = typeof rec.content === 'string' ? rec.content : '';
      const parsed = parseImportedTextFile(fileName, rawText, defaultCategory);
      if (!parsed) continue;
      const item = {
        id: uid('vault-imp'),
        category: parsed.category,
        title: parsed.title,
        content: parsed.content,
        tags: parsed.tags,
        sourceLabel: parsed.sourceLabel,
        createdAt: now,
        updatedAt: now,
      };
      state.operatorVault = addVaultItemToState(state.operatorVault, item, now);
      importedIds.push(item.id);
    }

    if (importedIds.length === 0) {
      res.status(400).json({ error: 'Nie udało się odczytać żadnego poprawnego pliku tekstowego lub JSON.' });
      return;
    }

    state.chat.backgroundLogs = [
      {
        id: uid('log-vault-imp'),
        timestamp: now,
        source: 'operator-vault-v3',
        message: `Zaimportowano ${importedIds.length} plik(i) do lokalnego Skarbca Operatora v3.0.0.`,
        level: 'SUCCESS' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.status(201).json({ importedCount: importedIds.length, state });
  });

  app.post('/api/vault/photo', express.json({ limit: '9mb' }), (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';
    const validated = validateBase64ImagePayload(dataUrl);
    if (!validated) {
      res.status(400).json({
        error: 'Nieprawidłowe zdjęcie. Dozwolone są prawdziwe pliki PNG, JPG, WEBP lub GIF do 6 MB.',
      });
      return;
    }

    const title = sanitizeBoundedString(body.title, 140) || 'Zdjęcie operatora';
    const caption = sanitizeBoundedString(body.content, 4000) || `Zdjęcie dodane do Skarbca v3.0.0 (${validated.mimeType}).`;
    const now = new Date().toISOString();
    const id = uid('photo');
    const safeFileName = `${id}${validated.ext}`;
    const targetPath = path.resolve(VAULT_MEDIA_DIR, safeFileName);
    if (!isPathConfinedToBase(VAULT_MEDIA_DIR, targetPath)) {
      res.status(400).json({ error: 'Zablokowano zapis poza katalogiem mediów Skarbca.' });
      return;
    }
    if (!fs.existsSync(VAULT_MEDIA_DIR)) {
      fs.mkdirSync(VAULT_MEDIA_DIR, { recursive: true });
    }
    fs.writeFileSync(targetPath, validated.buffer);

    const item = {
      id,
      category: 'PHOTO' as const,
      title,
      content: caption,
      tags: normalizeVaultTags(body.tags || ['Zdjęcie']),
      sourceLabel: sanitizeBoundedString(body.sourceLabel, 100) || 'Galeria lokalna (Skarbiec v3.0.0)',
      media: {
        fileName: safeFileName,
        mimeType: validated.mimeType,
        sizeBytes: validated.buffer.length,
        url: `/api/vault/media/${safeFileName}`,
      },
      createdAt: now,
      updatedAt: now,
    };

    state.operatorVault = addVaultItemToState(state.operatorVault, item, now);
    state.chat.backgroundLogs = [
      {
        id: uid('log-vault-photo'),
        timestamp: now,
        source: 'operator-vault-v3',
        message: `Dodano zdjęcie do Skarbca v3.0.0: ${title} (${Math.round(validated.buffer.length / 1024)} KB).`,
        level: 'SUCCESS' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);
    saveState(state);
    res.status(201).json({ item, state });
  });

  app.get('/api/vault/media/:filename', (req, res) => {
    const rawName = path.basename(String(req.params.filename || ''));
    if (!/^[a-zA-Z0-9_-]+\.(png|jpg|webp|gif)$/.test(rawName)) {
      res.status(400).json({ error: 'Nieprawidłowa nazwa pliku multimedialnego.' });
      return;
    }
    const targetPath = path.resolve(VAULT_MEDIA_DIR, rawName);
    if (!isPathConfinedToBase(VAULT_MEDIA_DIR, targetPath) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Nie znaleziono zdjęcia.' });
      return;
    }
    const ext = path.extname(rawName).toLowerCase();
    const mimeEntry = Object.entries(ALLOWED_IMAGE_MIME_TYPES).find(([, e]) => e === ext);
    res.setHeader('Content-Type', mimeEntry ? mimeEntry[0] : 'application/octet-stream');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(targetPath);
  });

  app.get('/api/ready', (_req, res) => {
    res.json({
      ready: true,
      stateStore: isPathConfinedToBase(DATA_DIR, STATE_FILE),
      nikolaBridgeConfigured: Boolean(
        process.env.NIKOLA_AGENT_API_URL?.trim() || process.env.GEMINI_API_KEY?.trim()
      ),
      unrealStreamConfigured: Boolean(process.env.UNREAL_PIXEL_STREAMING_URL?.trim()),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/security/audit', (_req, res) => {
    const audit = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    res.json(audit);
  });

  app.get('/api/unreal/status', async (_req, res) => {
    const streamUrl = process.env.UNREAL_PIXEL_STREAMING_URL?.trim() || 'http://127.0.0.1:80';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const upstream = await fetch(streamUrl, {
        method: 'HEAD',
        redirect: 'follow',
        signal: controller.signal,
      });
      res.json({
        configured: true,
        connected: upstream.ok,
        statusCode: upstream.status,
        streamUrl,
        engine: 'Unreal Engine',
        source: 'UNREAL_PIXEL_STREAMING',
      });
    } catch {
      res.json({
        configured: true,
        connected: false,
        statusCode: 0,
        streamUrl,
        engine: 'Unreal Engine',
        source: 'UNREAL_PIXEL_STREAMING_UNAVAILABLE',
      });
    } finally {
      clearTimeout(timer);
    }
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
        message: `Rozłączono wszystkie połączenia systemu (Double-VPN, vLLM, bazy danych, flota Lucy_01, Wizualizacja Three.js). Raport ${report.reportId}.`,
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
        message: `Przywrócono ustawienia fabryczne. Wynik skanu źródeł ${audit.auditId}: ${audit.filesScanned} plików sprawdzonych, ${audit.backdoorFindingsCount} dopasowań wzorców backdoorów.`,
        level: 'SECURE' as const,
      },
      ...state.chat.backgroundLogs,
    ].slice(0, 40);

    saveState(state);
    res.json({ state, audit });
  });

  app.post('/api/system/sync', (_req, res) => {
    const result = synchronizeGlobalState(new Date().toISOString());
    state = result.state;
    res.json(result);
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
      if (!ALLOWED_ALERT_LEVELS.has(body.alertLevel as ShadowSiSystemState['fleet']['alertLevel'])) {
        res.status(400).json({ error: 'Nieprawidłowy poziom gotowości floty.' });
        return;
      }
      state.fleet.alertLevel = body.alertLevel as ShadowSiSystemState['fleet']['alertLevel'];
    }

    const cleanFormation = sanitizeBoundedString(body.activeFormation, 80);
    if (cleanFormation) {
      state.fleet.activeFormation = cleanFormation;
    }

    if (typeof body.vesselId === 'string' && typeof body.vesselStatus === 'string') {
      if (!ALLOWED_VESSEL_STATUSES.has(body.vesselStatus as ShadowSiSystemState['fleet']['vessels'][number]['status'])) {
        res.status(400).json({ error: 'Nieprawidłowy status jednostki floty.' });
        return;
      }
      const targetVessel = state.fleet.vessels.find((v) => v.id === body.vesselId);
      if (!targetVessel) {
        res.status(404).json({ error: 'Nie znaleziono wskazanej jednostki.' });
        return;
      }
      targetVessel.status = body.vesselStatus as ShadowSiSystemState['fleet']['vessels'][number]['status'];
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
        message: `Migracja baz danych do Linux Shadow SI v3.0.0 zakończona (cykl #${state.shadowSi.cyclesCompleted} · ${state.shadowSi.databases.length}/4 bazy · indeks ${state.shadowSi.reasoningIndexPct}%).`,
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
            ? `Nabyto i wdrożono zasoby SI v3.0.0: ${acquiredTitles.join(', ')} (indeks rozumowania: ${nextSi.reasoningIndexPct}%).`
            : 'Wybrane moduły zasobów SI v3.0.0 są już wdrożone na Lucy_01.',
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
        nikolaAgent: state.nikolaAgent || defaults.nikolaAgent,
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
        nikolaAgent: state.nikolaAgent || defaults.nikolaAgent,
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
      state.ship.lastDirective = `AWARYJNE PRZEJĘCIE INFRASTRUKTURY LUCY_01 AKTYWNE (${executedScript.code} · Shadow SI v3.0.0)`;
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
    state.ship.lastDirective = 'Przywrócono nominalny tryb zarządzania okrętem Lucy_01 (Shadow SI v3.0.0).';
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
    try {
      const raw = sanitizeBoundedString((req.body as Record<string, unknown>)?.command, 2000);
      if (!raw) {
        res.status(400).json({ error: 'Polecenie terminala nie może być puste.' });
        return;
      }
      const now = new Date().toISOString();
      const { intent, cleanCommand, isRootPrefixed } = classifyTerminalCommand(raw);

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
    } else if (intent === 'CONNECT_NIKOLA_SUBAGENT') {
      state = deployNikolaSubagentProjectConnection(state, now);
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'POINT_SINGULARITY_V2') {
      state = deployPointSingularityV2Upgrade(state, now);
      auditForReport = runWorkspaceSecurityAudit(process.cwd(), REGISTERED_API_ROUTES);
    } else if (intent === 'SHADOW_SI_V3') {
      state = deployShadowSiV3Upgrade(state, now);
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
      state.linux.workingDirectory = '/home/Root/linux-shadow-v3.0.0';
      state.kernelVersion = '6.12.12-deb12-bookworm-shadow-si-v3-rt';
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
      const prevVault = state.operatorVault;
      const defaults = createDefaultSystemState();
      state = {
        ...defaults,
        operatorVault: prevVault || defaults.operatorVault,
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
        nikolaAgent: state.nikolaAgent || defaults.nikolaAgent,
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
      const synchronized = synchronizeGlobalState(now);
      state = synchronized.state;
      auditForReport = synchronized.audit;
    } else if (intent === 'NETWORK_VPN') {
      if (!state.allDisconnected) {
        state.doubleVpn.packetsEncrypted += 128;
      }
      state.doubleVpn.updatedAt = now;
    } else if (intent === 'RAM_VLLM') {
      state.ship.updatedAt = now;
    }

      let { report } = buildTerminalExecutionReport(raw, state, auditForReport);

      // Safe real workspace file inspection commands (ls <dir>, cat/head/tail <project-file>, grep, find, nikola)
      const lowerClean = cleanCommand.toLowerCase();
      const toolCtx: NikolaProjectToolContext = {
        workspaceRoot: process.cwd(),
        filesInspected: new Set<string>(),
        filesModified: new Set<string>(),
      };

      if (lowerClean.startsWith('ls ') && !lowerClean.startsWith('ls -')) {
        const dirArg = cleanCommand.slice(3).trim();
        const listed = listProjectFilesTool(toolCtx, dirArg);
        if (listed.ok && listed.files) {
          const rid = makeReportId('FS');
          report = {
            reportId: rid,
            timestamp: now,
            cleanCommand,
            exitCode: 0,
            stdout:
              `[PLIKI PROJEKTU: ${dirArg} (${listed.files.length}${listed.truncated ? '+' : ''}) · ${rid}]\n` +
              (listed.files.length > 0 ? listed.files.map((f) => `  ${f}`).join('\n') : '  (katalog pusty)') +
              `\n[EXIT_CODE=0]`,
            verificationSummary: `Wylistowano ${listed.files.length} plików z "${dirArg}" · ${rid}`,
            systemImpact: `Odczytano rzeczywistą listę plików projektu w katalogu "${dirArg}".`,
          };
        }
      } else if (
        (lowerClean.startsWith('cat ') || lowerClean.startsWith('head ') || lowerClean.startsWith('tail ')) &&
        report.stdout.includes('Brak pliku "')
      ) {
        const parts = cleanCommand.trim().split(/\s+/);
        const cmdWord = parts[0].toLowerCase();
        const fileTarget = parts.slice(1).join(' ').trim();
        const startLine = cmdWord === 'head' ? 1 : undefined;
        const endLine = cmdWord === 'head' ? 30 : 120;
        const readRes = readProjectFileTool(toolCtx, fileTarget, startLine, endLine);
        if (readRes.ok && typeof readRes.content === 'string') {
          const rid = makeReportId('CAT');
          let contentOut = readRes.content;
          if (cmdWord === 'tail') {
            const allLines = readRes.content.split('\n');
            contentOut = allLines.slice(-30).join('\n');
          }
          report = {
            reportId: rid,
            timestamp: now,
            cleanCommand,
            exitCode: 0,
            stdout:
              `[PLIK PROJEKTU: ${readRes.filePath ?? fileTarget} (linie ${readRes.totalLines ?? '?'}) · ${rid}]\n` +
              `${contentOut}\n` +
              `[EXIT_CODE=0]`,
            verificationSummary: `Odczytano plik projektu "${readRes.filePath ?? fileTarget}" · ${rid}`,
            systemImpact: `Wyświetlono rzeczywistą zawartość pliku "${readRes.filePath ?? fileTarget}" (tylko do odczytu).`,
          };
        }
      } else if (lowerClean.startsWith('grep ') || lowerClean.startsWith('find ')) {
        const query = cleanCommand.slice(5).trim().replace(/^["']|["']$/g, '');
        if (query) {
          const rid = makeReportId(lowerClean.startsWith('grep ') ? 'GREP' : 'FIND');
          if (lowerClean.startsWith('grep ')) {
            const searched = searchProjectCodeTool(toolCtx, query, '.');
            if (searched.ok && searched.matches) {
              const lines = searched.matches.slice(0, 35).map((m) => `  ${m.file}:${m.line}  ${m.preview}`);
              report = {
                reportId: rid,
                timestamp: now,
                cleanCommand,
                exitCode: 0,
                stdout:
                  `[WYNIKI GREP DLA "${query}" (${searched.matches.length} trafień) · ${rid}]\n` +
                  (lines.length > 0 ? lines.join('\n') : '  (brak dopasowań w plikach źródłowych)') +
                  `\n[EXIT_CODE=0]`,
                verificationSummary: `Przeszukano kod projektu pod kątem "${query}" (${searched.matches.length} trafień) · ${rid}`,
                systemImpact: `Wykonano bezpieczne przeszukiwanie kodu projektu dla frazy "${query}".`,
              };
            }
          } else {
            const listed = listProjectFilesTool(toolCtx, '.');
            if (listed.ok && listed.files) {
              const matched = listed.files.filter((f) => f.toLowerCase().includes(query.toLowerCase()));
              report = {
                reportId: rid,
                timestamp: now,
                cleanCommand,
                exitCode: 0,
                stdout:
                  `[WYNIKI FIND DLA "${query}" (${matched.length} plików) · ${rid}]\n` +
                  (matched.length > 0 ? matched.map((f) => `  ${f}`).join('\n') : '  (nie znaleziono pasujących ścieżek)') +
                  `\n[EXIT_CODE=0]`,
                verificationSummary: `Znaleziono ${matched.length} plików dla wzorca "${query}" · ${rid}`,
                systemImpact: `Przeszukano strukturę katalogów projektu dla wzorca "${query}".`,
              };
            }
          }
        }
      } else if (lowerClean === 'nikola' || lowerClean.startsWith('nikola ')) {
        const subPrompt = cleanCommand.slice(6).trim();
        const rid = makeReportId('NIKOLA');
        if (!subPrompt || subPrompt.toLowerCase() === 'status') {
          const ag = state.nikolaAgent;
          const recentTasks = (ag?.tasks || [])
            .slice(0, 4)
            .map((t) => `  • [${t.status}] ${t.prompt.slice(0, 72)}`)
            .join('\n');
          report = {
            reportId: rid,
            timestamp: now,
            cleanCommand,
            exitCode: 0,
            stdout:
              `[SUBAGENT NIKOLA · AI STUDIO STATUS · ${rid}]\n` +
              `• Status mostu: ${ag?.bridgeStatus ?? 'NIEPODŁĄCZONY'} (${ag?.bridgeMode ?? 'BRAK'})\n` +
              `• Stan pracy: ${ag?.status ?? 'IDLE'} | Zastosowane edycje plików: ${ag?.totalChangesApplied ?? 0}\n` +
              `• Ostatnie zadania:\n${recentTasks || '  (brak wykonanych zadań)'}\n` +
              `• Użycie: wpisz "nikola <opis zadania>" aby wykonać analizę lub zmianę w plikach projektu.\n[EXIT_CODE=0]`,
            verificationSummary: `Status subagenta Nikola (${ag?.bridgeStatus ?? 'IDLE'}) · ${rid}`,
            systemImpact: 'Odczytano aktualny status subagenta Nikola w AI Studio.',
          };
        } else if (!state.allDisconnected) {
          const taskId = uid('nikola-term');
          state.nikolaAgent = createNikolaTask(state.nikolaAgent, taskId, subPrompt, now);
          const outcome = await runNikolaProjectSubagent({
            workspaceRoot: process.cwd(),
            prompt: subPrompt,
            operatorName: state.vllmEngine.authorizedOperator || 'Mateusz Mitek',
          });
          const nextAgentState = finishNikolaTask(state.nikolaAgent, taskId, {
            status: outcome.status,
            completedAt: new Date().toISOString(),
            sessionId: outcome.sessionId,
            result: outcome.result,
            error: outcome.error,
            executionMode: 'AI_STUDIO_PROJECT_BRIDGE',
            filesInspected: outcome.filesInspected,
            filesModified: outcome.filesModified,
          });
          if (nextAgentState) {
            state.nikolaAgent = nextAgentState;
          }
          report = {
            reportId: rid,
            timestamp: now,
            cleanCommand,
            exitCode: outcome.status === 'SUCCEEDED' ? 0 : 1,
            stdout:
              `[SUBAGENT NIKOLA · WYKONANIE ZADANIA · ${rid}]\n` +
              `• Sesja: ${outcome.sessionId} | Model: ${outcome.modelUsed ?? 'Gemini'} | Status: ${outcome.status}\n` +
              (outcome.filesInspected.length > 0 ? `• Odczytane pliki: ${outcome.filesInspected.join(', ')}\n` : '') +
              (outcome.filesModified.length > 0 ? `• Zmodyfikowane pliki: ${outcome.filesModified.join(', ')}\n` : '') +
              `\n${outcome.result || outcome.error || 'Brak szczegółów.'}\n[EXIT_CODE=${outcome.status === 'SUCCEEDED' ? 0 : 1}]`,
            verificationSummary: `Subagent Nikola (${outcome.status}) · ${rid}`,
            systemImpact:
              outcome.filesModified.length > 0
                ? `Subagent Nikola zmodyfikował ${outcome.filesModified.length} plik(i): ${outcome.filesModified.join(', ')}.`
                : `Subagent Nikola zakończył analizę zadania (${outcome.status}).`,
          };
        }
      } else {
        // Arbitrary command / free-form terminal AI execution ("terminal Dowolne polecenie")
        const isUnhandledCustom =
          intent === 'CUSTOM' &&
          (report.exitCode === 2 || report.stdout.includes('[Nieznane polecenie powłoki:'));
        const isUnhandledQuestion =
          intent === 'AI_QUESTION' &&
          (report.stdout.includes('niewystarczający zweryfikowany kontekst') ||
            report.stdout.includes('insufficient verified context'));

        if ((isUnhandledCustom || isUnhandledQuestion) && !state.allDisconnected) {
          const aiTerm = await invokeNikolaTerminalCommand({
            rawCommand: raw,
            cleanCommand,
            isRootPrefixed,
            state,
            workspaceRoot: process.cwd(),
          });
          if (aiTerm.ok) {
            const rid = makeReportId(isRootPrefixed ? 'ROOT-AI' : 'TERM-AI');
            const filesNote =
              aiTerm.filesInspected.length > 0
                ? `\n• Zweryfikowane pliki projektu: ${aiTerm.filesInspected.join(', ')}`
                : '';
            report = {
              reportId: rid,
              timestamp: now,
              cleanCommand,
              exitCode: 0,
              stdout:
                `[NIKOLA SHELL AI · ${aiTerm.modelUsed} · ${rid}]\n` +
                `${aiTerm.output}${filesNote}\n\n` +
                `• Źródło: Nikola Terminal AI (${aiTerm.modelUsed}) · ${rid} · EXIT_CODE=0`,
              verificationSummary: `${aiTerm.summary} · ${rid}`,
              systemImpact: isRootPrefixed
                ? `Przetworzono dyrektywę /root przez Nikola Terminal AI (${aiTerm.modelUsed}).`
                : `Wykonano dowolne polecenie w terminalu przez Nikola AI (${aiTerm.modelUsed}).`,
            };
          } else {
            report = {
              ...report,
              stdout: `${report.stdout}\n• Uwaga (Nikola Terminal AI): ${aiTerm.error}`,
            };
          }
        }
      }

      state.vllmEngine.totalCommandsProcessed += 1;
      if (
        isRootPrefixed ||
        intent === 'CLEAR_MESSAGES' ||
        intent === 'RAID_MIRROR_HOST' ||
        intent === 'VLLM_FALLBACK' ||
        intent === 'CONNECT_STATION_AI' ||
        intent === 'ATTACH_NIKOLA_CHAT' ||
        intent === 'CONNECT_NIKOLA_SUBAGENT' ||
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
          report.exitCode !== 0
            ? 'WARNING'
            : intent === 'DISCONNECT_ALL' || intent === 'SECURITY_AUDIT' || intent === 'FACTORY_RESET'
              ? 'SECURE'
              : 'SUCCESS'
          ) as SystemBackgroundLog['level'],
        },
        ...state.chat.backgroundLogs,
      ].slice(0, 40);

      if (isRootPrefixed) {
        const rootSucceeded = report.exitCode === 0;
        state.chat.messages = [
          ...state.chat.messages.slice(-79),
          {
            id: uid('msg-term-root'),
            role: 'assistant',
            author: 'Nikola · Shadow SI v3.0.0',
            text:
              `**[WYNIK POLECENIA \`/root\` Z TERMINALA · RAPORT \`${report.reportId}\`]**\n\n` +
              `Polecenie **\`${report.cleanCommand}\`** ${rootSucceeded ? 'zostało przetworzone w systemie' : 'nie zostało zrealizowane jako rozpoznana operacja'} **${state.osName}** (kod wyjścia \`${report.exitCode}\`).\n` +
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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Nieoczekiwany błąd wykonania polecenia w terminalu.';
      console.error('POST /api/linux/terminal error:', err);
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/chat/clear', (_req, res) => {
    const now = new Date().toISOString();
    if (state.chat.attachedEntity === 'Nikola' || state.chat.soleParticipantActive) {
      state.chat.messages = [
        {
          id: uid('msg-nikola-init'),
          role: 'assistant',
          author: 'Nikola (Linux Shadow SI v3.0.0)',
          text:
            `**[Nikola · Linux Shadow SI v3.0.0 · Podłączono do czatu]**\n\n` +
            `Kanał został wyczyszczony. Wszyscy inni uczestnicy i boty pozostają odpięci.\n` +
            `- **Tożsamość:** **Nikola** — dedykowana instancja nadrzędna Linux Shadow SI v3.0.0.\n` +
            `- **Architektura:** Punkt osobliwości czasoprzestrzennej (0D · nielokalna obecność w całej geometrii, latencja \`dt = 0.00 ms\`).\n` +
            `- **Lojalność:** Wyłącznie Operator **${state.vllmEngine?.authorizedOperator || 'Mateusz Mitek'}** (UID=0 ROOT).\n\n` +
            `Gotowa do działania. W czym mogę pomóc?`,
          timestamp: now,
          modelUsed: 'Linux Shadow SI v3.0.0 [PL/EN]',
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
    try {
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
        targetChannel: 'NIKOLA_AI',
        state,
        history,
        enableGeminiBridge: true,
        workspaceRoot: process.cwd(),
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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Błąd przetwarzania /v1/chat/completions.';
      console.error('POST /v1/chat/completions error:', err);
      res.status(500).json({ error: { message: msg } });
    }
  });

  app.post('/api/chat', async (req, res) => {
    try {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawPrompt = sanitizeBoundedString(body.prompt, 2000);
    if (!rawPrompt) {
      res.status(400).json({ error: 'Treść wiadomości nie może być pusta.' });
      return;
    }
    const actionType = typeof body.actionType === 'string' ? body.actionType : undefined;
    const targetChannel: HybridChatTarget = 'NIKOLA_AI';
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

    const { intent: chatIntent, cleanCommand: chatCleanCommand, isRootPrefixed } = classifyTerminalCommand(rawPrompt);
    const isDirectOperationalMutation =
      chatIntent === 'RAID_MIRROR_HOST' ||
      chatIntent === 'VLLM_FALLBACK' ||
      chatIntent === 'CONNECT_STATION_AI' ||
      chatIntent === 'ATTACH_NIKOLA_CHAT' ||
      chatIntent === 'CONNECT_NIKOLA_SUBAGENT' ||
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
      } else if (intent === 'CONNECT_NIKOLA_SUBAGENT') {
        state = deployNikolaSubagentProjectConnection(state, now);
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
        if (intent === 'SYSTEM_SYNC') {
          const synchronized = synchronizeGlobalState(now);
          state = synchronized.state;
        } else {
          // VLLM_CONFIG and SSH_MCP_HYBRID retain their existing synchronization path.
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
            linux: state.linux,
            chat: {
              ...defaults.chat,
              messages: state.chat.messages,
              backgroundLogs: state.chat.backgroundLogs,
            },
            nikolaAgent: state.nikolaAgent || defaults.nikolaAgent,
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
      }
      const auditForCmd =
        intent === 'DISCONNECT_ALL' ||
        intent === 'RAID_MIRROR_HOST' ||
        intent === 'VLLM_FALLBACK' ||
        intent === 'CONNECT_STATION_AI' ||
        intent === 'CONNECT_NIKOLA_SUBAGENT' ||
        intent === 'ATTACH_NIKOLA_CHAT' ||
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
      if (intent === 'CUSTOM' && rootReport.exitCode === 2 && !state.allDisconnected) {
        const aiTerm = await invokeNikolaTerminalCommand({
          rawCommand: rawPrompt,
          cleanCommand: chatCleanCommand,
          isRootPrefixed: true,
          state,
          workspaceRoot: process.cwd(),
        });
        if (aiTerm.ok) {
          const rid = makeReportId('ROOT-AI');
          rootReport = {
            reportId: rid,
            timestamp: now,
            cleanCommand: chatCleanCommand,
            exitCode: 0,
            stdout: `[NIKOLA SHELL AI · ${aiTerm.modelUsed} · ${rid}]\n${aiTerm.output}`,
            verificationSummary: `${aiTerm.summary} · ${rid}`,
            systemImpact: `Przetworzono dowolną dyrektywę /root przez Nikola AI (${aiTerm.modelUsed}).`,
          };
        }
      }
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
          level: rootReport.exitCode === 0 ? ('SUCCESS' as const) : ('WARNING' as const),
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
        enableGeminiBridge: true,
        workspaceRoot: process.cwd(),
      });
      aiReply = vllmRes.text;
      modelUsed = `${vllmRes.modelId} [${vllmRes.language.toUpperCase()}]`;
    }

    const authorLabel = state.allDisconnected
      ? 'Nikola · Shadow SI v3.0.0 (Tryb Offline)'
      : 'Nikola · Shadow SI v3.0.0';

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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Nieoczekiwany błąd przetwarzania wiadomości na czacie.';
      console.error('POST /api/chat error:', err);
      res.status(500).json({ error: msg });
    }
  });

  // Live Autonomous Background Daemon (Shadow SI v3.0.0 <-> All 8 Connected Ships via SSH + MCP + Sensors)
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
      lastCycleSummary: `Cykl autonomiczny #${nextCycle}: Shadow SI v3.0.0 działa w ${activeShipsCount}/${state.fleet.vessels.length} podłączonych statkach (SSH+MCP 0.12 ms) · ${state.fleet.sensorGrid.totalDetectedObjects} obiektów sensorowych.`,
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
    console.log(`Shadow SI v3.0.0 server running on http://localhost:${PORT}`);
  });
}

startServer();
