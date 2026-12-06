import type {
  FleetVessel,
  HamachiProtocolVersion,
  HamachiVersionProfile,
  MeshHamachiAppState,
  MeshHamachiPeer,
  MeshHamachiTopology,
  NetworkIsolationMode,
} from '../types/echoLinux';

export const ALLOWED_MESH_TOPOLOGIES = new Set<MeshHamachiTopology>([
  'FULL_MESH',
  'HUB_AND_SPOKE',
  'GATEWAY_BRIDGE',
]);

export const ALLOWED_HAMACHI_VERSIONS = new Set<HamachiProtocolVersion>([
  'HAMACHI_1X_LEGACY_UDP',
  'HAMACHI_2X_MESH_TUNNEL',
  'HAMACHI_3X_GATEWAY_HUB',
  'SHADOW_MESH_V6_P2P',
]);

export function computeMeshLinkCount(peerCount: number, topology: MeshHamachiTopology): number {
  if (peerCount <= 1) return 0;
  if (topology === 'FULL_MESH') {
    return Math.floor((peerCount * (peerCount - 1)) / 2);
  }
  if (topology === 'GATEWAY_BRIDGE') {
    // Dual-gateway redundant bridge (Core + Lucy_01 to all peers)
    return Math.max(peerCount - 1, (peerCount - 2) * 2 + 1);
  }
  // HUB_AND_SPOKE (via Lucy_01 Hub)
  return peerCount - 1;
}

function computePeerLinkedCount(
  peerIndex: number,
  totalPeers: number,
  topology: MeshHamachiTopology,
  isOffline: boolean
): number {
  if (isOffline || totalPeers <= 1) return 0;
  if (topology === 'FULL_MESH') return totalPeers - 1;
  if (topology === 'GATEWAY_BRIDGE') {
    // Index 0 (Core) and Index 4 (Lucy_01) act as dual gateways
    return peerIndex === 0 || peerIndex === 4 ? totalPeers - 1 : 2;
  }
  // HUB_AND_SPOKE: Lucy_01 (index 4) is hub
  return peerIndex === 4 ? totalPeers - 1 : 1;
}

function createVersionProfiles(peerCount: number): HamachiVersionProfile[] {
  return [
    {
      version: 'HAMACHI_1X_LEGACY_UDP',
      shortLabel: 'Hamachi 1.x',
      label: 'Hamachi 1.x Classic P2P (UDP NAT-Traversal)',
      subnetCidr: '5.240.0.0/16',
      cipherSuite: 'AES-256-CBC + RSA-2048 Classic Handshake',
      enabled: true,
      compatiblePeers: peerCount,
      roleSummary: 'Bezpośrednie tunele P2P klasycznej podsieci 5.x (kompatybilność wsteczna ze wszystkimi węzłami).',
    },
    {
      version: 'HAMACHI_2X_MESH_TUNNEL',
      shortLabel: 'Hamachi 2.x',
      label: 'Hamachi 2.x Managed Mesh (25.x Virtual LAN)',
      subnetCidr: '25.240.0.0/16',
      cipherSuite: 'AES-256-GCM + TLS 1.3 Mesh Control',
      enabled: true,
      compatiblePeers: peerCount,
      roleSummary: 'Główna sieć wirtualna 25.240.0.0/16 spinająca Linux Shadow v6.0.0 z Lucy_01 i całą flotą.',
    },
    {
      version: 'HAMACHI_3X_GATEWAY_HUB',
      shortLabel: 'Hamachi 3.x',
      label: 'Hamachi 3.x Gateway & Hub-Spoke Dual-Stack (IPv6)',
      subnetCidr: '2620:9b::240/64',
      cipherSuite: 'ChaCha20-Poly1305 + Mutual Ed25519 Gateway',
      enabled: true,
      compatiblePeers: peerCount,
      roleSummary: 'Mostowanie bramowe IPv6/IPv4 oraz przełączanie awaryjne Hub-and-Spoke między sektorami orbitalnymi.',
    },
    {
      version: 'SHADOW_MESH_V6_P2P',
      shortLabel: 'ShadowMesh v6',
      label: 'ShadowMesh v6 Omni-Bridge (SSH + MCP + WireGuard)',
      subnetCidr: '10.240.0.0/16',
      cipherSuite: 'Noise_IKpsk2 + OpenSSH 9.8 Ed25519 + MCP/2.0',
      enabled: true,
      compatiblePeers: peerCount,
      roleSummary: 'Natywna warstwa kratowa zero-hop wbudowana w jądro Linux Shadow v6.0.0 dla całej infrastruktury.',
    },
  ];
}

