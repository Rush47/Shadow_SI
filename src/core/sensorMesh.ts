import type {
  FleetVessel,
  SensorGridState,
  TacticalSensorBand,
  TacticalSensorObject,
  VesselAutonomousAgent,
} from '../types/systemState';

export const ALL_SENSOR_BANDS: TacticalSensorBand[] = [
  'RADAR_LIDAR',
  'SPEKTROMETR_IR',
  'GRAWITOMETR_K',
  'NASŁUCH_RF_MCP',
];

function buildVesselSshMcpLink(
  hostSlug: string,
  orbitDomain: string,
  latencyMs: number,
  nowIso: string
) {
  return {
    status: 'CONNECTED_SSH_MCP' as const,
    sshEndpoint: `ssh://root@${hostSlug}.${orbitDomain}.orbital:22`,
    mcpEndpoint: `mcp+tls://${hostSlug}.internal.mesh:9443`,
    protocol: 'MCP/2.0 + OpenSSH 9.8 Hybrid',
    cipher: 'Ed25519 + ChaCha20-Poly1305',
    latencyMs,
    routedVia: 'Lucy_01 Double-VPN (25.240.0.1)',
    lastHandshakeAt: nowIso,
  };
}

function buildVesselAutonomousAgent(
  tasks: string[],
  nowIso: string
): VesselAutonomousAgent {
  return {
    deployed: true,
    status: 'AUTONOMOUS_ACTIVE',
    agentVersion: 'shadow-agent-v6.0.0',
    bridgeProtocol: 'MCP/2.0 + OpenSSH 9.8',
    cycleCount: 1,
    lastHeartbeatAt: nowIso,
    autonomousTasks: tasks,
  };
}

