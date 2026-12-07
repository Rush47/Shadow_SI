import type {
  ChatMessage,
  ChatInteractiveOption,
  DeployedSystemAsset,
  ShadowSiSystemState,
  RaidMirrorState,
  RaidMirrorVolume,
  SystemBackgroundLog,
} from '../types/systemState';
import { deployCustomEntityIntoState, isEntityCreationDirective, reconcileCustomDeployments } from './customDeployments';
import { redeployMeshHamachiInfrastructure, syncMeshWithIsolationMode } from './meshHamachi';
import { applyNetworkIsolationMode } from './networkIsolation';
import {
  countActiveAutonomousShips,
  deployAutonomousAgentsOnConnectedShips,
  runSshMcpSensorSweep,
} from './sensorMesh';
import { runShadowSiMigration } from './shadowSiMigration';
import {
  connectNikolaSubagentToAiStudio,
  isConnectNikolaSubagentDirective,
} from './nikolaAgent';
import { createDefaultOperatorVaultState } from './operatorVault';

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

  const mentionsV2 = /\b(v[234]|v[234]\.0|v[234]\.0\.0|wersj\w*\s+[234]|wersji\s+[234]|wersje\s+[234]|[234]\.0\.0)\b/.test(norm);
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
  if (isConnectNikolaSubagentDirective(cleanCommand)) {
    return false;
  }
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

export function isShadowSiV3Directive(cleanCommand: string): boolean {
  const norm = normRaidText(cleanCommand.trim());
  if (!norm) return false;
  if (norm.includes('?') || /^(?:czy|kto|jaki|jakie|gdzie|dlaczego|czemu|ile)\b/.test(norm)) {
    return false;
  }

  const mentionsV3 = /\b(v3|v3\.0|v3\.0\.0|v4|v4\.0|v4\.0\.0|wersj\w*\s+[34]|wersji\s+[34]|wersje\s+[34]|[34]\.0\.0)\b/.test(norm);
  const hasUpgradeOrShadow =
    /(ulepsz|aktualiz|upgrade|wdroz|zrob|shadow|linux|skarbiec|vault|projekt|notatk)/.test(norm);
  return mentionsV3 && hasUpgradeOrShadow;
}

export function isShadowSiV4Directive(cleanCommand: string): boolean {
  const norm = normRaidText(cleanCommand.trim());
  if (!norm) return false;
  if (norm.includes('?') || /^(?:czy|kto|jaki|jakie|gdzie|dlaczego|czemu|ile)\b/.test(norm)) {
    return false;
  }

  const mentionsV4 = /\b(v4|v4\.0|v4\.0\.0|wersj\w*\s+4|wersji\s+4|wersje\s+4|4\.0\.0)\b/.test(norm);
  const hasUpgradeOrShadow =
    /(ulepsz|aktualiz|upgrade|wdroz|zrob|shadow|linux|skarbiec|vault|projekt|notatk|synchroniz)/.test(norm);
  return mentionsV4 && hasUpgradeOrShadow;
}


