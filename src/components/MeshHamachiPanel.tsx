import React, { useMemo, useState } from 'react';
import type {
  HamachiProtocolVersion,
  MeshHamachiAppState,
  MeshHamachiPeer,
  MeshHamachiTopology,
} from '../types/systemState';

interface MeshHamachiPanelProps {
  mesh: MeshHamachiAppState;
  allDisconnected: boolean;
  isFleetOnlyMode: boolean;
  isOfflineMode: boolean;
  busy: boolean;
  onConfigureMesh: (payload: {
    topology?: MeshHamachiTopology;
    version?: HamachiProtocolVersion;
    enabled?: boolean;
  }) => void;
  onDeployMesh: () => void;
}

type ScopeFilter = 'ALL' | 'CORE' | 'FLEET';

const TOPOLOGY_OPTIONS: Array<{
  id: MeshHamachiTopology;
  label: string;
  desc: string;
}> = [
  { id: 'FULL_MESH', label: 'Full Mesh', desc: 'Każdy z każdym' },
  { id: 'HUB_AND_SPOKE', label: 'Hub & Spoke', desc: 'Koncentrator Lucy_01' },
  { id: 'GATEWAY_BRIDGE', label: 'Gateway Bridge', desc: 'Podwójna brama' },
];

const SCOPE_LABELS: Record<MeshHamachiPeer['scope'], string> = {
  SYSTEM: 'RDZEŃ OS',
  VLLM: 'SILNIK vLLM',
  SENSORS: 'SENSORY',
  DATABASE: 'BAZY DANYCH',
  LUCY_01: 'FLAGOWY',
  FLEET_VESSEL: 'FLOTA',
};

function getPeerStatusMeta(status: MeshHamachiPeer['status']): {
  label: string;
  textClass: string;
  dotColor: string;
} {
  if (status === 'ISOLATED_FLEET_MESH') {
    return {
      label: 'MESH · TYLKO FLOTA',
      textClass: 'text-amber-300',
      dotColor: '#fbbf24',
    };
  }
  if (status === 'ONLINE_DIRECT_MESH') {
    return {
      label: 'ONLINE · P2P MESH',
      textClass: 'text-emerald-400',
      dotColor: '#34d399',
    };
  }
  return {
    label: 'OFFLINE',
    textClass: 'text-rose-400',
    dotColor: '#fb7185',
  };
}