function buildMeshPeers(
  vessels: FleetVessel[],
  topology: MeshHamachiTopology,
  enabledVersions: HamachiProtocolVersion[],
  statusMode: 'ACTIVE_FULL_MESH' | 'FLEET_ISOLATED_MESH' | 'OFFLINE',
  nowIso: string
): MeshHamachiPeer[] {
  const isOffline = statusMode === 'OFFLINE';
  const peerStatus: MeshHamachiPeer['status'] = isOffline
    ? 'OFFLINE'
    : statusMode === 'FLEET_ISOLATED_MESH'
      ? 'ISOLATED_FLEET_MESH'
      : 'ONLINE_DIRECT_MESH';

  const corePeersMeta: Array<{
    id: string;
    callsign: string;
    name: string;
    scope: MeshHamachiPeer['scope'];
    octet: number;
    latencyMs: number;
    rxMbps: number;
    txMbps: number;
  }> = [
    {
      id: 'mesh-linux-shadow-core',
      callsign: 'SHADOW-CORE',
      name: 'Rdzeń Linux Shadow v6.0.0',
      scope: 'SYSTEM',
      octet: 1,
      latencyMs: 0.04,
      rxMbps: 9840,
      txMbps: 9620,
    },
    {
      id: 'mesh-vllm-lucy01',
      callsign: 'VLLM-8000',
      name: 'Jedyny Silnik API vLLM (Lucy_01 :8000)',
      scope: 'VLLM',
      octet: 2,
      latencyMs: 0.11,
      rxMbps: 6420,
      txMbps: 7180,
    },
    {
      id: 'mesh-sensor-bus',
      callsign: 'SENSOR-BUS',
      name: 'Magistrala Sensorów SSH+MCP (10 kontaktów)',
      scope: 'SENSORS',
      octet: 3,
      latencyMs: 0.14,
      rxMbps: 4120,
      txMbps: 3980,
    },
    {
      id: 'mesh-db-cluster',
      callsign: 'DB-CLUSTER',
      name: 'Klaster PostgreSQL 17 + VectorDB + SensorDB',
      scope: 'DATABASE',
      octet: 4,
      latencyMs: 0.09,
      rxMbps: 5340,
      txMbps: 4890,
    },
  ];

  const totalPeers = corePeersMeta.length + vessels.length;

  const corePeers: MeshHamachiPeer[] = corePeersMeta.map((meta, idx) => ({
    id: meta.id,
    callsign: meta.callsign,
    name: meta.name,
    scope: meta.scope,
    hamachiV1Ip: `5.240.0.${meta.octet}`,
    hamachiV2Ip: `25.240.0.${meta.octet}`,
    hamachiV3Ipv6: `2620:9b::240:${meta.octet}`,
    meshOverlayIp: `10.240.0.${meta.octet}`,
    activeVersions: isOffline ? [] : [...enabledVersions],
    status: peerStatus,
    latencyMs: isOffline ? 0 : meta.latencyMs,
    peersLinked: computePeerLinkedCount(idx, totalPeers, topology, isOffline),
    rxMbps: isOffline ? 0 : meta.rxMbps,
    txMbps: isOffline ? 0 : meta.txMbps,
    lastSyncAt: nowIso,
  }));

  const vesselPeers: MeshHamachiPeer[] = vessels.map((v, vIdx) => {
    const idx = corePeersMeta.length + vIdx;
    const octet = 10 + vIdx;
    const baseLat = v.sshMcpLink?.latencyMs || 0.25 + vIdx * 0.2;
    return {
      id: `mesh-${v.id}`,
      callsign: v.callsign,
      name: v.vesselName,
      scope: v.id === 'vessel-lucy-01' ? 'LUCY_01' : 'FLEET_VESSEL',
      hamachiV1Ip: `5.240.0.${octet}`,
      hamachiV2Ip: `25.240.0.${octet}`,
      hamachiV3Ipv6: `2620:9b::240:${octet}`,
      meshOverlayIp: `10.240.0.${octet}`,
      activeVersions: isOffline ? [] : [...enabledVersions],
      status: peerStatus,
      latencyMs: isOffline ? 0 : Number(baseLat.toFixed(2)),
      peersLinked: computePeerLinkedCount(idx, totalPeers, topology, isOffline),
      rxMbps: isOffline ? 0 : Math.round(2400 + (v.reactorGw || 800) * 1.8),
      txMbps: isOffline ? 0 : Math.round(2100 + (v.reactorGw || 800) * 1.6),
      lastSyncAt: nowIso,
    };
  });

  return [...corePeers, ...vesselPeers];
}

export function createDefaultMeshHamachiState(
  vessels: FleetVessel[],
  nowIso: string,
  fleetOnlyActive = false
): MeshHamachiAppState {
  const topology: MeshHamachiTopology = 'FULL_MESH';
  const totalPeers = 4 + vessels.length;
  const profiles = createVersionProfiles(totalPeers);
  const enabledVersions = profiles.filter((p) => p.enabled).map((p) => p.version);
  const status: MeshHamachiAppState['status'] = fleetOnlyActive
    ? 'FLEET_ISOLATED_MESH'
    : 'ACTIVE_FULL_MESH';
  const peers = buildMeshPeers(vessels, topology, enabledVersions, status, nowIso);

  return {
    appName: 'ShadowMesh · Hamachi Omni-Mesh v6.0',
    networkId: 'SHADOW-LUCY01-25-240-MESH',
    topology,
    status,
    totalPeers: peers.length,
    onlinePeers: peers.length,
    activeMeshLinks: computeMeshLinkCount(peers.length, topology),
    syncCycles: 1,
    lastDeployedAt: nowIso,
    versionProfiles: profiles,
    peers,
  };
}

