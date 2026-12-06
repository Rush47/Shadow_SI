import type {
  DeployedSystemAsset,
  EchoSpacetimeSystemState,
  FleetVessel,
  TacticalSensorObject,
} from '../types/echoLinux';
import { redeployMeshHamachiInfrastructure, syncMeshWithIsolationMode } from './meshHamachi';
import { applyNetworkIsolationMode } from './networkIsolation';
import { countActiveAutonomousShips } from './sensorMesh';
import { runShadowSiMigration } from './shadowSiMigration';

function normDeployText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ą/g, 'a')
    .replace(/ć/g, 'c')
    .replace(/ę/g, 'e')
    .replace(/ł/g, 'l')
    .replace(/ń/g, 'n')
    .replace(/ó/g, 'o')
    .replace(/ś/g, 's')
    .replace(/[źż]/g, 'z');
}

export interface ParsedEntityDeployment {
  name: string;
  callsign: string;
  slug: string;
  assetType: DeployedSystemAsset['assetType'];
  sector: string;
  planetId: string;
  stealthMode: boolean;
  autonomousNoCrew: boolean;
  hyperdriveType: string | null;
  binaryHyperspaceInstant: boolean;
  vllmEmbeddedRamSpec: string | null;
  sshMcpLinked: boolean;
  capabilities: string[];
  reactorGw: number;
  sensorRangeAu: number;
}

export function isEntityCreationDirective(cleanCommand: string): boolean {
  const norm = normDeployText(cleanCommand.trim());
  if (!norm) return false;

  // Exclude non-entity system/software creation directives handled by their own intents
  const isNonEntitySysDirective =
    /(procedury bezpiecze|skrypty ratunkow|migracj.*baz danych|wersje v6\.0\.0|linux shadow si v1\.0\.0|aplikacj.*mesh|wielowersyjn.*hamachi)/.test(
      norm
    );
  const isPureVllmEngineSetup =
    /\bvllm\b/.test(norm) &&
    /jedyny silnik api|hostowany na lucy_01/.test(norm) &&
    !/(stacj|station|satelit|sond|okret|baz[aeey]|nazwij|o nazwie|hipernaped|hiperprzestrze|ukryc)/.test(norm);

  if (isNonEntitySysDirective || isPureVllmEngineSetup) return false;

  const hasDeployVerb =
    /\b(stworz|zbuduj|utworz|wystrzel|powolaj|rozmiesc|postaw|materializuj|zmaterializuj|deploy|create|build|launch|spawn)\b/.test(
      norm
    );
  const hasEntityNoun =
    /\b(stacj[aeeyio]?|station|satelit[aeeyio]?|satellite|sond[aeeyio]?|probe|przekaznik|okret|statek kosmiczn|baza orbitaln|baz[aeey] kosmiczn|orbital_station)\b/.test(
      norm
    );
  const hasExplicitNaming =
    /(nazwij\s+(?:j[aą]|go|je|ta|stacj[aeey])?\s*[:=-]?\s*[a-z0-9_-]{2,}|o\s+nazwie\s+[:=-]?\s*[a-z0-9_-]{2,}|\bnamed\s+[:=-]?\s*[a-z0-9_-]{2,})/.test(
      norm
    );

  return (hasDeployVerb && (hasEntityNoun || hasExplicitNaming)) || (hasExplicitNaming && hasEntityNoun);
}