export function createFullLucyFleetVessels(nowIso: string): FleetVessel[] {
  return [
    {
      id: 'vessel-lucy-01',
      callsign: 'LUCY-01',
      vesselName: 'Lucy_01 — Okręt Flagowy, Ratunkowy i Host Jedynego Silnika vLLM',
      vesselClass: 'OKRĘT_FLAGOWY',
      sector: 'Orbita Niska Ziemi (LEO) — Stała Pozycja Nadzoru',
      planetId: 'earth',
      sensorRangeAu: 0.34,
      activeSensorBands: ['RADAR_LIDAR', 'SPEKTROMETR_IR', 'GRAWITOMETR_K', 'NASŁUCH_RF_MCP'],
      sshMcpLink: buildVesselSshMcpLink('lucy-01', 'leo', 0.12, nowIso),
      autonomousAgent: buildVesselAutonomousAgent(
        ['vllm_watchdog', 'double_vpn_hub', 'fleet_mcp_orchestrator', 'failsafe_guard'],
        nowIso
      ),
      status: 'AKTYWNY_W_MISJI',
      reactorGw: 1680.0,
      shieldPct: 100.0,
      hullPct: 100.0,
      assignedTask:
        'Główny węzeł pojedynczego tunelu Double-VPN (SSH+MCP), host jedynego silnika API vLLM (PL/EN · Mateusz Mitek) oraz koordynator sieci sensorów floty',
      updatedAt: nowIso,
    },
    {
      id: 'vessel-sol-vanguard-01',
      callsign: 'SOL-VANGUARD-01',
      vesselName: 'Krążownik Orbitalny Sol-Vanguard',
      vesselClass: 'KRĄŻOWNIK_ORBITALNY',
      sector: 'Sektor Północny Ziemia–Księżyc',
      planetId: 'earth',
      sensorRangeAu: 0.26,
      activeSensorBands: ['RADAR_LIDAR', 'NASŁUCH_RF_MCP'],
      sshMcpLink: buildVesselSshMcpLink('sol-vanguard-01', 'leo', 0.19, nowIso),
      autonomousAgent: buildVesselAutonomousAgent(
        ['escort_autopilot', 'lidar_auto_sweep', 'ssh_mcp_heartbeat'],
        nowIso
      ),
      status: 'PATROL_ORBITALNY',
      reactorGw: 1220.0,
      shieldPct: 100.0,
      hullPct: 100.0,
      assignedTask:
        'Osłona korytarza orbitalnego Ziemia–Księżyc, bezpośrednia eskorta Lucy_01 oraz aktywny skan LIDAR przestrzeni bliskiej',
      updatedAt: nowIso,
    },
    {
      id: 'vessel-terra-shield-04',
      callsign: 'TERRA-SHIELD-04',
      vesselName: 'Bastion Obrony Orbitalnej Terra-Shield',
      vesselClass: 'KRĄŻOWNIK_ORBITALNY',
      sector: 'Punkt Lagrange’a L1 (Ziemia–Słońce)',
      planetId: 'lagrange-l1',
      sensorRangeAu: 0.36,
      activeSensorBands: ['SPEKTROMETR_IR', 'RADAR_LIDAR', 'NASŁUCH_RF_MCP'],
      sshMcpLink: buildVesselSshMcpLink('terra-shield-04', 'l1', 0.34, nowIso),
      autonomousAgent: buildVesselAutonomousAgent(
        ['planetary_shield_sync', 'l1_solar_watch', 'ssh_mcp_heartbeat'],
        nowIso
      ),
      status: 'GOTOWOŚĆ_BOJOWA',
      reactorGw: 1290.0,
      shieldPct: 100.0,
      hullPct: 100.0,
      assignedTask:
        'Stabilizacja tarczy obrony planetarnej i wczesne ostrzeganie słoneczne/NEO spięte przez SSH+MCP z Lucy_01',
      updatedAt: nowIso,
    },
    {
      id: 'vessel-helios-scout-02',
      callsign: 'HELIOS-SCOUT-02',
      vesselName: 'Korweta Zwiadu Sensorycznego Helios-Scout',
      vesselClass: 'KORWETA_ZWIADOWCZA',
      sector: 'Orbita Wewnętrzna Wenus — Korytarz Słoneczny',
      planetId: 'venus',
      sensorRangeAu: 0.28,
      activeSensorBands: ['SPEKTROMETR_IR', 'GRAWITOMETR_K'],
      sshMcpLink: buildVesselSshMcpLink('helios-scout-02', 'venus', 0.61, nowIso),
      autonomousAgent: buildVesselAutonomousAgent(
        ['neo_vector_tracker', 'ir_thermal_sweep', 'ssh_mcp_heartbeat'],
        nowIso
      ),
      status: 'AKTYWNY_W_MISJI',
      reactorGw: 640.0,
      shieldPct: 100.0,
      hullPct: 100.0,
      assignedTask:
        'Skanowanie termiczne i grawimetryczne wewnętrznego Układu Słonecznego oraz monitorowanie obiektów NEO dla Lucy_01',
      updatedAt: nowIso,
    },
    {
      id: 'vessel-mars-logistyk-12',
      callsign: 'MARS-LOGISTYK-12',
      vesselName: 'Jednostka Zaopatrzeniowa i Radarowa Mars-Logistyk',
      vesselClass: 'PATROL_SEKTOROWY',
      sector: 'Orbita Marsa — Brama Pasa Planetoid',
      planetId: 'mars',
      sensorRangeAu: 0.38,
      activeSensorBands: ['RADAR_LIDAR', 'GRAWITOMETR_K'],
      sshMcpLink: buildVesselSshMcpLink('mars-logistyk-12', 'mars', 0.82, nowIso),
      autonomousAgent: buildVesselAutonomousAgent(
        ['convoy_corridor_guard', 'belt_grav_scan', 'ssh_mcp_heartbeat'],
        nowIso
      ),
      status: 'PATROL_ORBITALNY',
      reactorGw: 810.0,
      shieldPct: 100.0,
      hullPct: 100.0,
      assignedTask:
        'Eskorta konwojów tranzytowych, skan Pasa Głównego i retransmisja odczytów radarowych przez most SSH+MCP',
      updatedAt: nowIso,
    },
    {
      id: 'vessel-europa-relay-07',
      callsign: 'EUROPA-RELAY-07',
      vesselName: 'Jednostka Łączności i Zwiadu Europa-07',
      vesselClass: 'JEDNOSTKA_BADAWCZA',
      sector: 'System Jowisza — Orbita Europy',
      planetId: 'jupiter',
      sensorRangeAu: 0.52,
      activeSensorBands: ['NASŁUCH_RF_MCP', 'SPEKTROMETR_IR', 'GRAWITOMETR_K'],
      sshMcpLink: buildVesselSshMcpLink('europa-relay-07', 'jupiter', 1.24, nowIso),
      autonomousAgent: buildVesselAutonomousAgent(
        ['deep_rf_relay', 'jupiter_telemetry_sync', 'ssh_mcp_heartbeat'],
        nowIso
      ),
      status: 'AKTYWNY_W_MISJI',
      reactorGw: 890.0,
      shieldPct: 100.0,
      hullPct: 100.0,
      assignedTask:
        'Retransmisja telemetrii dalekiego zasięgu i nasłuch RF w układzie Jowisza przez pojedynczy tunel Double-VPN do Lucy_01',
      updatedAt: nowIso,
    },
    {
      id: 'vessel-titan-aegis-09',
      callsign: 'TITAN-AEGIS-09',
      vesselName: 'Fregata Osłony Zewnętrznej Titan-Aegis',
      vesselClass: 'FREGATA_OSŁONY',
      sector: 'System Saturna — Pierścienie i Tytan',
      planetId: 'saturn',
      sensorRangeAu: 0.56,
      activeSensorBands: ['SPEKTROMETR_IR', 'RADAR_LIDAR', 'NASŁUCH_RF_MCP'],
      sshMcpLink: buildVesselSshMcpLink('titan-aegis-09', 'saturn', 1.58, nowIso),
      autonomousAgent: buildVesselAutonomousAgent(
        ['cryo_anomaly_watch', 'saturn_ring_lidar', 'ssh_mcp_heartbeat'],
        nowIso
      ),
      status: 'PATROL_ORBITALNY',
      reactorGw: 940.0,
      shieldPct: 100.0,
      hullPct: 100.0,
      assignedTask:
        'Monitorowanie anomalii kriogenicznych i pasów pierścieni Saturna ze strumieniowaniem MCP w czasie rzeczywistym',
      updatedAt: nowIso,
    },
    {
      id: 'vessel-kuiper-watch-11',
      callsign: 'KUIPER-WATCH-11',
      vesselName: 'Stacja Dalekiego Zwiadu Kuiper-Watch',
      vesselClass: 'JEDNOSTKA_WCZESNEGO_OSTRZEGANIA',
      sector: 'Orbita Neptuna — Granica Pasa Kuipera',
      planetId: 'neptune',
      sensorRangeAu: 0.68,
      activeSensorBands: ['GRAWITOMETR_K', 'NASŁUCH_RF_MCP'],
      sshMcpLink: buildVesselSshMcpLink('kuiper-watch-11', 'neptune', 2.14, nowIso),
      autonomousAgent: buildVesselAutonomousAgent(
        ['kuiper_early_warning', 'deep_space_sig_capture', 'ssh_mcp_heartbeat'],
        nowIso
      ),
      status: 'AKTYWNY_W_MISJI',
      reactorGw: 780.0,
      shieldPct: 100.0,
      hullPct: 100.0,
      assignedTask:
        'Wczesne ostrzeganie dalekiego zasięgu na rubieżach Układu Słonecznego i detekcja sygnałów głębokiej przestrzeni',
      updatedAt: nowIso,
    },
  ];
}