export function setMeshTopology(
  mesh: MeshHamachiAppState,
  topology: MeshHamachiTopology,
  nowIso: string
): MeshHamachiAppState {
  const isOffline = mesh.status === 'OFFLINE';
  const updatedPeers = mesh.peers.map((peer, idx) => ({
    ...peer,
    peersLinked: computePeerLinkedCount(idx, mesh.peers.length, topology, isOffline),
    lastSyncAt: nowIso,
  }));
  return {
    ...mesh,
    topology,
    activeMeshLinks: isOffline ? 0 : computeMeshLinkCount(updatedPeers.length, topology),
    lastDeployedAt: nowIso,
    peers: updatedPeers,
  };
}

export function toggleHamachiVersion(
  mesh: MeshHamachiAppState,
  version: HamachiProtocolVersion,
  enabled: boolean,
  nowIso: string
): MeshHamachiAppState {
  const currentlyEnabled = mesh.versionProfiles.filter((p) => p.enabled);
  // Keep at least one protocol layer active so the mesh remains reachable
  if (!enabled && currentlyEnabled.length <= 1 && currentlyEnabled[0]?.version === version) {
    return mesh;
  }

  const nextProfiles = mesh.versionProfiles.map((p) =>
    p.version === version
      ? {
          ...p,
          enabled,
          compatiblePeers: enabled ? mesh.peers.length : 0,
        }
      : p
  );
  const enabledVersions = nextProfiles.filter((p) => p.enabled).map((p) => p.version);
  const isOffline = mesh.status === 'OFFLINE';

  return {
    ...mesh,
    versionProfiles: nextProfiles,
    lastDeployedAt: nowIso,
    peers: mesh.peers.map((peer) => ({
      ...peer,
      activeVersions: isOffline ? [] : [...enabledVersions],
      lastSyncAt: nowIso,
    })),
  };
}

export function redeployMeshHamachiInfrastructure(
  mesh: MeshHamachiAppState | undefined,
  vessels: FleetVessel[],
  nowIso: string,
  fleetOnlyActive: boolean
): MeshHamachiAppState {
  const topology = mesh?.topology || 'FULL_MESH';
  const prevCycles = mesh?.syncCycles || 0;
  const totalPeers = 4 + vessels.length;
  const profiles = createVersionProfiles(totalPeers).map((defProfile) => {
    const existing = mesh?.versionProfiles.find((p) => p.version === defProfile.version);
    const isEnabled = existing ? existing.enabled : true;
    return {
      ...defProfile,
      enabled: isEnabled,
      compatiblePeers: isEnabled ? totalPeers : 0,
    };
  });
  const enabledVersions = profiles.filter((p) => p.enabled).map((p) => p.version);
  const status: MeshHamachiAppState['status'] = fleetOnlyActive
    ? 'FLEET_ISOLATED_MESH'
    : 'ACTIVE_FULL_MESH';
  const peers = buildMeshPeers(vessels, topology, enabledVersions, status, nowIso);

  return {
    appName: 'ShadowMesh · Hamachi Omni-Mesh v6.0',
    networkId: 'SHADOW-LUCY01-25-240-MESH',
    topology,
    status,
    totalPeers: peers.length,
    onlinePeers: peers.length,
    activeMeshLinks: computeMeshLinkCount(peers.length, topology),
    syncCycles: prevCycles + 1,
    lastDeployedAt: nowIso,
    versionProfiles: profiles,
    peers,
  };
}

export function syncMeshWithIsolationMode(
  mesh: MeshHamachiAppState | undefined,
  vessels: FleetVessel[],
  mode: NetworkIsolationMode,
  allDisconnected: boolean,
  nowIso: string
): MeshHamachiAppState {
  const base = mesh || createDefaultMeshHamachiState(vessels, nowIso, mode === 'FLEET_ONLY_ISOLATED');
  const isOffline = allDisconnected || mode === 'OFFLINE_EXTERNAL_CUT';
  const nextStatus: MeshHamachiAppState['status'] = isOffline
    ? 'OFFLINE'
    : mode === 'FLEET_ONLY_ISOLATED'
      ? 'FLEET_ISOLATED_MESH'
      : 'ACTIVE_FULL_MESH';
  const enabledVersions = base.versionProfiles.filter((p) => p.enabled).map((p) => p.version);
  const peers = buildMeshPeers(vessels, base.topology, enabledVersions, nextStatus, nowIso);

  return {
    ...base,
    status: nextStatus,
    totalPeers: peers.length,
    onlinePeers: isOffline ? 0 : peers.length,
    activeMeshLinks: isOffline ? 0 : computeMeshLinkCount(peers.length, base.topology),
    lastDeployedAt: nowIso,
    peers,
  };
}