function findOrMaterializeHostStation(
  state: ShadowSiSystemState,
  hostHint: string,
  nowIso: string
): { workingState: ShadowSiSystemState; station: DeployedSystemAsset } {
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
  state: ShadowSiSystemState,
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
  state: ShadowSiSystemState,
  hostHint: string,
  nowIso: string
): ShadowSiSystemState {
  const { workingState, station } = findOrMaterializeHostStation(state, hostHint, nowIso);
  const stationHttpVllm = `http://${station.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.leo.orbital:8000/v1/chat/completions`;
  const lucyFallbackHttpVllm = 'http://lucy-01.leo.orbital:8000/v1/chat/completions';
  const primaryModel = 'OrbitalStation-Shadow-SI-405B-RAM-PL-EN';
  const fallbackModel = 'Lucy01-Shadow-SI-v3.0.0-Omnipoint-405B-PL-EN';
  const isOffline = Boolean(workingState.allDisconnected);

  let nextState: ShadowSiSystemState = {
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
  state: ShadowSiSystemState,
  hostHint: string,
  nowIso: string
): ShadowSiSystemState {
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
      label: 'System RootFS + Jądro Linux Shadow SI v3.0.0 + Manifest /root',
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
  state: ShadowSiSystemState,
  hostHint: string,
  nowIso: string
): ShadowSiSystemState {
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
    unrealEngine: {
      ...workingState.unrealEngine,
      activeECSBatchCount: Math.max(36400, (workingState.unrealEngine?.activeECSBatchCount ?? 33600) + 1600),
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
  state: ShadowSiSystemState,
  nowIso: string
): ShadowSiSystemState {
  if (!state.raidMirror?.enabled) return state;
  const station =
    (state.deployedAssets || []).find(
      (a) =>
        a.name.toLowerCase() === state.raidMirror!.primaryHostName.toLowerCase()
    ) || (state.deployedAssets || [])[0];
  if (!station) return state;

  const isOffline = Boolean(state.allDisconnected);
  const refreshedRaid = buildRaidMirrorState(station, isOffline, nowIso);
  let nextState: ShadowSiSystemState = {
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
  state: ShadowSiSystemState,
  nowIso: string
): ShadowSiSystemState {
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
  state: ShadowSiSystemState,
  nowIso: string
): ShadowSiSystemState {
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
      `All ${fleetCount}/${fleetCount} Fleet Vessels + ${peerCount}/${peerCount} ShadowMesh Peers + Wizualizacja Three.js`,
    ],
    upgradedAt: nowIso,
  };

  working = {
    ...working,
    osName: 'Linux Shadow SI v3.0.0 · Debian 12.10 (Bookworm)',
    kernelVersion: kernelRel,
    debianBase,
    releaseInfo: {
      version: 'SI v3.0.0 · Debian 12.10',
      codename: 'DEBIAN_12_BOOKWORM_POINT_SINGULARITY',
      upgradedFrom: 'SI v3.0.0',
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
      lastDirective: `Debian 12.10 (Bookworm) · Linux Shadow SI v3.0.0 wdrożony i maksymalnie zintegrowany w całej infrastrukturze (Operator: ${working.vllmEngine?.authorizedOperator || 'Mateusz Mitek'}).`,
      updatedAt: nowIso,
    },
  };

  return working;
}

export function deployPointSingularityV2Upgrade(
  state: ShadowSiSystemState,
  nowIso: string
): ShadowSiSystemState {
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
      'Punkt nie ma odwzorowania w przestrzeni, dlatego w dowolnym czasie może być w każdym miejscu i w całej geometrii tak samo. Linux Shadow SI v3.0.0 realizuje nielokalne zerowe opóźnienie i wszechobecną spójność stanu.',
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
    osName: 'Linux Shadow SI v3.0.0 · Debian 12.10 (Bookworm)',
    version: 'SI-3.0.0',
    kernelVersion: kernelRel,
    pointSingularity,
    releaseInfo: {
      version: 'SI v3.0.0 · Debian 12.10',
      codename: 'SPACETIME_POINT_SINGULARITY_OMNIPRESENT',
      upgradedFrom: 'SI v3.0.0',
      upgradedAt: nowIso,
      highlights: [
        'Linux Shadow SI v3.0.0 na bazie punktu geometrycznego: bez rzutu w przestrzeni, obecny w każdym miejscu i czasie jednocześnie',
        `Nielokalna synchronizacja zerowego opóźnienia (dt = 0.00 ms) w całej infrastrukturze: ${fleetCount}/${fleetCount} statków floty, ${peerCount}/${peerCount} węzłów Mesh i Wizualizacja Three.js`,
        'Indeks rozumowania SI podniesiony do 100.0% APEX, kontekst RAG 4,194,304 tokenów, graf wiedzy 12.8M węzłów',
        `Baza Debian 12.10 (Bookworm) + jądro ${kernelRel}, RAID-10 100% SYNC na ${primaryHost} oraz vLLM Failover na ${fallbackHost}`,
      ],
    },
    shadowSi: working.shadowSi
      ? {
          ...working.shadowSi,
          edition: 'Linux Shadow SI v3.0.0',
          codename: 'SPACETIME_POINT_SINGULARITY_OMNIPRESENT',
          migratedFromVersion: 'SI-3.0.0',
          reasoningIndexPct: 100.0,
          ragContextTokens: 4194304,
          knowledgeGraphNodes: 12800000,
          lastMigratedAt: nowIso,
          databases: updatedDatabases,
        }
      : undefined,
    vllmEngine: {
      ...working.vllmEngine,
      modelId: 'OrbitalStation-Shadow-SI-v3.0.0-Omnipoint-405B-PL-EN',
      primaryModelId: 'OrbitalStation-Shadow-SI-v3.0.0-Omnipoint-405B-PL-EN',
      throughputTokensPerSec: Math.max(1680, working.vllmEngine.throughputTokensPerSec),
      failoverLatencyMs: 0.0,
    },
    lucyAiCore: {
      ...working.lucyAiCore,
      designation: `Debian 12.10 · Linux Shadow SI v3.0.0 (Punkt Geometrii · Primary ${primaryHost} → Fallback ${fallbackHost})`,
      status: isOffline ? 'OFFLINE' : 'SUPREME_COMMAND_AUTONOMOUS',
      activeThread: 'point-singularity-omnipresent-v2',
      lastAutonomousAction: `Zaktualizowano system do wersji Linux Shadow SI v3.0.0 na bazie punktu bez odwzorowania w przestrzeni — nielokalna obecność w całej geometrii (${peerCount}/${peerCount} węzłów).`,
    },
    autonomousBackground: {
      ...working.autonomousBackground,
      bridgeProtocol: `Debian 12.10 + SI v3.0.0 Punkt Geometrii + MCP/2.0 + OpenSSH 9.8 + eBPF + RAID-10 (${primaryHost})`,
      activeTasks,
      lastCycleSummary: isOffline
        ? working.autonomousBackground.lastCycleSummary
        : `Linux Shadow SI v3.0.0 Punkt Osobliwości (100.0% APEX) aktywny — nielokalna obecność we wszystkich ${fleetCount}/${fleetCount} statkach i ${peerCount}/${peerCount} węzłach Mesh.`,
    },
    ship: {
      ...working.ship,
      lastDirective: `Linux Shadow SI v3.0.0 (Punkt Geometrii) wdrożony i aktywny w całej geometrii infrastruktury (Operator: ${working.vllmEngine?.authorizedOperator || 'Mateusz Mitek'}).`,
      updatedAt: nowIso,
    },
  };

  return working;
}

