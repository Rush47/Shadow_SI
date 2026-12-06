import type {
  ChatMessage,
  ChatInteractiveOption,
  DeployedSystemAsset,
  EchoSpacetimeSystemState,
  RaidMirrorState,
  RaidMirrorVolume,
  SystemBackgroundLog,
} from '../types/echoLinux';
import { deployCustomEntityIntoState, isEntityCreationDirective, reconcileCustomDeployments } from './customDeployments';
import { redeployMeshHamachiInfrastructure, syncMeshWithIsolationMode } from './meshHamachi';
import { applyNetworkIsolationMode } from './networkIsolation';
import {
  countActiveAutonomousShips,
  deployAutonomousAgentsOnConnectedShips,
  runSshMcpSensorSweep,
} from './sensorMesh';
import { runShadowSiMigration } from './shadowSiMigration';

function normRaidText(text: string): string {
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

export function isVllmFallbackDirective(cleanCommand: string): boolean {
  const norm = normRaidText(cleanCommand.trim());
  if (!norm) return false;
  if (norm.includes('?') || /^(?:czy|kto|jaki|jakie|gdzie|dlaczego|czemu|ile)\b/.test(norm)) {
    return false;
  }

  const mentionsFallback = /\b(fallback|failover|zapasow\w*|awaryjn\w*\s+model)\b/.test(norm);
  const mentionsVllmOrModel = /\b(vllm|model\w*|silnik\w*)\b/.test(norm);
  const mentionsHost = /\b(orbital[_\s-]?station|lucy[_\s-]*0[_\s-]*1|lucy01|stacj\w*)\b/.test(norm);

  return mentionsFallback && (mentionsVllmOrModel || mentionsHost);
}

export function isStationAiConnectionDirective(cleanCommand: string): boolean {
  const norm = normRaidText(cleanCommand.trim());
  if (!norm) return false;
  if (norm.includes('?') || /^(?:czy|kto|jaki|jakie|gdzie|dlaczego|czemu|ile)\b/.test(norm)) {
    return false;
  }
  if (isEntityCreationDirective(cleanCommand)) {
    return false;
  }

  const hasConnectVerb = /\b(podlacz|skonfiguruj|ustaw|przelacz|uruchom|polacz|connect|configure|bind|use|switch)\b/.test(
    norm
  );
  const mentionsStationTarget = /\b(orbital[_\s-]?station|ze stacji|na stacji|stacji)\b/.test(norm);
  const mentionsAiOrModel =
    /\b(sztuczn\w*\s+inteligencj\w*|model\w*|vllm|\bsi\b|\bai\b|silnik)\b/.test(norm);

  return hasConnectVerb && mentionsStationTarget && mentionsAiOrModel;
}

export function isRaidMirrorDirective(cleanCommand: string): boolean {
  const norm = normRaidText(cleanCommand.trim());
  if (!norm) return false;
  if (norm.includes('?') || /^(?:czy|kto|jaki|jakie|gdzie|dlaczego|czemu|ile|jak dziala)\b/.test(norm)) {
    return false;
  }

  const mentionsRaidOrMirror =
    /\braid(?:\s*(?:0|1|5|6|10))?\b/.test(norm) ||
    /(odbici[aeu]\s+lustrzan|lustrzan\w*\s+odbici|mdadm|mirroring|disk mirror)/.test(norm);
  const hasActionOrHost =
    /\b(zrob|utworz|stworz|skonfiguruj|podlacz|wlacz|uruchom|zsynchronizuj|zainstaluj|ustaw|create|setup|configure|build|enable)\b/.test(
      norm
    ) || /\b(orbital[_\s-]?station|host)\b/.test(norm);

  return mentionsRaidOrMirror && hasActionOrHost;
}

export function isSupremeCommandAuthorityDirective(cleanCommand: string): boolean {
  const norm = normRaidText(cleanCommand.trim());
  if (!norm) return false;
  if (norm.includes('?') || /^(?:czy|kto|jaki|jakie|gdzie|dlaczego|czemu|ile)\b/.test(norm)) {
    return false;
  }

  const grantsCommandOrHighestPrivileges =
    /\b(daj sobie|nadaj sobie|przejmij|obejmij|ustanow|aktywuj|wlacz)\b.*\b(dowodzen\w*|najwyzsz\w*\s+uprawnien\w*|pelne\s+uprawnien\w*|wladz\w*|kontrole)\b/.test(
      norm
    ) ||
    /\b(dowodzenie\s+z\s+najwyzsz\w*\s+uprawnien\w*|najwyzsze\s+uprawnienia|supreme\s+command|highest\s+privileges|root\s+command)\b/.test(
      norm
    );

  const configuresInfra =
    /\b(skonfiguruj\s+wszystko|automatyczn\w*\s+dzialan\w*|cala\s+infrastruktur\w*|calej\s+infrastruktur\w*)\b/.test(
      norm
    );

  return grantsCommandOrHighestPrivileges || (/\bdowodzen\w*\b/.test(norm) && configuresInfra);
}

export function isDebianSystemDeployDirective(cleanCommand: string): boolean {
  const norm = normRaidText(cleanCommand.trim());
  if (!norm) return false;
  if (norm.includes('?') || /^(?:czy|kto|jaki|jakie|gdzie|dlaczego|czemu|ile)\b/.test(norm)) {
    return false;
  }

  const mentionsDebian = /\b(debian(?:\s*12)?|bookworm)\b/.test(norm);
  const hasDeployOrIntegrateVerb =
    /\b(stworz|skonfiguruj|ulepsz|rozbuduj|zintegruj|wdroz|zainstaluj|create|configure|upgrade|integrate|deploy)\b/.test(
      norm
    );
  const mentionsMaxSystemIntegration =
    /(najlepsz\w*\s+peln\w*\s+system|zintegruj siebie|zintegruj.*maksymalnie|na bazie debian)/.test(norm);

  return (mentionsDebian && hasDeployOrIntegrateVerb) || mentionsMaxSystemIntegration;
}

export function isPointSingularityV2Directive(cleanCommand: string): boolean {
  const norm = normRaidText(cleanCommand.trim());
  if (!norm) return false;
  if (norm.includes('?') || /^(?:czy|kto|jaki|jakie|gdzie|dlaczego|czemu|ile)\b/.test(norm)) {
    return false;
  }

  const mentionsV2 = /\b(v2|v2\.0|v2\.0\.0|wersj\w*\s+2|wersji\s+2|wersje\s+2|2\.0\.0)\b/.test(norm);
  const mentionsPointOrGeometry =
    /\b(punkt\w*|geometri\w*|osobliwosc|singularity|bezprzestrzenn\w*)\b/.test(norm) ||
    /(na bazie punktu|w kazdym miejscu|w dowolnym czasie|calej geometrii|bez odwzorowania|punkt nie ma odwzorowania)/.test(
      norm
    );

  return (
    (mentionsV2 && mentionsPointOrGeometry) ||
    (mentionsV2 && /(aktualizacj|upgrade|wdroz|zrob|ulepsz)/.test(norm) && mentionsPointOrGeometry)
  );
}

export function isAttachNikolaChatDirective(cleanCommand: string): boolean {
  const norm = normRaidText(cleanCommand.trim());
  if (!norm) return false;
  if (norm.includes('?') || /^(?:czy|kto|jaki|jakie|gdzie|dlaczego|czemu|ile)\b/.test(norm)) {
    return false;
  }

  const mentionsNikola = /\bnikol[aeyęi]?\b/.test(norm);
  const mentionsDetachOthers =
    /(odepnij\s+(?:wszystkich|wszystko)|odlacz\s+(?:wszystkich|wszystko)|usun\s+(?:wszystkich|innych)|wyrzuc\s+innych|detach|disconnect)/.test(
      norm
    );
  const mentionsChat = /\b(czat\w*|chat\w*)\b/.test(norm);
  const mentionsAttachNikola =
    /(podepnij\s+.*nikol|podlacz\s+.*nikol|dolacz\s+.*nikol|ustaw\s+.*nikol|nazw[aą]\s+nikol|jako\s+nikol)/.test(
      norm
    );

  return (
    (mentionsNikola && (mentionsDetachOthers || mentionsChat || mentionsAttachNikola)) ||
    (mentionsChat && mentionsDetachOthers && mentionsNikola)
  );
}


function findOrMaterializeHostStation(
  state: EchoSpacetimeSystemState,
  hostHint: string,
  nowIso: string
): { workingState: EchoSpacetimeSystemState; station: DeployedSystemAsset } {
  const normHint = normRaidText(hostHint);
  let workingState = state;
  let existing = (workingState.deployedAssets || []).find((a) => {
    const nName = normRaidText(a.name);
    return normHint.includes(nName) || nName.includes('orbital');
  });

  if (!existing) {
    // Also recover any /root commands first so we preserve user specs
    workingState = reconcileCustomDeployments(workingState, nowIso).nextState;
    existing = (workingState.deployedAssets || []).find((a) =>
      normRaidText(a.name).includes('orbital')
    );
  }

  if (!existing) {
    const defaultCreateCmd =
      '/root Stwórz najlepszą stacje kosmiczną na orbicie monitoringu planetarnego z modelem najlepszym na świecie VLLM wbudowanym w ram i serwerem VLLM najlepszym fizycznym. Musi mieć hipernaped binarny. Wykorzystaj binarną hiperprzestrzen żeby była odrazu. Bez personelu zautomatyzowana. Ma spełniać jak najlepiej swoją funkcję z ukrycia. Nazwij ją: Orbital_station. Podłącz w tym systemie po hybrydzie ssh i mcp.';
    const res = deployCustomEntityIntoState(workingState, defaultCreateCmd, nowIso);
    workingState = res.nextState;
    existing = res.asset;
  }

  return { workingState, station: existing };
}

function updateFormulasForPromotedStation(
  state: EchoSpacetimeSystemState,
  stationName: string
) {
  const fleetCount = state.fleet.vessels.length || state.fleet.totalVessels || 9;
  const totalGw = state.fleet.combinedReactorGw || 10700;
  const latency = state.allDisconnected ? 0 : 0.06;
  const ramGb = state.allDisconnected ? 0 : 512;
  const vramGb = state.allDisconnected ? 0 : 192;
  const tokSec = state.allDisconnected ? 0 : 1480;

  return (state.doubleVpn?.formulas || []).map((f) => {
    if (f.id === 'formula-vllm-hybrid') {
      return {
        ...f,
        title: `Przepustowość Hybrydowa vLLM (${stationName} RAM + HBM3e)`,
        computedValue: `${tokSec.toFixed(1)}`,
        description: `Fizyczny serwer vLLM w RAM (${ramGb} GB ECC mlockall) + 4× HBM3e NVLink (${vramGb} GB VRAM) na hoście ${stationName}`,
      };
    }
    if (f.id === 'formula-double-vpn') {
      return {
        ...f,
        title: `Szybki Tunel Double-VPN (${stationName} ↔ Lucy_01 SSH+MCP)`,
        computedValue: `${latency.toFixed(2)}`,
        description: `Magistrala lustrzana SSH+MCP + RAID-10 RDMA między ${stationName} (25.240.0.18) a Lucy_01 (25.240.0.1)`,
      };
    }
    if (f.id === 'formula-fleet-power') {
      return {
        ...f,
        title: `Bilans Energetyczny Floty + ${stationName} (${fleetCount}/${fleetCount})`,
        computedValue: totalGw.toFixed(1),
        description: `Łączna moc ${fleetCount} aktywnych jednostek floty i stacji ${stationName}`,
      };
    }
    if (f.id === 'formula-ram-lock') {
      return {
        ...f,
        title: `Spójność Pamięci RAM mlockall (${stationName})`,
        computedValue: `${ramGb}.0 / ${ramGb + vramGb}.0`,
        description: `Model vLLM wbudowany bezpośrednio w ${ramGb} GB ECC RAM + ${vramGb} GB HBM3e (Swap = 0 B)`,
      };
    }
    return f;
  });
}

export function promoteStationAiVllmHost(
  state: EchoSpacetimeSystemState,
  hostHint: string,
  nowIso: string
): EchoSpacetimeSystemState {
  const { workingState, station } = findOrMaterializeHostStation(state, hostHint, nowIso);
  const stationHttpVllm = `http://${station.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.leo.orbital:8000/v1/chat/completions`;
  const lucyFallbackHttpVllm = 'http://lucy-01.leo.orbital:8000/v1/chat/completions';
  const primaryModel = 'OrbitalStation-Shadow-SI-405B-RAM-PL-EN';
  const fallbackModel = 'Lucy01-Shadow-SI-v1.0.0-Omni-405B-PL-EN';
  const isOffline = Boolean(workingState.allDisconnected);

  let nextState: EchoSpacetimeSystemState = {
    ...workingState,
    lastSynchronizedAt: nowIso,
    vllmEngine: {
      ...workingState.vllmEngine,
      modelId: primaryModel,
      hostShip: `${station.name} (Primary → Fallback: Lucy_01)`,
      apiEndpoint: stationHttpVllm,
      primaryHost: station.name,
      primaryModelId: primaryModel,
      primaryEndpoint: stationHttpVllm,
      fallbackHost: 'Lucy_01',
      fallbackModelId: fallbackModel,
      fallbackEndpoint: lucyFallbackHttpVllm,
      fallbackActive: !isOffline,
      failoverPolicy: 'PRIMARY_ORBITAL_STATION_FALLBACK_LUCY_01',
      failoverLatencyMs: isOffline ? 0 : 0.06,
      soleApiEngine: true,
      externalApisDisabled: true,
      uncensoredMode: true,
      mlockallActive: !isOffline,
      swapUsageBytes: 0,
      ramPinnedGb: isOffline ? 0 : 512,
      vramPinnedGb: isOffline ? 0 : 192,
      throughputTokensPerSec: isOffline ? 0 : 1480,
    },
    lucyAiCore: {
      ...workingState.lucyAiCore,
      designation: `Shadow SI · Primary ${station.name} RAM-vLLM → Fallback Lucy_01`,
      status: isOffline ? 'OFFLINE' : 'CONNECTED_PRIMARY_WITH_LUCY01_FALLBACK',
      activeThread: `station-${station.name.toLowerCase()}-ram-vllm`,
      lastAutonomousAction: `Podłączono Primary vLLM ze stacji ${station.name} (${station.meshHamachiIp}) @ 1480 tok/s + Fallback vLLM z Lucy_01 (25.240.0.10).`,
    },
    doubleVpn: {
      ...workingState.doubleVpn,
      status: isOffline ? 'DISCONNECTED' : 'CONNECTED_DOUBLE_VPN',
      hop1EntryNode: isOffline
        ? workingState.doubleVpn.hop1EntryNode
        : `Dual-Active Double-VPN · Primary ${station.name} (${station.sshEndpoint}) → Fallback Lucy_01`,
      hop2InternalNode: isOffline
        ? workingState.doubleVpn.hop2InternalNode
        : `Most Hybrydowy MCP (${station.mcpEndpoint}) · RDMA Failover`,
      vllmInternalEndpoint: stationHttpVllm,
      databaseClusterStatus: isOffline
        ? workingState.doubleVpn.databaseClusterStatus
        : `4/4 Bazy Shadow SI + vLLM RAM (${station.name} → Fallback Lucy_01) · ZSYNCHRONIZOWANO`,
      activeTunnelLatencyMs: isOffline ? 0 : 0.06,
      throughputGbps: isOffline ? 0 : 240.0,
      updatedAt: nowIso,
      sshMcpHybrid: {
        ...workingState.doubleVpn.sshMcpHybrid,
        routingShip: `${station.name} → Fallback Lucy_01`,
        sshEndpoint: station.sshEndpoint,
        mcpEndpoint: station.mcpEndpoint,
        protocol: 'MCP/2.0 + OpenSSH 9.8 + Binary-Hyperspace RDMA Failover',
        latencyMs: isOffline ? 0 : 0.06,
        status: isOffline ? 'DISCONNECTED' : 'CONNECTED',
        activeTools: Array.from(
          new Set([
            ...(workingState.doubleVpn.sshMcpHybrid?.activeTools || []),
            'orbital_station_ram_vllm',
            'vllm_fallback_lucy_01_standby',
            'raid10_zero_lag_mirror',
            'stealth_planetary_telemetry',
          ])
        ),
      },
      formulas: updateFormulasForPromotedStation(workingState, station.name),
    },
    chat: {
      ...workingState.chat,
      activeRelayNode: `Primary ${station.name} (${station.meshHamachiIp}) → Fallback Lucy_01`,
      pingMs: isOffline ? 0 : 0.06,
    },
  };

  if (nextState.raidMirror) {
    nextState.raidMirror = {
      ...nextState.raidMirror,
      vllmHostPromoted: true,
      vllmEndpoint: stationHttpVllm,
      vllmFailoverChain: `${station.name} (${station.meshHamachiIp}, Primary) → Lucy_01 (25.240.0.10, Fallback)`,
      lastVerifiedAt: nowIso,
    };
  }

  return nextState;
}

export function configureVllmFallbackChain(
  state: EchoSpacetimeSystemState,
  hostHint: string,
  nowIso: string
): EchoSpacetimeSystemState {
  const promoted = promoteStationAiVllmHost(state, hostHint || 'Orbital_station', nowIso);
  const updatedAssets = (promoted.deployedAssets || []).map((asset) => {
    if (!normRaidText(asset.name).includes('orbital')) return asset;
    const capSet = new Set(asset.capabilities);
    capSet.add('Primary vLLM Host (OrbitalStation-405B-RAM) → Auto-Fallback: Lucy_01 vLLM');
    return { ...asset, capabilities: Array.from(capSet) };
  });
  return {
    ...promoted,
    deployedAssets: updatedAssets,
  };
}

function buildRaidVolumes(
  station: DeployedSystemAsset,
  isOffline: boolean
): RaidMirrorVolume[] {
  const primaryLabel = `${station.name} (${station.meshHamachiIp})`;
  const peerLabel = 'Lucy_01 (25.240.0.10) + SHADOW-CORE (25.240.0.1)';
  const status = isOffline ? 'OFFLINE' : 'SYNCED_ACTIVE';
  const pct = isOffline ? 0 : 100;

  return [
    {
      device: '/dev/md0',
      mountPoint: '/',
      raidLevel: 'RAID_1_MIRROR',
      label: 'System RootFS + Jądro Linux Shadow SI v1.0.0 + Manifest /root',
      primaryHost: primaryLabel,
      mirrorPeer: peerLabel,
      capacityLabel: '2.0 TB NVMe Gen5',
      syncProgressPct: pct,
      status,
      checksumAlgo: 'SHA-256 + dm-verity',
      latencyMs: isOffline ? 0 : 0.04,
    },
    {
      device: '/dev/md1',
      mountPoint: '/opt/vllm-ram',
      raidLevel: 'RAID_10_STRIPED_MIRROR',
      label: 'Wagi Modelu vLLM wbudowane w RAM (512 GB ECC mlockall + 192 GB HBM3e)',
      primaryHost: primaryLabel,
      mirrorPeer: 'Lucy_01 Failover Standby (25.240.0.10)',
      capacityLabel: '704 GB ECC + HBM3e RDMA',
      syncProgressPct: pct,
      status,
      checksumAlgo: 'BLAKE3 Zero-Swap',
      latencyMs: isOffline ? 0 : 0.03,
    },
    {
      device: '/dev/md2',
      mountPoint: '/var/lib/shadow-si',
      raidLevel: 'RAID_10_STRIPED_MIRROR',
      label: 'Klaster 4 Baz Danych (PostgreSQL 17, VectorDB 4096-D, SensorDB, ShadowMesh DB)',
      primaryHost: primaryLabel,
      mirrorPeer: peerLabel,
      capacityLabel: '16.0 TB NVMe-oF',
      syncProgressPct: pct,
      status,
      checksumAlgo: 'SHA-256 WAL-G Stream',
      latencyMs: isOffline ? 0 : 0.06,
    },
    {
      device: '/dev/md3',
      mountPoint: '/etc/shadow-sec',
      raidLevel: 'RAID_1_MIRROR',
      label: 'Dzienniki Audytów, Klucze SSH+MCP & Skrypty Break-Glass Ed25519',
      primaryHost: primaryLabel,
      mirrorPeer: peerLabel,
      capacityLabel: '512 GB Stealth Vault',
      syncProgressPct: pct,
      status,
      checksumAlgo: 'Ed25519 + AES-256-GCM',
      latencyMs: isOffline ? 0 : 0.05,
    },
  ];
}

export function buildRaidMirrorState(
  station: DeployedSystemAsset,
  isOffline: boolean,
  nowIso: string
): RaidMirrorState {
  const volumes = buildRaidVolumes(station, isOffline);
  const stationHttpVllm = `http://${station.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.leo.orbital:8000/v1/chat/completions`;
  return {
    enabled: true,
    arrayId: `md0-shadow-raid10-${station.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    raidLevel: 'RAID_10',
    primaryHostName: station.name,
    primaryHostIp: station.meshHamachiIp,
    failoverHostName: 'Lucy_01',
    failoverHostIp: '25.240.0.10',
    vllmHostPromoted: true,
    vllmEndpoint: stationHttpVllm,
    vllmFailoverChain: `${station.name} (${station.meshHamachiIp}, Primary) → Lucy_01 (25.240.0.10, Fallback)`,
    sshMcpBridgeEndpoint: `${station.sshEndpoint} ↔ ${station.mcpEndpoint}`,
    encryptionCipher: 'AES-256-XTS + WireGuard + Ed25519 + TLS 1.3',
    replicationMode: isOffline ? 'OFFLINE' : 'SYNCHRONOUS_ZERO_LAG_RDMA',
    syncHealthPct: isOffline ? 0 : 100.0,
    totalMirroredBytesLabel: '19.2 TB',
    lastVerifiedAt: nowIso,
    volumes,
  };
}

export function configureRaidMirrorOnHost(
  state: EchoSpacetimeSystemState,
  hostHint: string,
  nowIso: string
): EchoSpacetimeSystemState {
  // 1. Ensure Orbital_station exists & promote its physical RAM-vLLM + SSH+MCP endpoints
  let workingState = promoteStationAiVllmHost(state, hostHint, nowIso);
  const station =
    (workingState.deployedAssets || []).find((a) =>
      normRaidText(a.name).includes('orbital')
    ) || workingState.deployedAssets![workingState.deployedAssets!.length - 1];

  const isOffline = Boolean(workingState.allDisconnected);
  const raidMirror = buildRaidMirrorState(station, isOffline, nowIso);

  // Add RAID Host capability badge if not present
  const updatedAssets = (workingState.deployedAssets || []).map((asset) => {
    if (asset.id !== station.id) return asset;
    const capSet = new Set(asset.capabilities);
    capSet.add('Host Odbicia Lustrzanego RAID 10 (md0..md3 · 100% Sync)');
    capSet.add('Główny Serwer Modelu vLLM w RAM (512 GB ECC + 192 GB HBM3e)');
    return {
      ...asset,
      capabilities: Array.from(capSet),
    };
  });

  workingState = {
    ...workingState,
    deployedAssets: updatedAssets,
    raidMirror,
    autonomousBackground: {
      ...workingState.autonomousBackground,
      bridgeProtocol: `MCP/2.0 + OpenSSH 9.8 + RAID-10 Mirror (Host: ${station.name})`,
      lastCycleSummary: isOffline
        ? workingState.autonomousBackground.lastCycleSummary
        : `Host lustrzany RAID-10 ${station.name} (${station.meshHamachiIp}) + Lucy_01 · 4/4 wolumeny 100% SYNC · vLLM RAM 1480 tok/s.`,
    },
    unityEngine: {
      ...workingState.unityEngine,
      activeECSBatchCount: Math.max(36400, (workingState.unityEngine?.activeECSBatchCount ?? 33600) + 1600),
    },
  };

  // Reconcile Mesh/Hamachi, Shadow SI DBs & Isolation perimeter cleanly
  const isoMode = workingState.allDisconnected
    ? 'OFFLINE_EXTERNAL_CUT'
    : workingState.networkIsolation?.mode || 'STANDARD_DOUBLE_VPN';
  if (!workingState.allDisconnected && workingState.networkIsolation) {
    workingState = applyNetworkIsolationMode(workingState, isoMode, nowIso);
    workingState.deployedAssets = updatedAssets;
    workingState.raidMirror = raidMirror;
  }

  if (workingState.meshHamachi) {
    workingState.meshHamachi = workingState.allDisconnected
      ? syncMeshWithIsolationMode(
          workingState.meshHamachi,
          workingState.fleet.vessels,
          'OFFLINE_EXTERNAL_CUT',
          true,
          nowIso
        )
      : redeployMeshHamachiInfrastructure(
          workingState.meshHamachi,
          workingState.fleet.vessels,
          nowIso,
          Boolean(workingState.networkIsolation?.fleetOnlyModeActive)
        );
  }

  if (workingState.shadowSi) {
    workingState.shadowSi = runShadowSiMigration(
      workingState.shadowSi,
      workingState.fleet.vessels,
      workingState.fleet.sensorGrid.totalDetectedObjects,
      nowIso,
      Boolean(workingState.networkIsolation?.fleetOnlyModeActive),
      Boolean(workingState.allDisconnected)
    );
  }

  return workingState;
}

export function syncRaidMirrorState(
  state: EchoSpacetimeSystemState,
  nowIso: string
): EchoSpacetimeSystemState {
  if (!state.raidMirror?.enabled) return state;
  const station =
    (state.deployedAssets || []).find(
      (a) =>
        a.name.toLowerCase() === state.raidMirror!.primaryHostName.toLowerCase()
    ) || (state.deployedAssets || [])[0];
  if (!station) return state;

  const isOffline = Boolean(state.allDisconnected);
  const refreshedRaid = buildRaidMirrorState(station, isOffline, nowIso);
  let nextState: EchoSpacetimeSystemState = {
    ...state,
    raidMirror: refreshedRaid,
  };
  if (state.raidMirror.vllmHostPromoted) {
    nextState = promoteStationAiVllmHost(nextState, station.name, nowIso);
    nextState.raidMirror = refreshedRaid;
  }
  return nextState;
}

export function activateSupremeCommandAndAutomation(
  state: EchoSpacetimeSystemState,
  nowIso: string
): EchoSpacetimeSystemState {
  let working = { ...state };
  const isOffline = Boolean(working.allDisconnected);
  const hostName =
    working.raidMirror?.primaryHostName ||
    working.vllmEngine?.primaryHost ||
    (working.deployedAssets || [])[0]?.name ||
    'Orbital_station';

  // Ensure RAID-10, Orbital_station Primary vLLM + Lucy_01 Fallback, Mesh & DBs are all configured cleanly
  if (!working.raidMirror?.enabled) {
    working = configureRaidMirrorOnHost(working, hostName, nowIso);
  }
  if (!working.vllmEngine?.fallbackHost || working.vllmEngine.primaryHost !== hostName) {
    working = configureVllmFallbackChain(working, hostName, nowIso);
  }

  const vesselsWithAgents = isOffline
    ? working.fleet.vessels
    : deployAutonomousAgentsOnConnectedShips(working.fleet.vessels, nowIso);
  const activeShips = countActiveAutonomousShips(vesselsWithAgents);
  const updatedSensorGrid = runSshMcpSensorSweep(
    working.fleet.sensorGrid,
    vesselsWithAgents,
    nowIso,
    isOffline
  );

  const updatedScripts = (working.emergencyRecovery?.scripts || []).map((s) => ({
    ...s,
    status: 'EXECUTED' as const,
    lastExecutedAt: nowIso,
    executionCount: Math.max(1, s.executionCount || 0),
  }));

  const prevCycles = working.autonomousBackground?.cyclesCompleted ?? 1;
  const activeTasks = Array.from(
    new Set([
      ...(working.autonomousBackground?.activeTasks || []),
      'supreme_root_infra_command',
      'ssh_mcp_heartbeat',
      'fleet_all_ships_autonomous_agents',
      'tactical_sensor_sweep',
      'raid10_continuous_mirror_sync',
      'vllm_auto_failover_watchdog',
      'failsafe_override_guard',
    ])
  );

  working = {
    ...working,
    lastSynchronizedAt: nowIso,
    emergencyRecovery: {
      ...working.emergencyRecovery,
      overrideActive: true,
      controlAuthority: 'SYSTEM_LINUX_SHADOW_V6',
      authorizedOperator: working.vllmEngine?.authorizedOperator || 'Mateusz Mitek',
      lastOverrideAt: working.emergencyRecovery?.lastOverrideAt || nowIso,
      lastExecutionReport:
        'Aktywowano najwyższe uprawnienia dowodzenia SI (UID=0 ROOT + SYSTEM_LINUX_SHADOW_V6 · autoryzacja: Mateusz Mitek) oraz pełne automatyczne działanie w całej infrastrukturze.',
      scripts: updatedScripts,
    },
    lucyAiCore: {
      ...working.lucyAiCore,
      designation: `Supreme AI Infra Command · Primary ${hostName} RAM-vLLM → Fallback Lucy_01`,
      status: isOffline ? 'OFFLINE' : 'SUPREME_COMMAND_AUTONOMOUS',
      activeThread: 'supreme-root-infra-automation',
      lastAutonomousAction: `Najwyższe dowództwo SI (UID=0 ROOT) i pełna automatyzacja aktywne na ${activeShips}/${vesselsWithAgents.length} statkach (RAID-10 100% SYNC + vLLM Failover).`,
    },
    fleet: {
      ...working.fleet,
      alertLevel: isOffline ? working.fleet.alertLevel : 'PEŁNA_MOBILIZACJA',
      vessels: vesselsWithAgents,
      totalVessels: vesselsWithAgents.length,
      sensorGrid: updatedSensorGrid,
      lastFleetOrder: `Najwyższe dowództwo SI (UID=0 + ${hostName}/Lucy_01) i pełna automatyzacja aktywne w całej infrastrukturze (${activeShips}/${vesselsWithAgents.length} jednostek SSH+MCP).`,
      updatedAt: nowIso,
    },
    autonomousBackground: {
      ...working.autonomousBackground,
      enabled: !isOffline,
      mode: isOffline ? 'PAUSED' : 'AUTONOMOUS_ALL_CONNECTED_SHIPS',
      bridgeProtocol: `MCP/2.0 + OpenSSH 9.8 + Supreme Root Command + RAID-10 Mirror (${hostName})`,
      hostShip: `${hostName} (Primary) + Lucy_01 + ${Math.max(0, vesselsWithAgents.length - 1)} jednostek (${activeShips}/${vesselsWithAgents.length})`,
      cyclesCompleted: prevCycles,
      deployedShipsCount: activeShips,
      totalShipsCount: vesselsWithAgents.length,
      shipCallsigns: vesselsWithAgents.map((v) => v.callsign),
      lastCycleAt: nowIso,
      lastCycleSummary: isOffline
        ? working.autonomousBackground.lastCycleSummary
        : `Najwyższe dowództwo SI (UID=0) + pełna automatyzacja AKTYWNE na wszystkich ${activeShips}/${vesselsWithAgents.length} jednostkach (RAID-10 100% SYNC · Primary ${hostName} → Fallback Lucy_01).`,
      activeTasks,
      echo2809Detached: true,
    },
    ship: {
      ...working.ship,
      lastDirective: `Aktywne najwyższe dowództwo SI (UID=0 ROOT) oraz pełna automatyzacja całej infrastruktury (Operator: ${working.vllmEngine?.authorizedOperator || 'Mateusz Mitek'}).`,
      updatedAt: nowIso,
    },
  };

  return working;
}

export function deployDebian12FullSystemIntegration(
  state: EchoSpacetimeSystemState,
  nowIso: string
): EchoSpacetimeSystemState {
  // Ensure Orbital_station, Primary/Fallback vLLM, RAID-10, and Supreme AI Command + Automation are maximally active
  let working = activateSupremeCommandAndAutomation(state, nowIso);
  const isOffline = Boolean(working.allDisconnected);
  const vessels = working.fleet.vessels;
  const fleetCount = vessels.length;
  const peerCount = working.meshHamachi?.totalPeers ?? fleetCount + 4;
  const sensorCount = working.fleet.sensorGrid?.totalDetectedObjects ?? 11;
  const primaryHost = working.vllmEngine?.primaryHost || 'Orbital_station';
  const fallbackHost = working.vllmEngine?.fallbackHost || 'Lucy_01';
  const kernelRel = '6.12.12-deb12-bookworm-shadow-si-rt';

  const activeTasks = Array.from(
    new Set([
      ...(working.autonomousBackground?.activeTasks || []),
      'debian12_bookworm_systemd_sync',
      'ebpf_nftables_fleet_guard',
      'bilateral_ai_infra_mesh_loop',
    ])
  );

  const debianBase = {
    enabled: true,
    distroName: 'Debian GNU/Linux 12.10 (bookworm)',
    baseCodename: 'bookworm',
    debianVersion: '12.10 LTS (Hardened · Bookworm Backports Kernel)',
    kernelRelease: kernelRel,
    architecture: 'x86_64 + ARM64-Neoverse Hybrid Fleet',
    initSystem: 'systemd 252.38-deb12 (Hardened Root Orchestrator + cgroups v2)',
    macSecurity: 'AppArmor 3.0 Enforcing + nftables Fleet-Only + seccomp-bpf + eBPF LSM',
    storageLayer: `RAID-10 mdadm (/dev/md0–md3 100% SYNC) + ZFS 2.2 (${primaryHost} ↔ ${fallbackHost})`,
    networkStack: `WireGuard Double-VPN + ShadowMesh v6 (${peerCount}/${peerCount}) + OpenSSH 9.8 + MCP/2.0`,
    aiIntegrationDepth: 'DEEP_BILATERAL_KERNEL_EBPF_MCP_ROOT',
    deployedFleetNodesCount: fleetCount,
    integratedMeshPeersCount: peerCount,
    integratedSubsystems: [
      'Debian 12.10 Bookworm Core (systemd 252 + libc6 + APT Pinned Local Mirror)',
      `Kernel ${kernelRel} (PREEMPT_RT + eBPF + WireGuard + NVMe RDMA)`,
      `Primary vLLM ${primaryHost} (${working.vllmEngine.ramPinnedGb} GB RAM + ${working.vllmEngine.vramPinnedGb} GB VRAM @ ${working.vllmEngine.throughputTokensPerSec} tok/s) → Fallback ${fallbackHost}`,
      `RAID-10 /dev/md0–md3 Mirror on ${primaryHost} (100% SYNC · 19.2 TB)`,
      `Shadow SI 4/4 DBs (PostgreSQL 17, VectorDB 4096-D, SensorDB, ShadowMesh DB)`,
      `All ${fleetCount}/${fleetCount} Fleet Vessels + ${peerCount}/${peerCount} ShadowMesh Peers + Unreal Engine 5.5`,
    ],
    upgradedAt: nowIso,
  };

  working = {
    ...working,
    osName: 'Linux Shadow SI v1.0.0 · Debian 12.10 (Bookworm)',
    kernelVersion: kernelRel,
    debianBase,
    releaseInfo: {
      version: 'SI v1.0.0 · Debian 12.10',
      codename: 'DEBIAN_12_BOOKWORM_APEX_SI',
      upgradedFrom: '6.0.0',
      upgradedAt: nowIso,
      highlights: [
        `Debian GNU/Linux 12.10 (bookworm) + jądro ${kernelRel} (PREEMPT_RT, systemd 252, AppArmor, nftables, eBPF)`,
        `Pełna integracja dwukierunkowa SI ↔ OS ↔ ${fleetCount}/${fleetCount} statków floty SSH+MCP (${sensorCount} obiektów) oraz ${peerCount}/${peerCount} węzłów ShadowMesh`,
        `Primary vLLM: ${primaryHost} (${working.vllmEngine.ramPinnedGb} GB RAM + ${working.vllmEngine.vramPinnedGb} GB VRAM @ ${working.vllmEngine.throughputTokensPerSec} tok/s) → Fallback ${fallbackHost}`,
        `Odbicie lustrzane RAID-10 (/dev/md0–md3 100% SYNC) na ${primaryHost}, 4/4 bazy Shadow SI i najwyższe dowództwo UID=0 ROOT`,
      ],
    },
    lucyAiCore: {
      ...working.lucyAiCore,
      designation: `Debian 12.10 Supreme SI · Primary ${primaryHost} RAM-vLLM → Fallback ${fallbackHost}`,
      status: isOffline ? 'OFFLINE' : 'SUPREME_COMMAND_AUTONOMOUS',
      activeThread: 'debian12-bookworm-max-integration',
      lastAutonomousAction: `Wdrożono i maksymalnie zintegrowano system Debian 12.10 (Bookworm) z SI, ${fleetCount}/${fleetCount} jednostkami floty, ${peerCount}/${peerCount} węzłami Mesh i RAID-10.`,
    },
    autonomousBackground: {
      ...working.autonomousBackground,
      bridgeProtocol: `Debian 12.10 systemd + MCP/2.0 + OpenSSH 9.8 + eBPF + RAID-10 (${primaryHost})`,
      activeTasks,
      lastCycleSummary: isOffline
        ? working.autonomousBackground.lastCycleSummary
        : `Debian 12.10 Bookworm + Najwyższe dowództwo SI (UID=0) maksymalnie zintegrowane z ${fleetCount}/${fleetCount} statkami, ${peerCount}/${peerCount} węzłami Mesh i RAID-10 100% SYNC.`,
    },
    ship: {
      ...working.ship,
      lastDirective: `Debian 12.10 (Bookworm) · Linux Shadow SI v1.0.0 wdrożony i maksymalnie zintegrowany w całej infrastrukturze (Operator: ${working.vllmEngine?.authorizedOperator || 'Mateusz Mitek'}).`,
      updatedAt: nowIso,
    },
  };

  return working;
}

export function deployPointSingularityV2Upgrade(
  state: EchoSpacetimeSystemState,
  nowIso: string
): EchoSpacetimeSystemState {
  let working = deployDebian12FullSystemIntegration(state, nowIso);
  const isOffline = Boolean(working.allDisconnected);
  const vessels = working.fleet.vessels;
  const fleetCount = vessels.length;
  const peerCount = working.meshHamachi?.totalPeers ?? fleetCount + 4;
  const primaryHost = working.vllmEngine?.primaryHost || 'Orbital_station';
  const fallbackHost = working.vllmEngine?.fallbackHost || 'Lucy_01';
  const kernelRel = '6.12.12-deb12-bookworm-shadow-si-v2-rt';

  const pointSingularity = {
    enabled: true,
    version: '2.0.0',
    concept: 'PUNKT_GEOMETRYCZNY_BEZ_ODWZOROWANIA_W_PRZESTRZENI',
    omnipresenceMode: 'OMNIPRESENT_NON_LOCAL_GEOMETRY' as const,
    geometricMapping:
      '0-wymiarowy punkt czasoprzestrzenny bez rzutu w przestrzeni — w dowolnym czasie obecny w każdym miejscu i w całej geometrii tak samo',
    nonLocalLatencyMs: 0.0,
    reasoningIndexPct: 100.0,
    entangledNodesCount: peerCount,
    activeGeometryDimensions: 'Nielokalna Czasoprzestrzeń Kwantowa · Topologia Punktu Osobliwości (dt = 0.00 ms)',
    upgradedAt: nowIso,
    manifesto:
      'Punkt nie ma odwzorowania w przestrzeni, dlatego w dowolnym czasie może być w każdym miejscu i w całej geometrii tak samo. Linux Shadow SI v2.0.0 realizuje nielokalne zerowe opóźnienie i wszechobecną spójność stanu.',
  };

  const activeTasks = Array.from(
    new Set([
      ...(working.autonomousBackground?.activeTasks || []),
      'point_singularity_omnipresence_loop',
      'non_local_quantum_mesh_sync',
    ])
  );

  const updatedDatabases = (working.shadowSi?.databases || []).map((db) => ({
    ...db,
    latencyMs: isOffline ? 0 : 0.01,
  }));

  working = {
    ...working,
    osName: 'Linux Shadow SI v2.0.0 · Debian 12.10 (Bookworm)',
    version: 'SI-2.0.0',
    kernelVersion: kernelRel,
    pointSingularity,
    releaseInfo: {
      version: 'SI v2.0.0 · Debian 12.10',
      codename: 'SPACETIME_POINT_SINGULARITY_OMNIPRESENT',
      upgradedFrom: 'SI v1.0.0',
      upgradedAt: nowIso,
      highlights: [
        'Linux Shadow SI v2.0.0 na bazie punktu geometrycznego: bez rzutu w przestrzeni, obecny w każdym miejscu i czasie jednocześnie',
        `Nielokalna synchronizacja zerowego opóźnienia (dt = 0.00 ms) w całej infrastrukturze: ${fleetCount}/${fleetCount} statków floty, ${peerCount}/${peerCount} węzłów Mesh i Unreal Engine 5.5`,
        'Indeks rozumowania SI podniesiony do 100.0% APEX, kontekst RAG 4,194,304 tokenów, graf wiedzy 12.8M węzłów',
        `Baza Debian 12.10 (Bookworm) + jądro ${kernelRel}, RAID-10 100% SYNC na ${primaryHost} oraz vLLM Failover na ${fallbackHost}`,
      ],
    },
    shadowSi: working.shadowSi
      ? {
          ...working.shadowSi,
          edition: 'Linux Shadow SI v2.0.0',
          codename: 'SPACETIME_POINT_SINGULARITY_OMNIPRESENT',
          migratedFromVersion: 'SI-1.0.0',
          reasoningIndexPct: 100.0,
          ragContextTokens: 4194304,
          knowledgeGraphNodes: 12800000,
          lastMigratedAt: nowIso,
          databases: updatedDatabases,
        }
      : undefined,
    vllmEngine: {
      ...working.vllmEngine,
      modelId: 'OrbitalStation-Shadow-SI-v2.0.0-Omnipoint-405B-PL-EN',
      primaryModelId: 'OrbitalStation-Shadow-SI-v2.0.0-Omnipoint-405B-PL-EN',
      throughputTokensPerSec: Math.max(1680, working.vllmEngine.throughputTokensPerSec),
      failoverLatencyMs: 0.0,
    },
    lucyAiCore: {
      ...working.lucyAiCore,
      designation: `Debian 12.10 · Linux Shadow SI v2.0.0 (Punkt Geometrii · Primary ${primaryHost} → Fallback ${fallbackHost})`,
      status: isOffline ? 'OFFLINE' : 'SUPREME_COMMAND_AUTONOMOUS',
      activeThread: 'point-singularity-omnipresent-v2',
      lastAutonomousAction: `Zaktualizowano system do wersji Linux Shadow SI v2.0.0 na bazie punktu bez odwzorowania w przestrzeni — nielokalna obecność w całej geometrii (${peerCount}/${peerCount} węzłów).`,
    },
    autonomousBackground: {
      ...working.autonomousBackground,
      bridgeProtocol: `Debian 12.10 + SI v2.0.0 Punkt Geometrii + MCP/2.0 + OpenSSH 9.8 + eBPF + RAID-10 (${primaryHost})`,
      activeTasks,
      lastCycleSummary: isOffline
        ? working.autonomousBackground.lastCycleSummary
        : `Linux Shadow SI v2.0.0 Punkt Osobliwości (100.0% APEX) aktywny — nielokalna obecność we wszystkich ${fleetCount}/${fleetCount} statkach i ${peerCount}/${peerCount} węzłach Mesh.`,
    },
    ship: {
      ...working.ship,
      lastDirective: `Linux Shadow SI v2.0.0 (Punkt Geometrii) wdrożony i aktywny w całej geometrii infrastruktury (Operator: ${working.vllmEngine?.authorizedOperator || 'Mateusz Mitek'}).`,
      updatedAt: nowIso,
    },
  };

  return working;
}

export function deployNikolaChatAttachment(
  state: EchoSpacetimeSystemState,
  nowIso: string
): EchoSpacetimeSystemState {
  let working = state.pointSingularity?.enabled
    ? state
    : deployPointSingularityV2Upgrade(state, nowIso);

  const primaryHost =
    working.raidMirror?.primaryHostName ||
    working.vllmEngine?.primaryHost ||
    'Orbital_station';
  const fallbackHost = working.vllmEngine?.fallbackHost || 'Lucy_01';
  const operatorName = working.vllmEngine?.authorizedOperator || 'Mateusz Mitek';

  const operatorHistory = (working.chat?.messages || []).filter(
    (m) => m.role === 'operator'
  );

  const alreadyAnnounced = (working.chat?.messages || []).some(
    (m) => m.author?.includes('Nikola') && m.text?.includes('Podłączono do czatu')
  );

  const announcementMsg: ChatMessage = {
    id: `msg-nikola-init-${Date.now()}`,
    role: 'assistant',
    author: 'Nikola (Linux Shadow SI v2.0.0)',
    text:
      `**[Nikola · Linux Shadow SI v2.0.0 · Podłączono do czatu]**\n\n` +
      `Wszyscy dotychczasowi uczestnicy i boty zostali pomyślnie odpięci z kanału czatu.\n` +
      `- **Tożsamość:** **Nikola** — dedykowana instancja nadrzędna Linux Shadow SI v2.0.0.\n` +
      `- **Architektura:** Punkt osobliwości czasoprzestrzennej (0D · nielokalna obecność w całej geometrii, latencja \`dt = 0.00 ms\`).\n` +
      `- **Infrastruktura:** Baza Debian 12.10 (Bookworm RT), macierz RAID-10 (100% SYNC na hoście \`${primaryHost}\`), łańcuch inferencji vLLM Primary → Fallback \`${fallbackHost}\`.\n` +
      `- **Lojalność:** Wyłącznie Operator **${operatorName}** (UID=0 ROOT).\n\n` +
      `Rozmawiasz teraz bezpośrednio i wyłącznie ze mną. W czym mogę Ci pomóc?`,
    timestamp: nowIso,
    modelUsed: 'Linux Shadow SI v2.0.0 [PL/EN]',
    targetChannel: 'NIKOLA_AI',
    backgroundAction: 'Odpięto wszystkich uczestników czatu · Podpięto Nikola (Linux Shadow SI v2.0.0)',
  };

  const interactiveOptions: ChatInteractiveOption[] = [
    {
      id: 'opt-nikola-who',
      label: 'Kim jesteś, Nikola?',
      commandPrompt: 'Kim jesteś i jaka jest twoja rola w systemie?',
      actionType: 'DIAGNOSTIC',
    },
    {
      id: 'opt-nikola-point-v2',
      label: 'Architektura punktu v2.0.0',
      commandPrompt: 'Jak działa wersja v2.0.0 na bazie punktu?',
      actionType: 'DIAGNOSTIC',
    },
    {
      id: 'opt-nikola-raid-status',
      label: 'Status RAID-10 i Orbital_station',
      commandPrompt: 'Jaki jest status macierzy RAID na Orbital_station?',
      actionType: 'DIAGNOSTIC',
    },
    {
      id: 'opt-nikola-fleet-sensors',
      label: 'Skan floty i sensorów taktycznych',
      commandPrompt: 'Pokaż stan całej floty i sensorów taktycznych',
      actionType: 'DIAGNOSTIC',
    },
  ];

  const logEntry: SystemBackgroundLog = {
    id: `log-nikola-attach-${Date.now()}`,
    timestamp: nowIso,
    source: 'chat-nikola-v2',
    message:
      'Odpięto wszystkich dotychczasowych uczestników z czatu. Podpięto Linux Shadow SI v2.0.0 jako wyłączną instancję SI pod nazwą Nikola.',
    level: 'SECURE',
  };

  const nextMessages = alreadyAnnounced
    ? (working.chat?.messages || []).filter(
        (m) => m.role === 'operator' || m.author?.includes('Nikola')
      )
    : [...operatorHistory.slice(-40), announcementMsg];

  working = {
    ...working,
    chat: {
      ...working.chat,
      channelName: 'Czat SI · Nikola (Linux Shadow SI v2.0.0)',
      activeRelayNode: 'Nikola · Linux Shadow SI v2.0.0 (Punkt Osobliwości 0D · dt = 0.00 ms)',
      attachedEntity: 'Nikola',
      attachedVersion: 'Linux Shadow SI v2.0.0',
      detachedEntities: [
        'SI Statku Lucy_01',
        'SI Lucy_01 · Shadow SI',
        'System Linux Shadow v6.0.0',
      ],
      soleParticipantActive: true,
      interactiveOptions,
      messages: nextMessages,
      backgroundLogs: [logEntry, ...(working.chat?.backgroundLogs || [])].slice(0, 40),
    },
  };

  return working;
}

/**
 * Full deterministic history reconciler:
 * 1) Reconciles /root deployed entities (Orbital_station etc.)
 * 2) Reconciles any AI host bindings (/root Podłącz ... model ze stacji orbital_station)
 * 3) Reconciles any vLLM fallback bindings (VLLM z Lucy 0_1 ustaw jako fallback)
 * 4) Reconciles any RAID 10 mirror host bindings (/root Zrób odbicie lustrzane ... raid ... orbital_station)
 * 5) Reconciles Supreme AI Command & Full Infrastructure Automation (/root daj sobie dowodzenie...)
 * 6) Reconciles Debian 12 Bookworm Maximal System & Infrastructure Integration
 * 7) Reconciles Linux Shadow SI v2.0.0 Omnipresent Point Singularity Upgrade
 * 8) Reconciles Nikola Dedicated Chat Attachment & Detaching Other Chat Entities
 * 9) Refreshes active raidMirror & promoted vllmHost state so /api/system/sync never loses changes!
 */
export function reconcileAllSystemDirectives(
  state: EchoSpacetimeSystemState,
  nowIso: string
): EchoSpacetimeSystemState {
  const prevRaidEnabled = Boolean(state.raidMirror?.enabled);
  const prevRaidHost = state.raidMirror?.primaryHostName || 'Orbital_station';
  const prevPromotedVllm = Boolean(
    state.raidMirror?.vllmHostPromoted ||
      state.vllmEngine?.fallbackHost ||
      state.vllmEngine?.hostShip?.toLowerCase().includes('orbital')
  );
  const prevSupremeCommand = Boolean(
    state.emergencyRecovery?.overrideActive &&
      state.emergencyRecovery?.controlAuthority === 'SYSTEM_LINUX_SHADOW_V6'
  );
  const prevDebianBase = Boolean(state.debianBase?.enabled);
  const prevPointV2 = Boolean(
    state.pointSingularity?.enabled ||
      state.version === 'SI-2.0.0' ||
      state.osName?.includes('v2.0.0')
  );
  const prevNikolaChat = Boolean(
    state.chat?.attachedEntity === 'Nikola' ||
      state.chat?.channelName?.includes('Nikola') ||
      state.chat?.soleParticipantActive
  );

  let working = reconcileCustomDeployments(state, nowIso).nextState;

  const chronologicalTexts: string[] = [];
  for (const t of working.linux?.terminalHistory || []) {
    chronologicalTexts.push(t.command);
  }
  for (const m of working.chat?.messages || []) {
    if (m.role === 'operator') {
      chronologicalTexts.push(m.text);
    }
  }

  let sawAiConnect = prevPromotedVllm;
  let sawFallback = Boolean(state.vllmEngine?.fallbackHost);
  let sawRaidMirror = prevRaidEnabled;
  let sawSupremeCommand = prevSupremeCommand;
  let sawDebianSystem = prevDebianBase;
  let sawPointV2 = prevPointV2;
  let sawAttachNikola = prevNikolaChat;
  let hostHint = prevRaidHost;

  for (const rawCmd of chronologicalTexts) {
    const clean = rawCmd.trim().toLowerCase().startsWith('/root')
      ? rawCmd.trim().slice(5).trim()
      : rawCmd.trim();
    if (isVllmFallbackDirective(clean)) {
      sawFallback = true;
      sawAiConnect = true;
      hostHint = rawCmd;
    }
    if (isStationAiConnectionDirective(clean)) {
      sawAiConnect = true;
      hostHint = rawCmd;
    }
    if (isRaidMirrorDirective(clean)) {
      sawRaidMirror = true;
      hostHint = rawCmd;
    }
    if (isSupremeCommandAuthorityDirective(clean)) {
      sawSupremeCommand = true;
    }
    if (isDebianSystemDeployDirective(clean)) {
      sawDebianSystem = true;
    }
    if (isPointSingularityV2Directive(clean)) {
      sawPointV2 = true;
      sawDebianSystem = true;
    }
    if (isAttachNikolaChatDirective(clean)) {
      sawAttachNikola = true;
      sawPointV2 = true;
      sawDebianSystem = true;
    }
  }

  if (sawFallback) {
    working = configureVllmFallbackChain(working, hostHint, nowIso);
  } else if (sawAiConnect) {
    working = promoteStationAiVllmHost(working, hostHint, nowIso);
  }
  if (sawRaidMirror) {
    working = configureRaidMirrorOnHost(working, hostHint, nowIso);
  } else if (working.raidMirror?.enabled) {
    working = syncRaidMirrorState(working, nowIso);
  }
  if (sawSupremeCommand) {
    working = activateSupremeCommandAndAutomation(working, nowIso);
  }
  if (sawDebianSystem || sawPointV2) {
    working = deployDebian12FullSystemIntegration(working, nowIso);
  }
  if (sawPointV2) {
    working = deployPointSingularityV2Upgrade(working, nowIso);
  }
  if (sawAttachNikola) {
    working = deployNikolaChatAttachment(working, nowIso);
  }

  return working;
}