export function connectAllFleetVesselsSshMcp(
  vessels: FleetVessel[],
  nowIso: string
): FleetVessel[] {
  const defaults = createFullLucyFleetVessels(nowIso);
  const defaultIds = new Set(defaults.map((d) => d.id));
  const mergedDefaults = defaults.map((defVessel) => {
    const existing = vessels.find((v) => v.id === defVessel.id);
    const prevAgent = existing?.autonomousAgent;
    return {
      ...defVessel,
      status:
        existing && existing.status !== 'ROZŁĄCZONY' ? existing.status : defVessel.status,
      sshMcpLink: {
        ...defVessel.sshMcpLink,
        status: 'CONNECTED_SSH_MCP' as const,
        lastHandshakeAt: nowIso,
      },
      autonomousAgent: {
        ...(defVessel.autonomousAgent as VesselAutonomousAgent),
        cycleCount: Math.max(1, prevAgent?.cycleCount ?? 1),
        status: prevAgent?.status === 'PAUSED' ? ('PAUSED' as const) : ('AUTONOMOUS_ACTIVE' as const),
        lastHeartbeatAt: nowIso,
      },
      updatedAt: nowIso,
    };
  });

  const customVessels = vessels
    .filter((v) => !defaultIds.has(v.id) && !v.callsign.toLowerCase().includes('echo-2809'))
    .map((custom) => ({
      ...custom,
      status: custom.status === 'ROZŁĄCZONY' ? ('AKTYWNY_W_MISJI' as const) : custom.status,
      sshMcpLink: {
        ...custom.sshMcpLink,
        status: 'CONNECTED_SSH_MCP' as const,
        lastHandshakeAt: nowIso,
      },
      autonomousAgent: custom.autonomousAgent
        ? {
            ...custom.autonomousAgent,
            deployed: true,
            cycleCount: Math.max(1, custom.autonomousAgent.cycleCount ?? 1),
            status:
              custom.autonomousAgent.status === 'PAUSED'
                ? ('PAUSED' as const)
                : ('AUTONOMOUS_ACTIVE' as const),
            lastHeartbeatAt: nowIso,
          }
        : buildVesselAutonomousAgent(['orbital_monitoring', 'stealth_vllm_ram', 'ssh_mcp_heartbeat'], nowIso),
      updatedAt: nowIso,
    }));

  return [...mergedDefaults, ...customVessels];
}