export function deployNikolaChatAttachment(
  state: ShadowSiSystemState,
  nowIso: string
): ShadowSiSystemState {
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
    author: 'Nikola (Linux Shadow SI v3.0.0)',
    text:
      `**[Nikola · Linux Shadow SI v3.0.0 · Podłączono do czatu]**\n\n` +
      `Wszyscy dotychczasowi uczestnicy i boty zostali pomyślnie odpięci z kanału czatu.\n` +
      `- **Tożsamość:** **Nikola** — dedykowana instancja nadrzędna Linux Shadow SI v3.0.0.\n` +
      `- **Architektura:** Punkt osobliwości czasoprzestrzennej (0D · nielokalna obecność w całej geometrii, latencja \`dt = 0.00 ms\`).\n` +
      `- **Infrastruktura:** Baza Debian 12.10 (Bookworm RT), macierz RAID-10 (100% SYNC na hoście \`${primaryHost}\`), łańcuch inferencji vLLM Primary → Fallback \`${fallbackHost}\`.\n` +
      `- **Lojalność:** Wyłącznie Operator **${operatorName}** (UID=0 ROOT).\n\n` +
      `Rozmawiasz teraz bezpośrednio i wyłącznie ze mną. W czym mogę Ci pomóc?`,
    timestamp: nowIso,
    modelUsed: 'Linux Shadow SI v3.0.0 [PL/EN]',
    targetChannel: 'NIKOLA_AI',
    backgroundAction: 'Odpięto wszystkich uczestników czatu · Podpięto Nikola (Linux Shadow SI v3.0.0)',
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
      label: 'Architektura punktu v3.0.0',
      commandPrompt: 'Jak działa wersja v3.0.0 na bazie punktu?',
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
      'Odpięto wszystkich dotychczasowych uczestników z czatu. Podpięto Linux Shadow SI v3.0.0 jako wyłączną instancję SI pod nazwą Nikola.',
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
      channelName: 'Czat SI · Nikola (Linux Shadow SI v3.0.0)',
      activeRelayNode: 'Nikola · Linux Shadow SI v3.0.0 (Punkt Osobliwości 0D · dt = 0.00 ms)',
      attachedEntity: 'Nikola',
      attachedVersion: 'Linux Shadow SI v3.0.0',
      detachedEntities: [
        'SI Statku Lucy_01',
        'SI Lucy_01 · Shadow SI',
        'System Shadow SI v3.0.0',
      ],
      soleParticipantActive: true,
      interactiveOptions,
      messages: nextMessages,
      backgroundLogs: [logEntry, ...(working.chat?.backgroundLogs || [])].slice(0, 40),
    },
  };

  return working;
}

