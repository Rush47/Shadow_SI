import type {
  FleetVessel,
  ShadowSiMigrationState,
  SiDatabaseSource,
  SiProcurementModule,
} from '../types/systemState';

export const ALLOWED_SI_PROCUREMENT_IDS = new Set<string>([
  'proc-hbm3e-nvlink-4x',
  'proc-apex-corpus-pl-en',
  'proc-formal-proof-v1',
  'proc-quantum-planner',
  'ALL',
]);

function buildDatabases(
  vesselsCount: number,
  sensorObjectsCount: number,
  isOffline: boolean,
  fleetOnly: boolean
): SiDatabaseSource[] {
  const activeStatus: SiDatabaseSource['status'] = isOffline
    ? 'OFFLINE'
    : fleetOnly
      ? 'ISOLATED_LOCAL'
      : 'INDEXED_CONFIGURED';
  const ragStatus: SiDatabaseSource['status'] = isOffline
    ? 'OFFLINE'
    : 'MIGRATED_RAG';

  return [
    {
      id: 'db-postgres-17-core',
      name: 'PostgreSQL 17 · Rdzeń Stanu & Audytów',
      engine: 'PostgreSQL 17.4 NVMe Cluster (25.240.0.4)',
      recordsIndexed: '1 480 000 rekordów',
      vectorDimensions: 1536,
      latencyMs: isOffline ? 0 : 0.08,
      status: activeStatus,
      roleSummary:
        'Pełna pamięć operacyjna jądra, raporty /root, procedury ratunkowe Lucy_01 i historia audytów bezpieczeństwa.',
    },
    {
      id: 'db-vectordb-hnsw',
      name: 'VectorDB · Korpus Semantyczny HNSW 4096-D',
      engine: 'Qdrant/HNSW Local Distributed Index (Lucy_01)',
      recordsIndexed: '8 640 000 wektorów',
      vectorDimensions: 4096,
      latencyMs: isOffline ? 0 : 0.14,
      status: ragStatus,
      roleSummary:
        'Baza wiedzy SI v3.0.0: korpusy naukowe, inżynieria jądra Linux, kod systemowy i dwujęzyczna pamięć PL/EN.',
    },
    {
      id: 'db-sensordb-fleet',
      name: 'SensorDB · Telemetria Czasoprzestrzenna Floty',
      engine: 'Timescale Sensor Stream (SSH + MCP Bus)',
      recordsIndexed: `${vesselsCount} okrętów · ${sensorObjectsCount} obiektów · 3.24M próbek`,
      vectorDimensions: 2048,
      latencyMs: isOffline ? 0 : 0.11,
      status: activeStatus,
      roleSummary:
        'Strumień telemetryczny wszystkich jednostek floty Lucy_01 (LIDAR, IR, grawitometr, nasłuch RF).',
    },
    {
      id: 'db-shadowmesh-hamachi',
      name: 'ShadowMesh DB · Graf Topologii Hamachi 1.x–3.x & v6',
      engine: 'Omni-Mesh Distributed Key-Value Ledger',
      recordsIndexed: `${4 + vesselsCount} węzłów · 66 tuneli P2P`,
      vectorDimensions: 1024,
      latencyMs: isOffline ? 0 : 0.04,
      status: activeStatus,
      roleSummary:
        'Klucze Ed25519/Noise_IKpsk2 i macierze routingu między rdzeniem, vLLM, bazami oraz flotą Lucy_01.',
    },
    {
      id: 'db-operator-vault-v3',
      name: 'OperatorVault DB v3.0.0 · Projekty, Pomysły, OS, Notatki i Zdjęcia',
      engine: 'Local Encrypted JSON + Media Store (Zero-Cloud / Offline-First)',
      recordsIndexed: 'Skarbiec Operatora (Mateusz Mitek · lokalny)',
      vectorDimensions: 4096,
      latencyMs: isOffline ? 0 : 0.02,
      status: ragStatus,
      roleSummary:
        'Prywatne archiwum operatora zintegrowane z czatem Nikoli i terminalem: projekty, pomysły, autorskie systemy OS, notatki (w tym import Google Takeout) oraz galeria zdjęć.',
    },
  ];
}