export function deployAutonomousAgentsOnConnectedShips(
  vessels: FleetVessel[],
  nowIso: string
): FleetVessel[] {
  const defaults = createFullLucyFleetVessels(nowIso);
  const defaultIds = new Set(defaults.map((d) => d.id));
  const mergedDefaults = defaults.map((defVessel) => {
    const existing = vessels.find((v) => v.id === defVessel.id);
    const prevCount = existing?.autonomousAgent?.cycleCount ?? 0;
    return {
      ...defVessel,
      status:
        existing && existing.status !== 'ROZŁĄCZONY' ? existing.status : defVessel.status,
      sshMcpLink: {
        ...defVessel.sshMcpLink,
        status: 'CONNECTED_SSH_MCP' as const,
        lastHandshakeAt: nowIso,
      },
      autonomousAgent: {
        ...(defVessel.autonomousAgent as VesselAutonomousAgent),
        deployed: true,
        status: 'AUTONOMOUS_ACTIVE' as const,
        cycleCount: Math.max(1, prevCount),
        lastHeartbeatAt: nowIso,
      },
      updatedAt: nowIso,
    };
  });

  const customVessels = vessels
    .filter((v) => !defaultIds.has(v.id) && !v.callsign.toLowerCase().includes('echo-2809'))
    .map((custom) => ({
      ...custom,
      status: custom.status === 'ROZŁĄCZONY' ? ('AKTYWNY_W_MISJI' as const) : custom.status,
      sshMcpLink: {
        ...custom.sshMcpLink,
        status: 'CONNECTED_SSH_MCP' as const,
        lastHandshakeAt: nowIso,
      },
      autonomousAgent: {
        ...(custom.autonomousAgent ||
          buildVesselAutonomousAgent(['orbital_monitoring', 'stealth_vllm_ram', 'ssh_mcp_heartbeat'], nowIso)),
        deployed: true,
        status: 'AUTONOMOUS_ACTIVE' as const,
        cycleCount: Math.max(1, custom.autonomousAgent?.cycleCount ?? 0),
        lastHeartbeatAt: nowIso,
      },
      updatedAt: nowIso,
    }));

  return [...mergedDefaults, ...customVessels];
}

export function tickAutonomousAgentsOnShips(
  vessels: FleetVessel[],
  nowIso: string
): FleetVessel[] {
  return vessels.map((v) => {
    if (!v.autonomousAgent || v.autonomousAgent.status !== 'AUTONOMOUS_ACTIVE') {
      return v;
    }
    if (v.sshMcpLink?.status !== 'CONNECTED_SSH_MCP') {
      return v;
    }
    return {
      ...v,
      autonomousAgent: {
        ...v.autonomousAgent,
        cycleCount: v.autonomousAgent.cycleCount + 1,
        lastHeartbeatAt: nowIso,
      },
    };
  });
}

export function pauseAutonomousAgentsOnShips(
  vessels: FleetVessel[],
  nowIso: string
): FleetVessel[] {
  return vessels.map((v) => ({
    ...v,
    autonomousAgent: v.autonomousAgent
      ? {
          ...v.autonomousAgent,
          status: 'PAUSED',
          lastHeartbeatAt: nowIso,
        }
      : v.autonomousAgent,
  }));
}