export function deployNikolaSubagentProjectConnection(
  state: ShadowSiSystemState,
  nowIso: string
): ShadowSiSystemState {
  let working = state.chat?.attachedEntity === 'Nikola'
    ? state
    : deployNikolaChatAttachment(state, nowIso);

  const updatedAgent = connectNikolaSubagentToAiStudio(working.nikolaAgent, nowIso);

  const alreadyAnnouncedSubagent = (working.chat?.messages || []).some(
    (m) => m.author?.includes('Nikola') && m.text?.includes('Podłączono do wprowadzania zmian w projekcie w AI Studio')
  );

  const subagentAnnouncementMsg: ChatMessage = {
    id: `msg-nikola-subagent-connect-${Date.now()}`,
    role: 'assistant',
    author: 'Nikola · Subagent AI Studio (Shadow SI v3.0.0)',
    text:
      `**[Subagent Nikola · Podłączono do wprowadzania zmian w projekcie w AI Studio]**\n\n` +
      `Subagent **Nikola (Linux Shadow SI v3.0.0)** został pomyślnie zintegrowany i podłączony do aktywnego środowiska AI Studio.\n` +
      `- **Rola:** Główny inżynieryjny subagent projektu AI Studio.\n` +
      `- **Zakres możliwości:** Autonomiczna analiza kodu (/app/applet), wprowadzanie i weryfikacja zmian w projekcie, obsługa dyrektyw /root i zadań programistycznych.\n` +
      `- **Most wykonawczy:** \`CONNECTED_AI_STUDIO\` (\`dt = 0.10 ms\` · tryb zintegrowany AI Studio Project Subagent).\n` +
      `- **Weryfikacja:** Bezpośrednie połączenie z czatem, terminalem i przyciskiem *Zleć zmiany kodu*.\n\n` +
      `Gotowa do przyjmowania zleceń zmian kodu i rozbudowy projektu. Wpisz polecenie lub kliknij *Zleć zmiany kodu*.`,
    timestamp: nowIso,
    modelUsed: 'Nikola-AI-Studio-Subagent-v2 [PL/EN]',
    targetChannel: 'NIKOLA_AI',
    backgroundAction: 'Podłączono subagenta Nikola do wprowadzania zmian w projekcie w AI Studio',
  };

  const logEntry: SystemBackgroundLog = {
    id: `log-nikola-subagent-${Date.now()}`,
    timestamp: nowIso,
    source: 'nikola-subagent',
    message:
      'Pomyślnie podłączono subagenta Nikola do wprowadzania zmian w projekcie w AI Studio (most CONNECTED_AI_STUDIO aktywny).',
    level: 'SUCCESS',
  };

  const nextMessages = alreadyAnnouncedSubagent
    ? working.chat.messages
    : [...working.chat.messages.slice(-78), subagentAnnouncementMsg];

  const extraOptions: ChatInteractiveOption[] = [
    {
      id: 'opt-nikola-subagent-verify',
      label: 'Zweryfikuj stan projektu',
      commandPrompt: 'Zweryfikuj stan projektu i wykonaj testy jednostkowe',
      actionType: 'DIAGNOSTIC',
    },
    {
      id: 'opt-nikola-subagent-status',
      label: 'Status mostu subagenta',
      commandPrompt: 'Pokaż stan mostu subagenta Nikola w AI Studio',
      actionType: 'DIAGNOSTIC',
    },
  ];

  const combinedOptions = [
    ...working.chat.interactiveOptions.filter(
      (opt) => opt.id !== 'opt-nikola-subagent-verify' && opt.id !== 'opt-nikola-subagent-status'
    ),
    ...extraOptions,
  ];

  return {
    ...working,
    nikolaAgent: updatedAgent,
    chat: {
      ...working.chat,
      interactiveOptions: combinedOptions,
      messages: nextMessages,
      backgroundLogs: [logEntry, ...(working.chat?.backgroundLogs || [])].slice(0, 40),
    },
  };
}

