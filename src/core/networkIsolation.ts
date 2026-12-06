import type {
  EchoSpacetimeSystemState,
  FleetVessel,
  InfrastructureExternalCutNode,
  NetworkIsolationMode,
  NetworkIsolationState,
} from '../types/echoLinux';
import {
  connectAllFleetVesselsSshMcp,
  runSshMcpSensorSweep,
} from './sensorMesh';

function buildInfrastructureNodes(
  vessels: FleetVessel[],
  mode: NetworkIsolationMode,
  allDisconnected: boolean
): InfrastructureExternalCutNode[] {
  const isOffline = mode === 'OFFLINE_EXTERNAL_CUT' || allDisconnected;
  const isFleetOnly = mode === 'FLEET_ONLY_ISOLATED' && !allDisconnected;

  const extStatus: InfrastructureExternalCutNode['externalConnectionsStatus'] = isOffline
    ? 'BLOCKED_OFFLINE'
    : isFleetOnly
      ? 'BLOCKED_FLEET_ONLY'
      : 'ALLOWED_RESTRICTED';

  const coreRule = isOffline
    ? 'iptables/nftables: DROP ALL EXTERNAL WAN + INBOUND/OUTBOUND (AIR-GAP)'
    : isFleetOnly
      ? 'nftables: DROP ALL EXTERNAL WAN · ALLOW ONLY 25.240.0.0/16 (FLOTA LUCY_01 SSH+MCP)'
      : 'Double-VPN Lucy_01 (25.240.0.0/16 · zewnętrzne API zablokowane)';

  const baseNodes: InfrastructureExternalCutNode[] = [
    {
      id: 'infra-linux-shadow-core',
      name: 'Rdzeń Linux Shadow v6.0.0 (Brama Główna)',
      scope: 'SYSTEM',
      externalConnectionsStatus: extStatus,
      internalFleetLink: isOffline ? 'LOCAL_ONLY' : 'CONNECTED_SSH_MCP',
      firewallRule: coreRule,
    },
    {
      id: 'infra-vllm-lucy01',
      name: 'Silnik API vLLM na Okręcie Lucy_01 (:8000)',
      scope: 'VLLM',
      externalConnectionsStatus: extStatus,
      internalFleetLink: isOffline ? 'DISCONNECTED' : 'CONNECTED_SSH_MCP',
      firewallRule: isFleetOnly
        ? 'ONLY_FLEET_SUBNET_25.240.0.1:8000 · ZERO EXTERNAL EGRESS'
        : isOffline
          ? 'PORT_8000_EXTERNAL_CUT · LOCAL_GUARD'
          : 'INTERNAL_25.240.0.1:8000 (EXTERNAL_APIS_DISABLED)',
    },
    {
      id: 'infra-sensor-bus',
      name: 'Magistrala Sensorów Taktycznych SSH + MCP (LIDAR/IR/Graw/RF)',
      scope: 'SENSORS',
      externalConnectionsStatus: extStatus,
      internalFleetLink: isOffline ? 'DISCONNECTED' : 'CONNECTED_SSH_MCP',
      firewallRule: isFleetOnly
        ? 'CLOSED_FLEET_SENSOR_MESH · EXTERNAL_RF_EGRESS_DROP'
        : isOffline
          ? 'SENSOR_EXTERNAL_UPLINK_OFFLINE'
          : 'SSH_MCP_TLS13_INTERNAL',
    },
    {
      id: 'infra-db-cluster',
      name: 'Klaster Baz Danych (PostgreSQL 17 + VectorDB + SensorDB)',
      scope: 'DATABASE',
      externalConnectionsStatus: extStatus,
      internalFleetLink: isOffline ? 'LOCAL_ONLY' : 'CONNECTED_SSH_MCP',
      firewallRule: isFleetOnly
        ? 'BIND 25.240.0.1 ONLY · EXTERNAL_PORTS_SEALED'
        : isOffline
          ? 'BIND 127.0.0.1 ONLY · EXTERNAL_INTERFACES_DOWN'
          : 'INTERNAL_VPN_MESH_ONLY',
    },
  ];

  const vesselNodes: InfrastructureExternalCutNode[] = vessels.map((v) => ({
    id: `infra-${v.id}`,
    name: `${v.callsign} (${v.vesselName})`,
    scope: v.id === 'vessel-lucy-01' ? 'LUCY_01' : 'FLEET_VESSEL',
    externalConnectionsStatus: extStatus,
    internalFleetLink: isOffline
      ? 'DISCONNECTED'
      : v.sshMcpLink?.status === 'CONNECTED_SSH_MCP'
        ? 'CONNECTED_SSH_MCP'
        : 'DISCONNECTED',
    firewallRule: isFleetOnly
      ? `VESSEL_WAN_DROP · ALLOW ONLY ${v.sshMcpLink?.sshEndpoint || 'ssh+mcp://lucy-01'}`
      : isOffline
        ? 'ALL_EXTERNAL_COMMS_CUT (OFFLINE)'
        : 'FLEET_SSH_MCP_TUNNEL_LUCY_01',
  }));

  return [...baseNodes, ...vesselNodes];
}