export function disconnectAllFleetVesselsSshMcp(
  vessels: FleetVessel[],
  nowIso: string
): FleetVessel[] {
  return vessels.map((v) => ({
    ...v,
    status: 'ROZŁĄCZONY',
    reactorGw: 0,
    sshMcpLink: {
      ...(v.sshMcpLink || buildVesselSshMcpLink(v.callsign.toLowerCase(), 'sol', 0, nowIso)),
      status: 'DISCONNECTED',
      latencyMs: 0,
    },
    autonomousAgent: v.autonomousAgent
      ? {
          ...v.autonomousAgent,
          status: 'OFFLINE',
          lastHeartbeatAt: nowIso,
        }
      : v.autonomousAgent,
    assignedTask: 'Łącze orbitalne SSH+MCP oraz telemetria rozłączone (tryb offline).',
    updatedAt: nowIso,
  }));
}

export function countConnectedSshMcpVessels(vessels: FleetVessel[]): number {
  return vessels.filter((v) => v.sshMcpLink?.status === 'CONNECTED_SSH_MCP').length;
}

export function countActiveAutonomousShips(vessels: FleetVessel[]): number {
  return vessels.filter(
    (v) =>
      v.sshMcpLink?.status === 'CONNECTED_SSH_MCP' &&
      v.autonomousAgent?.deployed &&
      v.autonomousAgent?.status === 'AUTONOMOUS_ACTIVE'
  ).length;
}