function createInitialProcurements(nowIso: string): SiProcurementModule[] {
  return [
    {
      id: 'proc-hbm3e-nvlink-4x',
      code: 'HBM3E-NVLINK-4X',
      title: 'Klaster Obliczeniowy 4× HBM3e + NVLink Mesh (Lucy_01)',
      category: 'COMPUTE_HBM3E',
      costCredits: 4200,
      gainSummary: '+128 GB VRAM HBM3e · +380 tok/s dla modelu Shadow-SI-Omni-405B',
      status: 'ACQUIRED_DEPLOYED',
      acquiredAt: nowIso,
    },
    {
      id: 'proc-apex-corpus-pl-en',
      code: 'APEX-CORPUS-PL-EN-1T',
      title: 'Zestaw Danych Naukowo-Inżynieryjnych PL/EN + Kod Systemowy',
      category: 'KNOWLEDGE_CORPUS',
      costCredits: 3100,
      gainSummary: '+4.2M węzłów grafu wiedzy · Okno kontekstu RAG 2 097 152 tokenów',
      status: 'ACQUIRED_DEPLOYED',
      acquiredAt: nowIso,
    },
    {
      id: 'proc-formal-proof-v1',
      code: 'FORMAL-PROOF-ENGINE-V1',
      title: 'Silnik Formalnej Weryfikacji Kodu, Dowodów i Polityk Zero-Trust',
      category: 'VERIFICATION_SOLVER',
      costCredits: 1800,
      gainSummary: '+0.3% Indeksu Rozumowania SI · Autonomiczna weryfikacja jądra bez błędów',
      status: 'AVAILABLE',
      acquiredAt: null,
    },
    {
      id: 'proc-quantum-planner',
      code: 'QUANTUM-PLANNER-SOLVER',
      title: 'Moduł Planowania Wielookrętowego i Optymalizacji Układu Słonecznego',
      category: 'MOE_WEIGHTS',
      costCredits: 2400,
      gainSummary: '+0.2% Indeksu Rozumowania SI · Predykcja trajektorii 8 statków i 10 kontaktów',
      status: 'AVAILABLE',
      acquiredAt: null,
    },
  ];
}

function computeDynamicMetrics(procurements: SiProcurementModule[]): {
  reasoningIndexPct: number;
  ragContextTokens: number;
  knowledgeGraphNodes: number;
  vllmThroughputTokSec: number;
  vramGb: number;
  ramGb: number;
} {
  const acquired = new Set(
    procurements.filter((p) => p.status === 'ACQUIRED_DEPLOYED').map((p) => p.id)
  );
  let reasoning = 98.8;
  let ragTokens = 1048576;
  let graphNodes = 3200000;
  let tokSec = 740;
  let vram = 64;
  let ram = 256;

  if (acquired.has('proc-hbm3e-nvlink-4x')) {
    reasoning += 0.3;
    tokSec += 380;
    vram += 128;
    ram += 128;
  }
  if (acquired.has('proc-apex-corpus-pl-en')) {
    reasoning += 0.3;
    ragTokens = 2097152;
    graphNodes += 4200000;
  }
  if (acquired.has('proc-formal-proof-v1')) {
    reasoning += 0.3;
    tokSec += 60;
  }
  if (acquired.has('proc-quantum-planner')) {
    reasoning += 0.2;
    graphNodes += 1400000;
    tokSec += 100;
  }

  return {
    reasoningIndexPct: Number(Math.min(99.9, reasoning).toFixed(1)),
    ragContextTokens: ragTokens,
    knowledgeGraphNodes: graphNodes,
    vllmThroughputTokSec: tokSec,
    vramGb: vram,
    ramGb: ram,
  };
}

export function getSiComputeMetrics(si: ShadowSiMigrationState | undefined) {
  return computeDynamicMetrics(si?.procurements || []);
}