export const MeshHamachiPanel: React.FC<MeshHamachiPanelProps> = ({
  mesh,
  allDisconnected,
  isFleetOnlyMode,
  isOfflineMode,
  busy,
  onConfigureMesh,
  onDeployMesh,
}) => {
  const [selectedPeerId, setSelectedPeerId] = useState<string>(
    mesh.peers[4]?.id || mesh.peers[0]?.id || ''
  );
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('ALL');

  const enabledVersionsCount = useMemo(
    () => mesh.versionProfiles.filter((v) => v.enabled).length,
    [mesh.versionProfiles]
  );

  const selectedPeer = useMemo(
    () => mesh.peers.find((p) => p.id === selectedPeerId) || mesh.peers[0] || null,
    [mesh.peers, selectedPeerId]
  );

  const filteredPeers = useMemo(() => {
    if (scopeFilter === 'CORE') {
      return mesh.peers.filter(
        (p) => p.scope !== 'LUCY_01' && p.scope !== 'FLEET_VESSEL'
      );
    }
    if (scopeFilter === 'FLEET') {
      return mesh.peers.filter(
        (p) => p.scope === 'LUCY_01' || p.scope === 'FLEET_VESSEL'
      );
    }
    return mesh.peers;
  }, [mesh.peers, scopeFilter]);

  const coreCount = useMemo(
    () =>
      mesh.peers.filter((p) => p.scope !== 'LUCY_01' && p.scope !== 'FLEET_VESSEL')
        .length,
    [mesh.peers]
  );
  const fleetCount = mesh.peers.length - coreCount;

  // Deterministic coordinates for up to 12+ peers inside 640x380 SVG canvas
  const nodePositions = useMemo(() => {
    const map = new Map<string, { x: number; y: number; isGateway: boolean }>();
    const outerPeers: MeshHamachiPeer[] = [];

    mesh.peers.forEach((peer, idx) => {
      if (idx === 0) {
        map.set(peer.id, { x: 240, y: 190, isGateway: true });
      } else if (peer.scope === 'LUCY_01' || idx === 4) {
        map.set(peer.id, { x: 400, y: 190, isGateway: true });
      } else {
        outerPeers.push(peer);
      }
    });

    const count = Math.max(1, outerPeers.length);
    outerPeers.forEach((peer, i) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / count;
      const x = Math.round(320 + Math.cos(angle) * 252);
      const y = Math.round(190 + Math.sin(angle) * 144);
      map.set(peer.id, { x, y, isGateway: false });
    });

    return map;
  }, [mesh.peers]);

  const edges = useMemo(() => {
    const list: Array<{ from: string; to: string; key: string }> = [];
    if (mesh.status === 'OFFLINE' || allDisconnected) return list;

    const coreId = mesh.peers[0]?.id;
    const lucyId = mesh.peers.find((p) => p.scope === 'LUCY_01')?.id || mesh.peers[4]?.id;

    if (mesh.topology === 'FULL_MESH') {
      for (let i = 0; i < mesh.peers.length; i += 1) {
        for (let j = i + 1; j < mesh.peers.length; j += 1) {
          list.push({
            from: mesh.peers[i].id,
            to: mesh.peers[j].id,
            key: `${mesh.peers[i].id}--${mesh.peers[j].id}`,
          });
        }
      }
    } else if (mesh.topology === 'HUB_AND_SPOKE' && lucyId) {
      mesh.peers.forEach((p) => {
        if (p.id !== lucyId) {
          list.push({ from: lucyId, to: p.id, key: `${lucyId}--${p.id}` });
        }
      });
    } else if (mesh.topology === 'GATEWAY_BRIDGE' && coreId && lucyId) {
      list.push({ from: coreId, to: lucyId, key: `${coreId}--${lucyId}` });
      mesh.peers.forEach((p) => {
        if (p.id !== coreId && p.id !== lucyId) {
          list.push({ from: coreId, to: p.id, key: `${coreId}--${p.id}` });
          list.push({ from: lucyId, to: p.id, key: `${lucyId}--${p.id}` });
        }
      });
    }

    return list;
  }, [mesh.peers, mesh.topology, mesh.status, allDisconnected]);

  const isMeshOffline = mesh.status === 'OFFLINE' || allDisconnected;

  return (
    <div className="lg:col-span-12 flex flex-col gap-6">
      {/* Main Container Card */}
      <div className="bg-[#0f131d] border border-slate-800 rounded-xl p-6 flex flex-col gap-6">
        {/* Top Bar */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-100">
              {mesh.appName}
            </h1>
            <p className="text-xs font-mono text-slate-400 tabular-nums">
              Sieć: <span className="text-cyan-300">{mesh.networkId}</span> · Topologia:{' '}
              <span className="text-slate-200">{mesh.topology}</span> · Cykl wdrożenia:{' '}
              <span className="text-emerald-400">#{mesh.syncCycles}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="Topologia sieci Mesh Hamachi"
              className="inline-flex items-center bg-[#080b12] border border-slate-800 rounded-lg p-1 gap-1"
            >
              {TOPOLOGY_OPTIONS.map((opt) => {
                const active = mesh.topology === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={busy}
                    onClick={() => onConfigureMesh({ topology: opt.id })}
                    className={`px-3 py-1.5 rounded-md font-mono text-xs transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                      active
                        ? 'bg-cyan-500 text-slate-950 font-bold'
                        : 'text-slate-300 hover:text-slate-100 hover:bg-[#141a28]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={onDeployMesh}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold font-mono text-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              {busy ? 'Wdrażanie...' : 'Wdróż Mesh + Hamachi w infrastrukturze'}
            </button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
          <div className="bg-[#141a28] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Węzły w infrastrukturze</div>
            <div
              data-testid="mesh-peers-kpi"
              className={`text-xl font-bold mt-1 ${
                isMeshOffline
                  ? 'text-rose-400'
                  : isFleetOnlyMode
                    ? 'text-amber-300'
                    : 'text-emerald-400'
              }`}
            >
              {mesh.onlinePeers}/{mesh.totalPeers} online
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {coreCount} usługi rdzenia · {fleetCount} statków floty Lucy_01
            </div>
          </div>

          <div className="bg-[#141a28] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Aktywne łącza kratowe</div>
            <div
              data-testid="mesh-links-kpi"
              className="text-xl font-bold mt-1 text-cyan-400"
            >
              {mesh.activeMeshLinks} tuneli
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Tryb: {TOPOLOGY_OPTIONS.find((t) => t.id === mesh.topology)?.label}
            </div>
          </div>

          <div className="bg-[#141a28] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Wersje Hamachi + Mesh</div>
            <div
              data-testid="mesh-versions-kpi"
              className="text-xl font-bold mt-1 text-sky-400"
            >
              {enabledVersionsCount}/{mesh.versionProfiles.length} aktywne
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              1.x (5.x) · 2.x (25.x) · 3.x (IPv6) · v6 (10.x)
            </div>
          </div>

          <div className="bg-[#141a28] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Polityka obwodu sieci</div>
            <div
              className={`text-base font-bold mt-1.5 ${
                isMeshOffline || isOfflineMode
                  ? 'text-rose-400'
                  : isFleetOnlyMode
                    ? 'text-amber-300'
                    : 'text-emerald-400'
              }`}
            >
              {isMeshOffline || isOfflineMode
                ? 'OFFLINE / ODCIĘTY WAN'
                : isFleetOnlyMode
                  ? 'ZAMKNIĘTA FLOTA (SSH+MCP)'
                  : 'PEŁNY MESH DOUBLE-VPN'}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Zero zewnętrznych przekaźników WAN
            </div>
          </div>
        </div>

        {/* 2-Column Workspace: Interactive Topology SVG + 4 Hamachi Protocol Layers */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Live SVG Topology Graph */}
          <div className="lg:col-span-7 bg-[#080b12] border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="font-semibold text-slate-100">
                Stan konfiguracyjny/symulowany · {mesh.totalPeers} węzłów · {mesh.activeMeshLinks} łączy
              </span>
              <span className="text-slate-400">
                Kliknij dowolny węzeł, aby sprawdzić adresację 1.x / 2.x / 3.x / v6
              </span>
            </div>

            <div className="w-full overflow-hidden rounded-lg border border-slate-800/80 bg-[#05080f]">
              <svg
                viewBox="0 0 640 380"
                className="w-full h-[320px] sm:h-[360px] select-none"
                role="img"
                aria-label="Interaktywna mapa topologii sieci Mesh i Hamachi"
              >
                {/* Subtle tactical grid */}
                <defs>
                  <pattern
                    id="mesh-grid"
                    width="32"
                    height="32"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 32 0 L 0 0 0 32"
                      fill="none"
                      stroke="#131c2e"
                      strokeWidth="0.7"
                    />
                  </pattern>
                </defs>
                <rect width="640" height="380" fill="url(#mesh-grid)" />

                {/* Perimeter ring */}
                <ellipse
                  cx="320"
                  cy="190"
                  rx="252"
                  ry="144"
                  fill="none"
                  stroke={isFleetOnlyMode ? '#78350f' : '#164e63'}
                  strokeWidth="1"
                  strokeDasharray="4 6"
                  opacity="0.7"
                />

                {/* Mesh Edges */}
                {edges.map((edge) => {
                  const p1 = nodePositions.get(edge.from);
                  const p2 = nodePositions.get(edge.to);
                  if (!p1 || !p2) return null;
                  const isHighlighted =
                    selectedPeer &&
                    (edge.from === selectedPeer.id || edge.to === selectedPeer.id);
                  const strokeColor = isFleetOnlyMode
                    ? isHighlighted
                      ? '#fbbf24'
                      : '#92400e'
                    : isHighlighted
                      ? '#22d3ee'
                      : '#155e75';
                  return (
                    <line
                      key={edge.key}
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke={strokeColor}
                      strokeWidth={isHighlighted ? 1.8 : 0.85}
                      strokeOpacity={isHighlighted ? 0.92 : 0.34}
                    />
                  );
                })}

                {/* Peer Nodes */}
                {mesh.peers.map((peer) => {
                  const pos = nodePositions.get(peer.id);
                  if (!pos) return null;
                  const isSelected = selectedPeer?.id === peer.id;
                  const statusMeta = getPeerStatusMeta(peer.status);
                  const radius = pos.isGateway ? 12 : 8.5;
                  const labelOffsetY = pos.y < 190 ? -16 : 22;

                  return (
                    <g
                      key={peer.id}
                      onClick={() => setSelectedPeerId(peer.id)}
                      className="cursor-pointer"
                    >
                      {isSelected && (
                        <circle
                          cx={pos.x}
                          cy={pos.y}
                          r={radius + 6}
                          fill="none"
                          stroke="#22d3ee"
                          strokeWidth="1.6"
                          strokeDasharray="3 2"
                        />
                      )}
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={radius}
                        fill="#0b1120"
                        stroke={isSelected ? '#38bdf8' : statusMeta.dotColor}
                        strokeWidth={pos.isGateway ? 2.4 : 1.8}
                      />
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={pos.isGateway ? 4 : 3}
                        fill={statusMeta.dotColor}
                      />
                      <text
                        x={pos.x}
                        y={pos.y + labelOffsetY}
                        textAnchor="middle"
                        fill={isSelected ? '#e0f2fe' : '#cbd5e1'}
                        fontSize="10"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                        fontWeight={pos.isGateway || isSelected ? '700' : '500'}
                      >
                        {peer.callsign}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Selected Peer Inspector */}
            {selectedPeer && (
              <div className="bg-[#0f131d] border border-slate-800 rounded-lg p-3.5 font-mono text-xs space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-cyan-300 font-bold">{selectedPeer.callsign}</span>
                    <span className="text-slate-300">· {selectedPeer.name}</span>
                  </div>
                  <span className={`font-semibold ${getPeerStatusMeta(selectedPeer.status).textClass}`}>
                    {getPeerStatusMeta(selectedPeer.status).label}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                  <div className="bg-[#080b12] border border-slate-800/80 rounded-md p-2">
                    <div className="text-slate-400">Hamachi 1.x</div>
                    <div className="text-slate-100 mt-0.5">{selectedPeer.hamachiV1Ip}</div>
                  </div>
                  <div className="bg-[#080b12] border border-slate-800/80 rounded-md p-2">
                    <div className="text-slate-400">Hamachi 2.x</div>
                    <div className="text-cyan-300 mt-0.5">{selectedPeer.hamachiV2Ip}</div>
                  </div>
                  <div className="bg-[#080b12] border border-slate-800/80 rounded-md p-2">
                    <div className="text-slate-400">Hamachi 3.x</div>
                    <div className="text-sky-300 mt-0.5 truncate">{selectedPeer.hamachiV3Ipv6}</div>
                  </div>
                  <div className="bg-[#080b12] border border-slate-800/80 rounded-md p-2">
                    <div className="text-slate-400">ShadowMesh v6</div>
                    <div className="text-emerald-300 mt-0.5">{selectedPeer.meshOverlayIp}</div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 tabular-nums">
                  <span>
                    Łącza: <strong className="text-slate-200">{selectedPeer.peersLinked}</strong> · Latencja:{' '}
                    <strong className="text-slate-200">{selectedPeer.latencyMs} ms</strong>
                  </span>
                  <span>
                    Ruch: <strong className="text-emerald-300">↓ {selectedPeer.rxMbps} Mbps</strong> /{' '}
                    <strong className="text-sky-300">↑ {selectedPeer.txMbps} Mbps</strong>
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Right: All Hamachi Versions & ShadowMesh Layer Controls */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm text-slate-100">
                Warstwy protokołów Hamachi (1.x–3.x) i ShadowMesh v6
              </h2>
              <span className="font-mono text-[11px] text-slate-400">
                Min. 1 aktywna
              </span>
            </div>

            <div className="flex flex-col gap-3">
              {mesh.versionProfiles.map((profile) => {
                const isLastActive = profile.enabled && enabledVersionsCount <= 1;
                return (
                  <div
                    key={profile.version}
                    className={`rounded-xl border p-4 flex flex-col gap-2 transition-colors ${
                      profile.enabled
                        ? 'bg-[#141a28] border-slate-700/90'
                        : 'bg-[#0b0f18] border-slate-800/70 opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-cyan-300">
                            {profile.shortLabel}
                          </span>
                          <span className="font-mono text-[11px] text-emerald-400 tabular-nums">
                            {profile.subnetCidr}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-100 mt-0.5">
                          {profile.label}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busy || isLastActive}
                        title={
                          isLastActive
                            ? 'Co najmniej jedna warstwa protokołu musi pozostać aktywna'
                            : profile.enabled
                              ? 'Wyłącz warstwę w sieci Mesh'
                              : 'Włącz warstwę w sieci Mesh'
                        }
                        onClick={() =>
                          onConfigureMesh({
                            version: profile.version,
                            enabled: !profile.enabled,
                          })
                        }
                        className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-semibold border transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                          profile.enabled
                            ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/25'
                            : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {profile.enabled ? 'AKTYWNA' : 'WYŁĄCZONA'}
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {profile.roleSummary}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80 font-mono text-[11px] text-slate-400 tabular-nums">
                      <span>{profile.cipherSuite}</span>
                      <span className="text-slate-200">
                        Węzły: {profile.compatiblePeers}/{mesh.totalPeers}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Matrix: All 12 Infrastructure Peers */}
        <div className="space-y-3 pt-2 border-t border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-sm text-slate-100">
                Macierz węzłów infrastruktury Mesh &amp; Hamachi ({filteredPeers.length}/{mesh.totalPeers})
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Pełna wielowarstwowa adresacja wszystkich komponentów Shadow SI v3.0.0 oraz floty Lucy_01.
              </p>
            </div>

            <div className="inline-flex items-center bg-[#080b12] border border-slate-800 rounded-lg p-1 gap-1 font-mono text-xs">
              {(
                [
                  { id: 'ALL', label: `Wszystkie (${mesh.totalPeers})` },
                  { id: 'CORE', label: `Rdzeń (${coreCount})` },
                  { id: 'FLEET', label: `Flota Lucy_01 (${fleetCount})` },
                ] as Array<{ id: ScopeFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScopeFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    scopeFilter === tab.id
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#080b12]">
            <table className="w-full text-left border-collapse font-mono text-xs tabular-nums">
              <thead>
                <tr className="bg-[#141a28] text-slate-400 border-b border-slate-800 text-[11px]">
                  <th className="py-2.5 px-3 font-semibold">Węzeł</th>
                  <th className="py-2.5 px-3 font-semibold">Hamachi 1.x</th>
                  <th className="py-2.5 px-3 font-semibold">Hamachi 2.x</th>
                  <th className="py-2.5 px-3 font-semibold">Hamachi 3.x (IPv6)</th>
                  <th className="py-2.5 px-3 font-semibold">ShadowMesh v6</th>
                  <th className="py-2.5 px-3 font-semibold">Łącza / Ping</th>
                  <th className="py-2.5 px-3 font-semibold">Rx / Tx (Mbps)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredPeers.map((peer) => {
                  const statusMeta = getPeerStatusMeta(peer.status);
                  const isSelected = selectedPeer?.id === peer.id;
                  return (
                    <tr
                      key={peer.id}
                      onClick={() => setSelectedPeerId(peer.id)}
                      className={`transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-cyan-500/10'
                          : 'hover:bg-[#111726]'
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-100">
                          {peer.callsign}{' '}
                          <span className="text-[10px] text-slate-400 font-normal">
                            [{SCOPE_LABELS[peer.scope]}]
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[230px]">
                          {peer.name}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                        {peer.hamachiV1Ip}
                      </td>
                      <td className="py-2.5 px-3 text-cyan-300 whitespace-nowrap">
                        {peer.hamachiV2Ip}
                      </td>
                      <td className="py-2.5 px-3 text-sky-300 whitespace-nowrap">
                        {peer.hamachiV3Ipv6}
                      </td>
                      <td className="py-2.5 px-3 text-emerald-300 whitespace-nowrap">
                        {peer.meshOverlayIp}
                      </td>
                      <td className="py-2.5 px-3 text-slate-200 whitespace-nowrap">
                        {peer.peersLinked} · {peer.latencyMs} ms
                      </td>
                      <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                        {peer.rxMbps} / {peer.txMbps}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-semibold whitespace-nowrap ${statusMeta.textClass}`}
                      >
                        {statusMeta.label}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