export function createDefaultSensorObjects(nowIso: string): TacticalSensorObject[] {
  return [
    {
      id: 'obj-iss-orbita-01',
      callsign: 'ISS-ORBITA-01',
      name: 'Stacja Orbitalna LEO-01',
      category: 'STACJA_ORBITALNA',
      planetId: 'earth',
      sector: 'Ziemia · Orbita Niska (LEO)',
      detectedByVesselId: 'vessel-lucy-01',
      detectedByCallsign: 'LUCY-01',
      sensorBand: 'RADAR_LIDAR',
      distanceAu: 0.002,
      signalStrengthPct: 99.4,
      classification: 'PRZYJAZNY',
      telemetryNote: 'Stabilna trajektoria LEO 418 km; transponder zsynchronizowany przez kanał SSH+MCP Lucy_01.',
      angleOffsetRad: -1.35,
      orbitOffsetPx: 28,
      lastSweepAt: nowIso,
    },
    {
      id: 'obj-luna-gateway-03',
      callsign: 'LUNA-GW-03',
      name: 'Węzeł Księżycowy Luna-Gateway',
      category: 'BAZA_KSIĘŻYCOWA',
      planetId: 'earth',
      sector: 'Ziemia–Księżyc · Orbita NRHO',
      detectedByVesselId: 'vessel-sol-vanguard-01',
      detectedByCallsign: 'SOL-VANGUARD-01',
      sensorBand: 'NASŁUCH_RF_MCP',
      distanceAu: 0.003,
      signalStrengthPct: 98.1,
      classification: 'PRZYJAZNY',
      telemetryNote: 'Aktywny przekaźnik księżycowy w zasięgu eskorty Sol-Vanguard-01; czysty profil RF.',
      angleOffsetRad: 1.82,
      orbitOffsetPx: 30,
      lastSweepAt: nowIso,
    },
    {
      id: 'obj-soho-l1-probe',
      callsign: 'SOHO-L1',
      name: 'Sonda Koronograficzna L1',
      category: 'SONDA_SŁONECZNA',
      planetId: 'lagrange-l1',
      sector: 'Punkt Lagrange’a L1',
      detectedByVesselId: 'vessel-terra-shield-04',
      detectedByCallsign: 'TERRA-SHIELD-04',
      sensorBand: 'SPEKTROMETR_IR',
      distanceAu: 0.011,
      signalStrengthPct: 96.8,
      classification: 'PRZYJAZNY',
      telemetryNote: 'Dane modelowane wiatru słonecznego i rozbłysków klasy M przesyłane do stanu Shadow SI v2.0.0.',
      angleOffsetRad: -2.25,
      orbitOffsetPx: 24,
      lastSweepAt: nowIso,
    },
    {
      id: 'obj-venus-thermal-04',
      callsign: 'VENUS-IR-04',
      name: 'Boja Termiczna Wenus-04',
      category: 'BOJA_NAWIGACYJNA',
      planetId: 'venus',
      sector: 'Orbita Wenus · Pas Wewnętrzny',
      detectedByVesselId: 'vessel-helios-scout-02',
      detectedByCallsign: 'HELIOS-SCOUT-02',
      sensorBand: 'SPEKTROMETR_IR',
      distanceAu: 0.018,
      signalStrengthPct: 94.5,
      classification: 'NEUTRALNY',
      telemetryNote: 'Boja referencyjna atmosfery Wenus; stały odczyt w podczerwieni w zasięgu Helios-Scout-02.',
      angleOffsetRad: 2.35,
      orbitOffsetPx: 24,
      lastSweepAt: nowIso,
    },
    {
      id: 'obj-apophis-neo-99',
      callsign: 'NEO-99942',
      name: 'Obiekt Bliski Ziemi (NEO-99942)',
      category: 'OBIEKT_NEO',
      planetId: 'mercury',
      sector: 'Korytarz Wewnętrzny Merkury–Wenus',
      detectedByVesselId: 'vessel-helios-scout-02',
      detectedByCallsign: 'HELIOS-SCOUT-02',
      sensorBand: 'RADAR_LIDAR',
      distanceAu: 0.084,
      signalStrengthPct: 91.2,
      classification: 'MONITOROWANY',
      telemetryNote: 'Ciągłe śledzenie wektora orbitalnego LIDAR; zero ryzyka kolizji z Ziemią (margines > 140 000 km).',
      angleOffsetRad: -0.95,
      orbitOffsetPx: 22,
      lastSweepAt: nowIso,
    },
    {
      id: 'obj-phobos-beacon-02',
      callsign: 'PHOBOS-BCN',
      name: 'Boja Nawigacyjna Fobos-02',
      category: 'BOJA_NAWIGACYJNA',
      planetId: 'mars',
      sector: 'Orbita Marsa · Fobos',
      detectedByVesselId: 'vessel-mars-logistyk-12',
      detectedByCallsign: 'MARS-LOGISTYK-12',
      sensorBand: 'RADAR_LIDAR',
      distanceAu: 0.006,
      signalStrengthPct: 97.6,
      classification: 'PRZYJAZNY',
      telemetryNote: 'Znacznik podejścia dla konwojów Mars-Logistyk-12, podpięty do szyny MCP.',
      angleOffsetRad: -0.95,
      orbitOffsetPx: 25,
      lastSweepAt: nowIso,
    },
    {
      id: 'obj-ceres-drift-447',
      callsign: 'CERES-447',
      name: 'Fragment Pasa Planetoid Ceres-447',
      category: 'ASTEROIDA_PAS',
      planetId: 'mars',
      sector: 'Pas Główny Planetoid (Mars–Jowisz)',
      detectedByVesselId: 'vessel-mars-logistyk-12',
      detectedByCallsign: 'MARS-LOGISTYK-12',
      sensorBand: 'GRAWITOMETR_K',
      distanceAu: 0.142,
      signalStrengthPct: 88.9,
      classification: 'MONITOROWANY',
      telemetryNote: 'Obiekt metaliczny średnicy 420 m monitorowany grawitometrycznie w zasięgu Mars-Logistyk-12.',
      angleOffsetRad: 1.45,
      orbitOffsetPx: 34,
      lastSweepAt: nowIso,
    },
    {
      id: 'obj-ganimede-relay-05',
      callsign: 'GANIMEDE-05',
      name: 'Przekaźnik Orbitalny Ganimedes-05',
      category: 'PRZEKAŹNIK_ORBITALNY',
      planetId: 'jupiter',
      sector: 'Układ Jowisza · Ganimedes',
      detectedByVesselId: 'vessel-europa-relay-07',
      detectedByCallsign: 'EUROPA-RELAY-07',
      sensorBand: 'NASŁUCH_RF_MCP',
      distanceAu: 0.015,
      signalStrengthPct: 95.3,
      classification: 'PRZYJAZNY',
      telemetryNote: 'Wzmacniacz wiązki dalekiego zasięgu dla Europa-Relay-07 i głównego mostu SSH+MCP.',
      angleOffsetRad: 1.55,
      orbitOffsetPx: 28,
      lastSweepAt: nowIso,
    },
    {
      id: 'obj-enceladus-plume-08',
      callsign: 'ENCELADUS-08',
      name: 'Anomalia Kriogeniczna Enceladusa',
      category: 'ANOMALIA_KRIO',
      planetId: 'saturn',
      sector: 'Układ Saturna · Pierścień E',
      detectedByVesselId: 'vessel-titan-aegis-09',
      detectedByCallsign: 'TITAN-AEGIS-09',
      sensorBand: 'SPEKTROMETR_IR',
      distanceAu: 0.022,
      signalStrengthPct: 92.7,
      classification: 'MONITOROWANY',
      telemetryNote: 'Aktywny pióropusz lodowy rejestrowany w pasmach IR przez fregatę Titan-Aegis-09.',
      angleOffsetRad: -1.15,
      orbitOffsetPx: 28,
      lastSweepAt: nowIso,
    },
    {
      id: 'obj-triton-echo-19',
      callsign: 'TRITON-SIG-19',
      name: 'Sygnał Głębokiej Przestrzeni Tryton-19',
      category: 'SYGNAŁ_GŁĘBOKI',
      planetId: 'neptune',
      sector: 'Orbita Neptuna · Pas Kuipera',
      detectedByVesselId: 'vessel-kuiper-watch-11',
      detectedByCallsign: 'KUIPER-WATCH-11',
      sensorBand: 'GRAWITOMETR_K',
      distanceAu: 0.046,
      signalStrengthPct: 86.4,
      classification: 'MONITOROWANY',
      telemetryNote: 'Słaby obiekt transneptunowy wykryty przez grawitometr Kuiper-Watch-11 i przesłany przez MCP.',
      angleOffsetRad: 1.25,
      orbitOffsetPx: 26,
      lastSweepAt: nowIso,
    },
  ];
}