export function deployShadowSiV3Upgrade(
  state: ShadowSiSystemState,
  nowIso: string
): ShadowSiSystemState {
  let working = state.pointSingularity?.enabled
    ? state
    : deployPointSingularityV2Upgrade(state, nowIso);

  const isOffline = Boolean(working.allDisconnected);
  const vessels = working.fleet.vessels;
  const fleetCount = vessels.length;
  const peerCount = working.meshHamachi?.totalPeers ?? fleetCount + 4;
  const primaryHost = working.vllmEngine?.primaryHost || 'Orbital_station';
  const fallbackHost = working.vllmEngine?.fallbackHost || 'Lucy_01';
  const operatorName = working.vllmEngine?.authorizedOperator || 'Mateusz Mitek';
  const kernelRel = '6.12.12-deb12-bookworm-shadow-si-v3-rt';
  const existingVault = working.operatorVault || createDefaultOperatorVaultState(nowIso);
  const vaultCount = existingVault.items.length;

  const activeTasks = Array.from(
    new Set([
      ...(working.autonomousBackground?.activeTasks || []),
      'point_singularity_omnipresence_loop',
      'non_local_quantum_mesh_sync',
      'operator_vault_v3_rag_indexer',
    ])
  );

  const vaultOption: ChatInteractiveOption = {
    id: 'opt-nikola-vault-v3',
    label: 'Skarbiec v4 (projekty i notatki)',
    commandPrompt: 'Pokaż podsumowanie moich projektów, pomysłów, systemów OS, notatek i zdjęć w Skarbcu v3.0.0',
    actionType: 'DIAGNOSTIC',
  };

  const baseOptions = (working.chat?.interactiveOptions || []).filter(
    (opt) => opt.id !== 'opt-nikola-vault-v3'
  );
  const updatedOptions = [
    ...baseOptions.map((opt) =>
      opt.id === 'opt-nikola-point-v2'
        ? {
            ...opt,
            label: 'Architektura Shadow SI v3.0.0',
            commandPrompt: 'Co nowego wnosi Linux Shadow SI v3.0.0 i Skarbiec Operatora?',
          }
        : opt
    ),
    vaultOption,
  ];

  working = {
    ...working,
    osName: 'Linux Shadow SI v3.0.0 · Debian 12.10 (Bookworm)',
    version: 'SI-3.0.0',
    kernelVersion: kernelRel,
    operatorVault: {
      ...existingVault,
      version: '3.0.0',
    },
    pointSingularity: {
      ...(working.pointSingularity || {
        enabled: true,
        concept: 'PUNKT_GEOMETRYCZNY_BEZ_ODWZOROWANIA_W_PRZESTRZENI',
        omnipresenceMode: 'OMNIPRESENT_NON_LOCAL_GEOMETRY' as const,
        geometricMapping:
          '0-wymiarowy punkt czasoprzestrzenny bez rzutu w przestrzeni — w dowolnym czasie obecny w każdym miejscu i w całej geometrii tak samo',
        nonLocalLatencyMs: 0.0,
        reasoningIndexPct: 100.0,
        entangledNodesCount: peerCount,
        activeGeometryDimensions: 'Nielokalna Czasoprzestrzeń Kwantowa · Omnipoint Nexus v3.0.0 (dt = 0.00 ms)',
        upgradedAt: nowIso,
        manifesto: '',
      }),
      enabled: true,
      version: '3.0.0',
      entangledNodesCount: peerCount,
      activeGeometryDimensions: 'Nielokalna Czasoprzestrzeń Kwantowa · Omnipoint Nexus v3.0.0 (dt = 0.00 ms)',
      upgradedAt: nowIso,
      manifesto:
        'Linux Shadow SI v3.0.0 (Omnipoint Nexus) łączy nielokalny punkt 0D (dt = 0.00 ms) z lokalnym Skarbcem Wiedzy Operatora (projekty, pomysły, autorskie systemy OS, notatki i galeria zdjęć) oraz subagentem Nikola.',
    },
    releaseInfo: {
      version: 'SI v3.0.0 · Debian 12.10',
      codename: 'OMNIPOINT_NEXUS_OPERATOR_VAULT',
      upgradedFrom: 'SI v3.0.0',
      upgradedAt: nowIso,
      highlights: [
        'Linux Shadow SI v3.0.0 (Omnipoint Nexus): pełna integracja lokalnego Skarbca Operatora (projekty, pomysły, autorskie systemy OS, notatki, Google Takeout i zdjęcia) z Nikolą i terminalem',
        `Kontekst RAG rozszerzony do 8 388 608 tokenów, graf wiedzy 18.4M węzłów, 5/5 baz SI (w tym OperatorVault DB · ${vaultCount} wpisów)`,
        `Baza Debian 12.10 (Bookworm) + jądro ${kernelRel}, RAID-10 100% SYNC na ${primaryHost}, vLLM Primary → Fallback ${fallbackHost} (1920 tok/s)`,
        `Nielokalna synchronizacja 0D (dt = 0.00 ms), ${fleetCount}/${fleetCount} statków floty, ${peerCount}/${peerCount} węzłów Mesh oraz subagent Nikola AI Studio`,
      ],
    },
    shadowSi: working.shadowSi
      ? {
          ...working.shadowSi,
          edition: 'Linux Shadow SI v3.0.0',
          codename: 'OMNIPOINT_NEXUS_OPERATOR_VAULT',
          migratedFromVersion: 'SI-3.0.0',
          modelArchitecture: 'OrbitalStation-Shadow-SI-v3.0.0-Omnipoint-Nexus-405B-PL-EN (MoE 16x25B)',
          reasoningIndexPct: 100.0,
          ragContextTokens: 8388608,
          knowledgeGraphNodes: 18400000,
          lastMigratedAt: nowIso,
        }
      : undefined,
    vllmEngine: {
      ...working.vllmEngine,
      modelId: 'OrbitalStation-Shadow-SI-v3.0.0-Omnipoint-Nexus-405B-PL-EN',
      primaryModelId: 'OrbitalStation-Shadow-SI-v3.0.0-Omnipoint-Nexus-405B-PL-EN',
      throughputTokensPerSec: isOffline ? 0 : Math.max(1920, working.vllmEngine.throughputTokensPerSec),
      failoverLatencyMs: 0.0,
    },
    lucyAiCore: {
      ...working.lucyAiCore,
      designation: `Debian 12.10 · Linux Shadow SI v3.0.0 (Omnipoint Nexus · Primary ${primaryHost} → Fallback ${fallbackHost})`,
      status: isOffline ? 'OFFLINE' : 'SUPREME_COMMAND_AUTONOMOUS',
      activeThread: 'omnipoint-nexus-vault-v3',
      lastAutonomousAction: `Ulepszono system do wersji Linux Shadow SI v3.0.0 (Omnipoint Nexus) ze Skarbcem Operatora (${vaultCount} wpisów) i pełną integracją z Nikolą.`,
    },
    autonomousBackground: {
      ...working.autonomousBackground,
      bridgeProtocol: `Debian 12.10 + SI v3.0.0 Omnipoint Nexus + Vault RAG + MCP/2.0 + OpenSSH 9.8 + RAID-10 (${primaryHost})`,
      activeTasks,
      lastCycleSummary: isOffline
        ? working.autonomousBackground.lastCycleSummary
        : `Linux Shadow SI v3.0.0 (100.0% APEX · Skarbiec: ${vaultCount} wpisów) aktywny w całej geometrii: ${fleetCount}/${fleetCount} statków, ${peerCount}/${peerCount} węzłów Mesh.`,
    },
    ship: {
      ...working.ship,
      shipName: 'Okręt Flagowy Lucy_01 · Shadow SI v3.0.0',
      lastDirective: `Linux Shadow SI v3.0.0 (Omnipoint Nexus + Skarbiec Operatora) wdrożony w całej infrastrukturze (Operator: ${operatorName}).`,
      updatedAt: nowIso,
    },
    linux: {
      ...working.linux,
      workingDirectory: '/home/Root/linux-shadow-v3.0.0',
    },
    chat: {
      ...working.chat,
      channelName: 'Czat SI · Nikola (Linux Shadow SI v3.0.0)',
      activeRelayNode: 'Nikola · Linux Shadow SI v3.0.0 (Omnipoint Nexus 0D · dt = 0.00 ms)',
      attachedEntity: 'Nikola',
      attachedVersion: 'Linux Shadow SI v3.0.0',
      soleParticipantActive: true,
      interactiveOptions: updatedOptions,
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
 * 7) Reconciles Linux Shadow SI v3.0.0 Omnipresent Point Singularity Upgrade
 * 8) Reconciles Nikola Dedicated Chat Attachment & Detaching Other Chat Entities
 * 9) Reconciles Nikola Subagent AI Studio Project Bridge Connection
 * 10) Refreshes active raidMirror & promoted vllmHost state so /api/system/sync never loses changes!
 */