function extractEntityName(rawClean: string, assetType: DeployedSystemAsset['assetType']): string {
  const explicitMatch = rawClean.match(
    /(?:nazwij(?:\s+(?:ją|ja|go|je|stację|stacje|jednostkę|jednostke))?|o\s+nazwie|named)\s*[:=-]?\s*["'`]?([A-Za-z0-9][A-Za-z0-9_.-]{1,36})["'`]?/i
  );
  if (explicitMatch?.[1]) {
    return explicitMatch[1].replace(/[.,;!?]+$/, '');
  }

  const quotedMatch = rawClean.match(/["'`]([A-Za-z0-9][A-Za-z0-9_ -]{2,36})["'`]/);
  if (quotedMatch?.[1]) {
    return quotedMatch[1].trim().replace(/\s+/g, '_');
  }

  if (/\borbital[_\s-]?station\b/i.test(rawClean)) return 'Orbital_station';
  if (assetType === 'SATELITA') return 'Recon_Satellite_01';
  if (assetType === 'OKRĘT') return 'Shadow_Vanguard_01';
  return 'Orbital_station';
}

export function parseDeployEntityDirective(rawCommand: string): ParsedEntityDeployment {
  const cleanCommand = rawCommand.trim().toLowerCase().startsWith('/root')
    ? rawCommand.trim().slice(5).trim()
    : rawCommand.trim();
  const norm = normDeployText(cleanCommand);

  let assetType: DeployedSystemAsset['assetType'] = 'STACJA_ORBITALNA';
  if (/\b(satelit|sond|probe)\b/.test(norm)) {
    assetType = 'SATELITA';
  } else if (/\b(okret|korwet|fregat|krazownik|statek)\b/.test(norm) && !/\bstacj|station\b/.test(norm)) {
    assetType = 'OKRĘT';
  } else if (/\b(wezel|node)\b/.test(norm) && !/\bstacj|station\b/.test(norm)) {
    assetType = 'WĘZEŁ_SI';
  }

  const name = extractEntityName(cleanCommand, assetType);
  const callsign = name.toUpperCase().replace(/[^A-Z0-9_-]+/g, '_');
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'orbital-station';

  const stealthMode = /(ukryc|stealth|niewidzial|maskow|kamufl|low-rcs|cloak)/.test(norm);
  const autonomousNoCrew = /(bez personelu|bezzalog|zautomatyz|autonomous|unmanned|no crew|zero zalog)/.test(norm);
  const binaryHyperspaceInstant =
    /(binarn\w*\s+hiperprzestrze|hipernaped\w*\s+binarn|binarn\w*\s+hipernaped|od\s*razu|instant|natychmiast)/.test(norm);
  const hasHyperdrive = binaryHyperspaceInstant || /(hipernaped|hyperdrive|hiperprzestrze)/.test(norm);
  const hyperdriveType = binaryHyperspaceInstant
    ? 'Hipernapęd Binarny (Binarna Hiperprzestrzeń — materializacja natychmiastowa t=0)'
    : hasHyperdrive
      ? 'Napęd Nadprzestrzenny Taktyczny'
      : null;

  const hasVllmSpec = /\bvllm\b|wbudowan\w*\s+w\s+ram|serwer\w*\s+vllm|najlepsz\w*\s+model/.test(norm);
  const vllmEmbeddedRamSpec = hasVllmSpec
    ? 'Fizyczny Serwer vLLM · 512 GB ECC RAM (mlockall wbudowany w RAM) + 4× HBM3e NVLink (192 GB VRAM) · Lucy01-Shadow-SI-v1.0.0-Omni-405B-PL-EN @ 1480 tok/s'
    : null;

  const sshMcpLinked = /\bssh\b|\bmcp\b|hybryd|podlacz/.test(norm) || true;

  let sector = 'Orbita Monitoringu Planetarnego Ziemi (LEO Stealth Plane · 720 km)';
  let planetId = 'earth';
  if (/l1|lagrange/.test(norm)) {
    sector = 'Punkt Lagrange’a L1 (Monitorowanie Słoneczno-Planetarne)';
    planetId = 'lagrange-l1';
  } else if (/mars/.test(norm)) {
    sector = 'Orbita Monitoringu Marsa';
    planetId = 'mars';
  } else if (/jowisz|jupiter|europ/.test(norm)) {
    sector = 'Orbita Monitoringu Systemu Jowisza';
    planetId = 'jupiter';
  } else if (/saturn|tytan|titan/.test(norm)) {
    sector = 'Orbita Monitoringu Saturna';
    planetId = 'saturn';
  } else if (/neptun|kuiper/.test(norm)) {
    sector = 'Rubież Neptuńsko-Kuiperowska';
    planetId = 'neptune';
  } else if (/wenus|venus/.test(norm)) {
    sector = 'Orbita Monitoringu Wenus';
    planetId = 'venus';
  }

  const capabilities: string[] = [];
  if (/(monitoring|planetar|nadzor|obserw|lidar|radar)/.test(norm)) {
    capabilities.push('Globalny Monitoring Planetarny 360° (LIDAR + IR + Grawitometr + RF)');
  }
  if (stealthMode) {
    capabilities.push('Pełne Ukrycie Sygnatury (Low-RCS Obsidian Stealth + Chłodzenie Krio-Zero)');
  }
  if (autonomousNoCrew) {
    capabilities.push('100% Zautomatyzowana · Bez Personelu (0 członków załogi)');
  }
  if (hyperdriveType) {
    capabilities.push('Hipernapęd Binarny — skok i materializacja przez Binarną Hiperprzestrzeń');
  }
  if (vllmEmbeddedRamSpec) {
    capabilities.push('Fizyczny Serwer vLLM z modelem wbudowanym bezpośrednio w RAM (mlockall)');
  }
  if (sshMcpLinked) {
    capabilities.push('Podłączenie Hybrydowe SSH + MCP + ShadowMesh (25.240.0.x)');
  }

  return {
    name,
    callsign,
    slug,
    assetType,
    sector,
    planetId,
    stealthMode,
    autonomousNoCrew,
    hyperdriveType,
    binaryHyperspaceInstant,
    vllmEmbeddedRamSpec,
    sshMcpLinked,
    capabilities,
    reactorGw: assetType === 'STACJA_ORBITALNA' ? 2450.0 : 980.0,
    sensorRangeAu: assetType === 'STACJA_ORBITALNA' ? 1.25 : 0.65,
  };
}

export function deployCustomEntityIntoState(
  state: EchoSpacetimeSystemState,
  rawCommand: string,
  nowIso: string
): {
  nextState: EchoSpacetimeSystemState;
  asset: DeployedSystemAsset;
  alreadyExisted: boolean;
} {
  const parsed = parseDeployEntityDirective(rawCommand);
  const assetId = `asset-${parsed.slug}`;
  const vesselId = `vessel-custom-${parsed.slug}`;
  const sensorObjectId = `obj-custom-${parsed.slug}`;

  const prevAssets = [...(state.deployedAssets || [])];
  const existingIdx = prevAssets.findIndex(
    (a) => a.id === assetId || a.name.toLowerCase() === parsed.name.toLowerCase()
  );

  // Reserve octets .18+ cleanly for custom deployments
  const usedOctets = new Set(
    prevAssets.map((a) => Number(a.meshHamachiIp.split('.').pop() || '0')).filter((n) => n >= 18)
  );
  let octet = 18;
  if (existingIdx >= 0) {
    octet = Number(prevAssets[existingIdx].meshHamachiIp.split('.').pop() || '18') || 18;
  } else {
    while (usedOctets.has(octet) && octet < 250) octet += 1;
  }

  const meshHamachiIp = `25.240.0.${octet}`;
  const sshEndpoint = `ssh://root@${parsed.slug}.leo.orbital:22`;
  const mcpEndpoint = `mcp+tls://${parsed.slug}.internal.mesh:9443`;

  const asset: DeployedSystemAsset = {
    id: assetId,
    callsign: parsed.callsign,
    name: parsed.name,
    assetType: parsed.assetType,
    sector: parsed.sector,
    planetId: parsed.planetId,
    stealthMode: parsed.stealthMode,
    autonomousNoCrew: parsed.autonomousNoCrew,
    hyperdriveType: parsed.hyperdriveType,
    binaryHyperspaceInstant: parsed.binaryHyperspaceInstant,
    vllmEmbeddedRamSpec: parsed.vllmEmbeddedRamSpec,
    sshMcpLinked: parsed.sshMcpLinked,
    meshHamachiIp,
    sshEndpoint,
    mcpEndpoint,
    vesselId,
    sensorObjectId,
    reactorGw: parsed.reactorGw,
    status: state.allDisconnected
      ? 'OFFLINE'
      : parsed.stealthMode
        ? 'AKTYWNA_W_UKRYCIU'
        : 'AKTYWNY_W_MISJI',
    createdAt: existingIdx >= 0 ? prevAssets[existingIdx].createdAt : nowIso,
    createdByCommand: rawCommand.trim(),
    capabilities: parsed.capabilities,
  };

  if (existingIdx >= 0) {
    prevAssets[existingIdx] = asset;
  } else {
    prevAssets.push(asset);
  }

  const customVessel: FleetVessel = {
    id: vesselId,
    callsign: parsed.name,
    vesselName: `${parsed.name} — ${parsed.stealthMode ? 'Stealth Stacja Monitoringu Planetarnego' : 'Jednostka Orbitalna'} (${parsed.autonomousNoCrew ? '0 załogi · Auto' : 'Aktywna'})`,
    vesselClass: parsed.stealthMode ? 'STACJA_STEALTH_MONITORING_VLLM' : 'STACJA_ORBITALNA',
    sector: parsed.sector,
    planetId: parsed.planetId,
    sensorRangeAu: parsed.sensorRangeAu,
    activeSensorBands: ['RADAR_LIDAR', 'SPEKTROMETR_IR', 'GRAWITOMETR_K', 'NASŁUCH_RF_MCP'],
    sshMcpLink: {
      status: state.allDisconnected ? 'DISCONNECTED' : 'CONNECTED_SSH_MCP',
      sshEndpoint,
      mcpEndpoint,
      protocol: 'MCP/2.0 + OpenSSH 9.8 Hybrid + Binary-Hyperspace Quantum Bus',
      cipher: 'Ed25519 + ChaCha20-Poly1305 + TLS 1.3',
      latencyMs: state.allDisconnected ? 0 : 0.06,
      routedVia: `Lucy_01 Double-VPN Hub (${meshHamachiIp})`,
      lastHandshakeAt: nowIso,
    },
    autonomousAgent: {
      deployed: true,
      status: state.allDisconnected ? 'OFFLINE' : 'AUTONOMOUS_ACTIVE',
      agentVersion: 'shadow-station-auto-v1.0',
      bridgeProtocol: 'MCP/2.0 + OpenSSH 9.8',
      cycleCount: 1,
      lastHeartbeatAt: nowIso,
      autonomousTasks: [
        'stealth_planetary_monitoring',
        'embedded_ram_vllm_server',
        'binary_hyperdrive_standby',
        'ssh_mcp_hybrid_telemetry',
      ],
    },
    status: state.allDisconnected ? 'ROZŁĄCZONY' : 'AKTYWNY_W_MISJI',
    reactorGw: parsed.reactorGw,
    shieldPct: 100.0,
    hullPct: 100.0,
    assignedTask:
      `${parsed.stealthMode ? '[UKRYCIE STEALTH · ZERO SYGNATURY] ' : ''}` +
      `${parsed.autonomousNoCrew ? '100% zautomatyzowana (bez personelu). ' : ''}` +
      `${parsed.vllmEmbeddedRamSpec ? 'Wbudowany w RAM fizyczny serwer vLLM (:8000). ' : ''}` +
      `${parsed.hyperdriveType ? 'Hipernapęd binarny gotowy. ' : ''}` +
      'Ciągły monitoring planetarny po hybrydzie SSH + MCP.',
    updatedAt: nowIso,
  };

  const customSensorObject: TacticalSensorObject = {
    id: sensorObjectId,
    callsign: parsed.name,
    name: `${parsed.name} (Stacja Stealth Monitoringu Planetarnego)`,
    category: 'STACJA_ORBITALNA',
    planetId: parsed.planetId,
    sector: parsed.sector,
    detectedByVesselId: 'vessel-lucy-01',
    detectedByCallsign: 'LUCY-01',
    sensorBand: 'NASŁUCH_RF_MCP',
    distanceAu: 0.001,
    signalStrengthPct: 99.9,
    classification: 'PRZYJAZNY',
    telemetryNote:
      `Zmaterializowana przez Binarną Hiperprzestrzeń (${nowIso}). Zautomatyzowana bez personelu, maskowanie niskiego RCS, fizyczny serwer vLLM w RAM, SSH+MCP (${meshHamachiIp}).`,
    angleOffsetRad: 0.65 + prevAssets.length * 0.45,
    orbitOffsetPx: 34,
    lastSweepAt: nowIso,
  };

  const nextVessels = [
    ...state.fleet.vessels.filter((v) => v.id !== vesselId),
    customVessel,
  ];
  const prevObjects = state.fleet.sensorGrid?.objects || [];
  const nextObjects = [
    ...prevObjects.filter((o) => o.id !== sensorObjectId),
    customSensorObject,
  ];

  const combinedReactorGw = nextVessels.reduce((sum, v) => sum + v.reactorGw, 0);

  let nextState: EchoSpacetimeSystemState = {
    ...state,
    allDisconnected: state.allDisconnected,
    deployedAssets: prevAssets,
    lastSynchronizedAt: nowIso,
    autonomousBackground: {
      ...state.autonomousBackground,
      deployedShipsCount: countActiveAutonomousShips(nextVessels),
      totalShipsCount: nextVessels.length,
      shipCallsigns: nextVessels.map((v) => v.callsign),
    },
    fleet: {
      ...state.fleet,
      totalVessels: nextVessels.length,
      combinedReactorGw,
      lastFleetOrder: `Zmaterializowano i podłączono ${parsed.name} (${meshHamachiIp}) przez Binarną Hiperprzestrzeń i hybrydę SSH+MCP.`,
      updatedAt: nowIso,
      vessels: nextVessels,
      sensorGrid: {
        ...state.fleet.sensorGrid,
        totalDetectedObjects: nextObjects.length,
        sweepCount: (state.fleet.sensorGrid?.sweepCount ?? 1) + 1,
        lastSweepAt: nowIso,
        objects: nextObjects,
      },
    },
    unityEngine: {
      ...state.unityEngine,
      activeECSBatchCount: Math.max(33600, (state.unityEngine?.activeECSBatchCount ?? 32400) + 1200),
    },
  };

  // Reconcile isolation nodes + Mesh/Hamachi peers + Shadow SI DB records
  const isoMode = nextState.allDisconnected
    ? 'OFFLINE_EXTERNAL_CUT'
    : nextState.networkIsolation?.mode || 'STANDARD_DOUBLE_VPN';
  if (!nextState.allDisconnected && nextState.networkIsolation) {
    nextState = applyNetworkIsolationMode(nextState, isoMode, nowIso);
    // Preserve custom asset status after isolation pass
    nextState.deployedAssets = prevAssets;
  }

  if (nextState.meshHamachi) {
    nextState.meshHamachi = nextState.allDisconnected
      ? syncMeshWithIsolationMode(nextState.meshHamachi, nextState.fleet.vessels, 'OFFLINE_EXTERNAL_CUT', true, nowIso)
      : redeployMeshHamachiInfrastructure(
          nextState.meshHamachi,
          nextState.fleet.vessels,
          nowIso,
          Boolean(nextState.networkIsolation?.fleetOnlyModeActive)
        );
  }

  if (nextState.shadowSi) {
    nextState.shadowSi = runShadowSiMigration(
      nextState.shadowSi,
      nextState.fleet.vessels,
      nextState.fleet.sensorGrid.totalDetectedObjects,
      nowIso,
      Boolean(nextState.networkIsolation?.fleetOnlyModeActive),
      Boolean(nextState.allDisconnected)
    );
  }

  return {
    nextState,
    asset,
    alreadyExisted: existingIdx >= 0,
  };
}

/**
 * Ensures all previously deployed /root assets (from state.deployedAssets AND any unmaterialized
 * /root creation commands currently present in terminalHistory or chat.messages) are reconciled
 * cleanly into fleet.vessels, sensorGrid.objects, meshHamachi.peers, and networkIsolation.nodes.
 */
export function reconcileCustomDeployments(
  state: EchoSpacetimeSystemState,
  nowIso: string
): {
  nextState: EchoSpacetimeSystemState;
  reconciledAssets: DeployedSystemAsset[];
} {
  let workingState: EchoSpacetimeSystemState = {
    ...state,
    deployedAssets: [...(state.deployedAssets || [])],
  };

  const pendingCreationCommands: string[] = [];

  for (const existingAsset of workingState.deployedAssets || []) {
    if (existingAsset.createdByCommand) {
      pendingCreationCommands.push(existingAsset.createdByCommand);
    }
  }

  for (const termEntry of workingState.linux?.terminalHistory || []) {
    const clean = termEntry.command.trim().toLowerCase().startsWith('/root')
      ? termEntry.command.trim().slice(5).trim()
      : termEntry.command.trim();
    if (termEntry.isRootCommand && isEntityCreationDirective(clean)) {
      pendingCreationCommands.push(termEntry.command);
    }
  }

  for (const chatMsg of workingState.chat?.messages || []) {
    if (chatMsg.role === 'operator') {
      const trimmed = chatMsg.text.trim();
      if (trimmed.toLowerCase().startsWith('/root')) {
        const clean = trimmed.slice(5).trim();
        if (isEntityCreationDirective(clean)) {
          pendingCreationCommands.push(trimmed);
        }
      }
    }
  }

  // Deduplicate by parsed slug (keeping the richest/latest command per slug)
  const uniqueBySlug = new Map<string, string>();
  for (const cmd of pendingCreationCommands) {
    const parsed = parseDeployEntityDirective(cmd);
    uniqueBySlug.set(parsed.slug, cmd);
  }

  for (const cmd of uniqueBySlug.values()) {
    workingState = deployCustomEntityIntoState(workingState, cmd, nowIso).nextState;
  }

  return {
    nextState: workingState,
    reconciledAssets: workingState.deployedAssets || [],
  };
}