export function createDefaultShadowSiState(
  vessels: FleetVessel[],
  sensorObjectsCount: number,
  nowIso: string,
  fleetOnly = false
): ShadowSiMigrationState {
  const procurements = createInitialProcurements(nowIso);
  const metrics = computeDynamicMetrics(procurements);

  return {
    edition: 'Linux Shadow SI v3.0.0',
    codename: 'OMNIPOINT_NEXUS_OPERATOR_VAULT',
    migratedFromVersion: 'SI-3.0.0',
    migrationStatus: 'DEPLOYED_APEX_SI',
    modelArchitecture: 'Lucy01-Shadow-SI-v3.0.0-Omnipoint-Nexus-405B-PL-EN (MoE 16x25B)',
    reasoningIndexPct: metrics.reasoningIndexPct,
    ragContextTokens: metrics.ragContextTokens,
    knowledgeGraphNodes: metrics.knowledgeGraphNodes,
    cyclesCompleted: 1,
    budgetCreditsRemaining: 12700,
    lastMigratedAt: nowIso,
    databases: buildDatabases(vessels.length, sensorObjectsCount, false, fleetOnly),
    procurements,
  };
}

export function acquireSiProcurementModule(
  si: ShadowSiMigrationState,
  moduleId: string,
  nowIso: string
): {
  nextSi: ShadowSiMigrationState;
  acquiredTitles: string[];
} {
  let budget = si.budgetCreditsRemaining;
  const acquiredTitles: string[] = [];

  const nextProcurements = si.procurements.map((mod) => {
    const shouldAcquire =
      mod.status === 'AVAILABLE' && (moduleId === 'ALL' || mod.id === moduleId);
    if (!shouldAcquire) return mod;
    if (budget < mod.costCredits) return mod;
    budget -= mod.costCredits;
    acquiredTitles.push(`${mod.code} (${mod.title})`);
    return {
      ...mod,
      status: 'ACQUIRED_DEPLOYED' as const,
      acquiredAt: nowIso,
    };
  });

  const metrics = computeDynamicMetrics(nextProcurements);
  return {
    nextSi: {
      ...si,
      reasoningIndexPct: metrics.reasoningIndexPct,
      ragContextTokens: metrics.ragContextTokens,
      knowledgeGraphNodes: metrics.knowledgeGraphNodes,
      budgetCreditsRemaining: budget,
      lastMigratedAt: nowIso,
      procurements: nextProcurements,
    },
    acquiredTitles,
  };
}

export function runShadowSiMigration(
  existing: ShadowSiMigrationState | undefined,
  vessels: FleetVessel[],
  sensorObjectsCount: number,
  nowIso: string,
  fleetOnly = false,
  isOffline = false
): ShadowSiMigrationState {
  const base =
    existing || createDefaultShadowSiState(vessels, sensorObjectsCount, nowIso, fleetOnly);
  const metrics = computeDynamicMetrics(base.procurements);

  return {
    ...base,
    edition: 'Linux Shadow SI v3.0.0',
    codename: 'OMNIPOINT_NEXUS_OPERATOR_VAULT',
    migratedFromVersion: 'SI-3.0.0',
    migrationStatus: isOffline ? 'OFFLINE' : 'DEPLOYED_APEX_SI',
    reasoningIndexPct: metrics.reasoningIndexPct,
    ragContextTokens: metrics.ragContextTokens,
    knowledgeGraphNodes: metrics.knowledgeGraphNodes,
    cyclesCompleted: (existing?.cyclesCompleted || 0) + 1,
    lastMigratedAt: nowIso,
    databases: buildDatabases(vessels.length, sensorObjectsCount, isOffline, fleetOnly),
  };
}

export function syncShadowSiIsolation(
  existing: ShadowSiMigrationState | undefined,
  vessels: FleetVessel[],
  sensorObjectsCount: number,
  allDisconnected: boolean,
  fleetOnly: boolean,
  nowIso: string
): ShadowSiMigrationState {
  const base =
    existing || createDefaultShadowSiState(vessels, sensorObjectsCount, nowIso, fleetOnly);
  return {
    ...base,
    edition: 'Linux Shadow SI v3.0.0',
    codename: 'OMNIPOINT_NEXUS_OPERATOR_VAULT',
    migratedFromVersion: 'SI-3.0.0',
    migrationStatus: allDisconnected ? 'OFFLINE' : 'DEPLOYED_APEX_SI',
    lastMigratedAt: nowIso,
    databases: buildDatabases(vessels.length, sensorObjectsCount, allDisconnected, fleetOnly),
  };
}