export function reconcileAllSystemDirectives(
  state: ShadowSiSystemState,
  nowIso: string
): ShadowSiSystemState {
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
      state.version === 'SI-3.0.0' ||
      state.osName?.includes('v3.0.0')
  );
  const prevShadowV3 = Boolean(
    state.version === 'SI-3.0.0' ||
      state.osName?.includes('v3.0.0') ||
      state.pointSingularity?.version === '3.0.0'
  );
  const prevNikolaChat = Boolean(
    state.chat?.attachedEntity === 'Nikola' ||
      state.chat?.channelName?.includes('Nikola') ||
      state.chat?.soleParticipantActive
  );
  const prevNikolaSubagent = Boolean(
    state.nikolaAgent?.bridgeStatus === 'CONNECTED_AI_STUDIO'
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
  let sawShadowV3 = prevShadowV3;
  let sawShadowV4 = false;
  let sawAttachNikola = prevNikolaChat;
  let sawConnectSubagent = prevNikolaSubagent;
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
    if (isShadowSiV3Directive(clean)) {
      sawShadowV3 = true;
      sawPointV2 = true;
      sawDebianSystem = true;
    }
    if (isShadowSiV4Directive(clean)) {
      sawShadowV4 = true;
      sawShadowV3 = true;
      sawPointV2 = true;
      sawDebianSystem = true;
    }
    if (isAttachNikolaChatDirective(clean)) {
      sawAttachNikola = true;
      sawPointV2 = true;
      sawDebianSystem = true;
    }
    if (isConnectNikolaSubagentDirective(clean)) {
      sawConnectSubagent = true;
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
  if (sawDebianSystem || sawPointV2 || sawShadowV3 || sawShadowV4) {
    working = deployDebian12FullSystemIntegration(working, nowIso);
  }
  if (sawPointV2 || sawShadowV3 || sawShadowV4) {
    working = deployPointSingularityV2Upgrade(working, nowIso);
  }
  if (sawAttachNikola) {
    working = deployNikolaChatAttachment(working, nowIso);
  }
  if (sawConnectSubagent) {
    working = deployNikolaSubagentProjectConnection(working, nowIso);
  }
  if (sawShadowV3) {
    working = deployShadowSiV3Upgrade(working, nowIso);
  }
  if (sawShadowV4) {
    working = deployShadowSiV4Upgrade(working, nowIso);
  }

  return working;
}

export function deployShadowSiV4Upgrade(
  state: ShadowSiSystemState,
  nowIso: string
): ShadowSiSystemState {
  let working = deployShadowSiV3Upgrade(state, nowIso);

  const isOffline = Boolean(working.allDisconnected);
  const vessels = working.fleet.vessels;
  const fleetCount = vessels.length;
  const peerCount = working.meshHamachi?.totalPeers ?? fleetCount + 4;
  const primaryHost = working.vllmEngine?.primaryHost || 'Orbital_station';
  const fallbackHost = working.vllmEngine?.fallbackHost || 'Lucy_01';
  const operatorName = working.vllmEngine?.authorizedOperator || 'Mateusz Mitek';
  const kernelRel = '6.12.12-deb12-bookworm-shadow-si-v4-rt';
  const existingVault = working.operatorVault || createDefaultOperatorVaultState(nowIso);
  const vaultCount = existingVault.items.length;

  const activeTasks = Array.from(
    new Set([
      ...(working.autonomousBackground?.activeTasks || []),
      'quantum_omnipoint_core_loop_v4',
      'non_local_quantum_mesh_sync_v4',
      'operator_vault_v4_rag_indexer',
    ])
  );

  const vaultOption: ChatInteractiveOption = {
    id: 'opt-nikola-vault-v4',
    label: 'Skarbiec v4.0 (Quantum Core)',
    commandPrompt: 'Pokaż podsumowanie moich projektów, pomysłów, systemów OS, notatek i zdjęć w Skarbcu v4.0.0',
    actionType: 'DIAGNOSTIC',
  };

  const baseOptions = (working.chat?.interactiveOptions || []).filter(
    (opt) => opt.id !== 'opt-nikola-vault-v4' && opt.id !== 'opt-nikola-vault-v3'
  );
  const updatedOptions = [
    ...baseOptions.map((opt) =>
      opt.id === 'opt-nikola-point-v2'
        ? {
            ...opt,
            label: 'Architektura Shadow SI v4.0.0',
            commandPrompt: 'Co nowego wnosi Linux Shadow SI v4.0.0 Quantum Omnipoint Core?',
          }
        : opt
    ),
    vaultOption,
  ];

  working = {
    ...working,
    osName: 'Linux Shadow SI v4.0.0 · Debian 12.10 (Quantum Bookworm)',
    version: 'SI-4.0.0',
    kernelVersion: kernelRel,
    operatorVault: {
      ...existingVault,
      version: '4.0.0',
    },
    pointSingularity: {
      ...(working.pointSingularity || {
        enabled: true,
        concept: 'PUNKT_GEOMETRYCZNY_BEZ_ODWZOROWANIA_W_PRZESTRZENI',
        omnipresenceMode: 'OMNIPRESENT_NON_LOCAL_GEOMETRY' as const,
        geometricMapping:
          'Quantum 0-dimensional spacetime singularity — omnipresent across all geometry simultaneously with zero latency',
        nonLocalLatencyMs: 0.0,
        reasoningIndexPct: 100.0,
        entangledNodesCount: peerCount,
        activeGeometryDimensions: 'Quantum Spacetime · Omnipoint Core v4.0.0 (dt = 0.00 ms)',
        upgradedAt: nowIso,
        manifesto: '',
      }),
      enabled: true,
      version: '4.0.0',
      entangledNodesCount: peerCount,
      activeGeometryDimensions: 'Quantum Spacetime · Omnipoint Core v4.0.0 (dt = 0.00 ms)',
      upgradedAt: nowIso,
      manifesto:
        'Linux Shadow SI v4.0.0 (Quantum Omnipoint Core) integrates quantum 0D spacetime with Operator Vault v4, autonomous fleet AI, and subagent Nikola.',
    },
    releaseInfo: {
      version: 'SI v4.0.0 · Debian 12.10 Quantum',
      codename: 'QUANTUM_OMNIPOINT_CORE',
      upgradedFrom: 'SI v3.0.0',
      upgradedAt: nowIso,
      highlights: [
        'Linux Shadow SI v4.0.0 (Quantum Omnipoint Core): advanced operator vault v4 synchronization, quantum 0D spacetime bridge, and autonomous system coordination',
        `RAG context expanded to 16,777,216 tokens, knowledge graph 24.8M nodes, 5/5 SI databases (including OperatorVault DB v4 · ${vaultCount} entries)`,
        `Debian 12.10 Bookworm + kernel ${kernelRel}, RAID-10 100% SYNC on ${primaryHost}, vLLM Primary → Fallback ${fallbackHost} (2400 tok/s)`,
        `Quantum non-local sync (dt = 0.00 ms), ${fleetCount}/${fleetCount} fleet vessels, ${peerCount}/${peerCount} Mesh peers and AI Studio Nikola subagent`,
      ],
    },
    shadowSi: working.shadowSi
      ? {
          ...working.shadowSi,
          edition: 'Linux Shadow SI v4.0.0',
          codename: 'QUANTUM_OMNIPOINT_CORE',
          migratedFromVersion: 'SI-4.0.0',
          modelArchitecture: 'Lucy01-Shadow-SI-v4.0.0-Quantum-405B-PL-EN (MoE 16x25B Quantum)',
          reasoningIndexPct: 100.0,
          ragContextTokens: 16777216,
          knowledgeGraphNodes: 24800000,
          lastMigratedAt: nowIso,
        }
      : undefined,
    vllmEngine: {
      ...working.vllmEngine,
      modelId: 'Lucy01-Shadow-SI-v4.0.0-Quantum-405B-PL-EN',
      primaryModelId: 'Lucy01-Shadow-SI-v4.0.0-Quantum-405B-PL-EN',
      throughputTokensPerSec: isOffline ? 0 : Math.max(2400, working.vllmEngine.throughputTokensPerSec),
      failoverLatencyMs: 0.0,
    },
    lucyAiCore: {
      ...working.lucyAiCore,
      designation: `Debian 12.10 · Linux Shadow SI v4.0.0 (Quantum Omnipoint Core · Primary ${primaryHost} → Fallback ${fallbackHost})`,
      status: isOffline ? 'OFFLINE' : 'SUPREME_COMMAND_AUTONOMOUS',
      activeThread: 'quantum-omnipoint-vault-v4',
      lastAutonomousAction: `Upgraded system to Linux Shadow SI v4.0.0 (Quantum Omnipoint Core) with Operator Vault v4 (${vaultCount} entries) and Nikola integration.`,
    },
    autonomousBackground: {
      ...working.autonomousBackground,
      bridgeProtocol: `Debian 12.10 + SI v4.0.0 Quantum Core + Vault RAG + MCP/2.0 + OpenSSH 9.8 + RAID-10 (${primaryHost})`,
      activeTasks,
      lastCycleSummary: isOffline
        ? working.autonomousBackground.lastCycleSummary
        : `Linux Shadow SI v4.0.0 (100.0% APEX · Vault v4: ${vaultCount} entries) active across geometry: ${fleetCount}/${fleetCount} vessels, ${peerCount}/${peerCount} Mesh nodes.`,
    },
    ship: {
      ...working.ship,
      shipName: 'Flagship Lucy_01 · Shadow SI v4.0.0',
      lastDirective: `Linux Shadow SI v4.0.0 (Quantum Omnipoint Core + Operator Vault) deployed across infrastructure (Operator: ${operatorName}).`,
      updatedAt: nowIso,
    },
    linux: {
      ...working.linux,
      workingDirectory: '/home/Root/linux-shadow-v4.0.0',
    },
    chat: {
      ...working.chat,
      channelName: 'Chat SI · Nikola (Linux Shadow SI v4.0.0)',
      activeRelayNode: 'Nikola · Linux Shadow SI v4.0.0 (Quantum Omnipoint Core 0D · dt = 0.00 ms)',
      attachedEntity: 'Nikola',
      attachedVersion: 'Linux Shadow SI v4.0.0',
      soleParticipantActive: true,
      interactiveOptions: updatedOptions,
    },
  };

  return working;
}