export function createDefaultSensorGrid(nowIso: string): SensorGridState {
  const vessels = createFullLucyFleetVessels(nowIso);
  const objects = createDefaultSensorObjects(nowIso);
  const avgRange =
    vessels.reduce((sum, v) => sum + v.sensorRangeAu, 0) / Math.max(1, vessels.length);

  return {
    bridgeStatus: 'CONNECTED_SSH_MCP',
    sshSensorChannel: 'ssh://root@lucy-01.leo.orbital:22/sensor-bus',
    mcpSensorStream: 'mcp+tls://lucy-01.internal.mesh:9443/tactical-sensors',
    activeBands: [...ALL_SENSOR_BANDS],
    sweepCount: 1,
    lastSweepAt: nowIso,
    coverageRadiusAvgAu: Number(avgRange.toFixed(2)),
    totalDetectedObjects: objects.length,
    objects,
  };
}

export function runSshMcpSensorSweep(
  grid: SensorGridState,
  vessels: FleetVessel[],
  nowIso: string,
  allDisconnected: boolean
): SensorGridState {
  if (allDisconnected) {
    return {
      ...grid,
      bridgeStatus: 'DISCONNECTED',
      lastSweepAt: nowIso,
    };
  }

  const nextSweep = grid.sweepCount + 1;
  const activeVesselIds = new Set(
    vessels.filter((v) => v.status !== 'ROZŁĄCZONY').map((v) => v.id)
  );
  const avgRange =
    vessels.reduce((sum, v) => sum + (v.sensorRangeAu || 0.3), 0) / Math.max(1, vessels.length);

  const updatedObjects = grid.objects.map((obj, idx) => {
    const isTracked = activeVesselIds.has(obj.detectedByVesselId);
    const wave = Math.sin(nextSweep * 0.8 + idx * 1.15);
    const nextSignal = isTracked
      ? Math.min(99.9, Math.max(82.0, Number((obj.signalStrengthPct + wave * 0.4).toFixed(1))))
      : 0;
    return {
      ...obj,
      signalStrengthPct: nextSignal,
      lastSweepAt: nowIso,
    };
  });

  return {
    ...grid,
    bridgeStatus: 'CONNECTED_SSH_MCP',
    sweepCount: nextSweep,
    lastSweepAt: nowIso,
    coverageRadiusAvgAu: Number(avgRange.toFixed(2)),
    totalDetectedObjects: updatedObjects.length,
    objects: updatedObjects,
  };
}

export function getObjectsInPlanetSector(
  grid: SensorGridState | undefined,
  planetId: string
): TacticalSensorObject[] {
  if (!grid) return [];
  return grid.objects.filter((o) => o.planetId === planetId);
}

export function getObjectsByVessel(
  grid: SensorGridState | undefined,
  vesselId: string
): TacticalSensorObject[] {
  if (!grid) return [];
  return grid.objects.filter((o) => o.detectedByVesselId === vesselId);
}