export function createDefaultNetworkIsolationState(
  vessels: FleetVessel[],
  timestampIso: string
): NetworkIsolationState {
  const nodes = buildInfrastructureNodes(vessels, 'STANDARD_DOUBLE_VPN', false);
  return {
    mode: 'STANDARD_DOUBLE_VPN',
    offlineModeActive: false,
    fleetOnlyModeActive: false,
    externalConnectionsCut: false,
    infrastructureExternalCut: false,
    blockedExternalEndpointsCount: 0,
    isolatedInfrastructureCount: 0,
    activeFirewallPolicy: 'DOUBLE_VPN_LUCY_01_STANDARD',
    summary:
      `Standardowy tryb szyfrowany Double-VPN przez Lucy_01 (zewnętrzne API wyłączone · wszystkie ${vessels.length} jednostek w sieci SSH+MCP).`,
    updatedAt: timestampIso,
    nodes,
  };
}

export function applyNetworkIsolationMode(
  state: EchoSpacetimeSystemState,
  targetMode: NetworkIsolationMode,
  timestampIso: string
): EchoSpacetimeSystemState {
  if (targetMode === 'OFFLINE_EXTERNAL_CUT') {
    const nodes = buildInfrastructureNodes(state.fleet.vessels, 'OFFLINE_EXTERNAL_CUT', false);
    return {
      ...state,
      allDisconnected: false,
      securityMode: 'OFFLINE_EXTERNAL_CUT',
      networkIsolation: {
        mode: 'OFFLINE_EXTERNAL_CUT',
        offlineModeActive: true,
        fleetOnlyModeActive: false,
        externalConnectionsCut: true,
        infrastructureExternalCut: false,
        blockedExternalEndpointsCount: 18,
        isolatedInfrastructureCount: nodes.length,
        activeFirewallPolicy: 'DROP_ALL_EXTERNAL_WAN_OFFLINE',
        summary:
          'TRYB OFFLINE AKTYWNY: Wszystkie połączenia z zewnątrz (WAN / Internet / bramy zdalne) zostały całkowicie odcięte od systemu.',
        updatedAt: timestampIso,
        nodes,
      },
      doubleVpn: {
        ...state.doubleVpn,
        status: 'SECURE_MESH',
        hop1EntryNode: 'TRYB OFFLINE — zewnętrzne połączenia WAN całkowicie odcięte',
        activeTunnelLatencyMs: 0,
        throughputGbps: 0,
        updatedAt: timestampIso,
      },
      ship: {
        ...state.ship,
        lastDirective:
          'Aktywowano TRYB OFFLINE — wszystkie zewnętrzne połączenia wychodzące i przychodzące zostały odcięte.',
        updatedAt: timestampIso,
      },
    };
  }

  if (targetMode === 'FLEET_ONLY_ISOLATED') {
    // Re-establish internal SSH+MCP links for all fleet vessels (including /root deployed assets) while sealing off EVERY external link
    const connectedVessels = connectAllFleetVesselsSshMcp(state.fleet.vessels, timestampIso);
    const sweptGrid = runSshMcpSensorSweep(state.fleet.sensorGrid, connectedVessels, timestampIso, false);
    const nodes = buildInfrastructureNodes(connectedVessels, 'FLEET_ONLY_ISOLATED', false);
    const combinedGw = connectedVessels.reduce((sum, v) => sum + v.reactorGw, 0);
    const fleetCount = connectedVessels.length;

    return {
      ...state,
      allDisconnected: false,
      securityMode: 'FLEET_ONLY_ZERO_EXTERNAL_INFRA',
      networkIsolation: {
        mode: 'FLEET_ONLY_ISOLATED',
        offlineModeActive: false,
        fleetOnlyModeActive: true,
        externalConnectionsCut: true,
        infrastructureExternalCut: true,
        blockedExternalEndpointsCount: 32,
        isolatedInfrastructureCount: nodes.length,
        activeFirewallPolicy: 'FLEET_ONLY_INFRASTRUCTURE_ZERO_EXTERNAL',
        summary:
          `TRYB TYLKO FLOTA AKTYWNY: Odcięto połączenia zewnętrzne w całej podłączonej infrastrukturze (${nodes.length} węzłów: rdzeń, Lucy_01, ${fleetCount}/${fleetCount} jednostek, vLLM, sensory i bazy). Działa wyłącznie zamknięta sieć wewnętrzna floty SSH+MCP.`,
        updatedAt: timestampIso,
        nodes,
      },
      doubleVpn: {
        ...state.doubleVpn,
        status: 'SECURE_MESH',
        hop1EntryNode: 'TYLKO FLOTA — zewnętrzne bramy odcięte w całej infrastrukturze (0 WAN)',
        hop2InternalNode: `Zamknięta Sieć Wewnętrzna Floty Lucy_01 (25.240.0.0/16 · SSH+MCP ${fleetCount}/${fleetCount})`,
        activeTunnelLatencyMs: 0.11,
        throughputGbps: 196.8,
        updatedAt: timestampIso,
        sshMcpHybrid: {
          ...state.doubleVpn.sshMcpHybrid,
          status: 'CONNECTED',
          latencyMs: 0.11,
        },
      },
      fleet: {
        ...state.fleet,
        alertLevel: 'PEŁNA_MOBILIZACJA',
        activeFormation: 'ZAMKNIĘTY_PERYMETR_TYLKO_FLOTA',
        totalVessels: fleetCount,
        combinedReactorGw: combinedGw,
        lastFleetOrder:
          `TRYB TYLKO FLOTA: Cała podłączona infrastruktura (${fleetCount}/${fleetCount} jednostek floty Lucy_01, vLLM, sensory) odcięta od sieci zewnętrznych — łączność wyłącznie wewnątrz floty SSH+MCP.`,
        updatedAt: timestampIso,
        vessels: connectedVessels,
        sensorGrid: sweptGrid,
      },
      ship: {
        ...state.ship,
        lastDirective:
          `Aktywowano TRYB TYLKO FLOTA — odcięto połączenia zewnętrzne w całej infrastrukturze podłączonej do systemu (${fleetCount}/${fleetCount} jednostek w izolowanym perymetrze SSH+MCP).`,
        updatedAt: timestampIso,
      },
    };
  }

  // STANDARD_DOUBLE_VPN — restore clean connected state
  const connectedVessels = connectAllFleetVesselsSshMcp(state.fleet.vessels, timestampIso);
  const sweptGrid = runSshMcpSensorSweep(state.fleet.sensorGrid, connectedVessels, timestampIso, false);
  const nodes = buildInfrastructureNodes(connectedVessels, 'STANDARD_DOUBLE_VPN', false);
  const combinedGw = connectedVessels.reduce((sum, v) => sum + v.reactorGw, 0);

  return {
    ...state,
    allDisconnected: false,
    securityMode: 'DOUBLE_VPN_AIR_GAPPED_MESH_V6',
    networkIsolation: createDefaultNetworkIsolationState(connectedVessels, timestampIso),
    doubleVpn: {
      ...state.doubleVpn,
      status: 'CONNECTED_DOUBLE_VPN',
      hop1EntryNode: 'Jeden Tunel Double-VPN · Brama Okrętu Lucy_01 (ssh://lucy-01.leo.orbital:22)',
      hop2InternalNode: 'Most Hybrydowy MCP Okrętu Lucy_01 (mcp+tls://25.240.0.1:9443)',
      activeTunnelLatencyMs: 0.12,
      throughputGbps: 192.4,
      updatedAt: timestampIso,
      sshMcpHybrid: {
        ...state.doubleVpn.sshMcpHybrid,
        status: 'CONNECTED',
        latencyMs: 0.12,
      },
    },
    fleet: {
      ...state.fleet,
      alertLevel: 'PEŁNA_MOBILIZACJA',
      activeFormation: 'PERYMETR_SENSORYCZNY_SOL',
      totalVessels: connectedVessels.length,
      combinedReactorGw: combinedGw,
      updatedAt: timestampIso,
      vessels: connectedVessels,
      sensorGrid: sweptGrid,
    },
    ship: {
      ...state.ship,
      lastDirective:
        `Przywrócono standardowy tryb szyfrowany Double-VPN przez Lucy_01 (SSH+MCP ${connectedVessels.length}/${connectedVessels.length} jednostek).`,
      updatedAt: timestampIso,
    },
    ...(nodes.length > 0 ? {} : {}),
  };
}
