import React, { useEffect, useState } from 'react';
import type {
  ShadowSiSystemState,
  HamachiProtocolVersion,
  HybridChatTarget,
  MeshHamachiTopology,
  NetworkIsolationMode,
  OperatorVaultItem,
  SecurityAuditReport,
} from './types/systemState';
import { SolarSystemMap } from './components/SolarSystemMap';
import { MeshHamachiPanel } from './components/MeshHamachiPanel';
import { ShadowSiPanel } from './components/ShadowSiPanel';
import { TerminalModule } from './components/TerminalModule';
import { ChatModule } from './components/ChatModule';
import { OperatorVaultPanel } from './components/OperatorVaultPanel';

type ActiveSection = 'console' | 'kernel' | 'ship' | 'mesh' | 'si' | 'vault' | 'chat' | 'security';

export default function App() {
  const [state, setState] = useState<ShadowSiSystemState | null>(null);
  const [audit, setAudit] = useState<SecurityAuditReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<ActiveSection>('console');

  const [isTermRunning, setIsTermRunning] = useState(false);
  const [terminalError, setTerminalError] = useState<string | null>(null);

  const [chatTarget, setChatTarget] = useState<HybridChatTarget>('NIKOLA_AI');
  const [isChatSubmitting, setIsChatSubmitting] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [uePulseNonce, setUePulseNonce] = useState(0);
  const [uePulseTargetId, setUePulseTargetId] = useState<string | null>(null);
  const [ueFocusTargetId, setUeFocusTargetId] = useState<string | null>(null);

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState<
    | 'audit'
    | 'sync'
    | 'reset'
    | 'disconnect'
    | 'sensors'
    | 'emergency'
    | 'isolation'
    | 'fleet-ssh-mcp'
    | 'mesh'
    | 'si'
    | 'raid'
    | 'vllm-fallback'
    | null
  >(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [expandedScriptId, setExpandedScriptId] = useState<string | null>('scr-lucy-takeover-01');

  const fetchState = async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error('Nie udało się pobrać stanu jądra Shadow SI v3.0.0.');
      const data = (await res.json()) as ShadowSiSystemState;
      setState(data);
      if (data.chat?.attachedEntity === 'Nikola') {
        setChatTarget((prev) => (prev !== 'NIKOLA_AI' ? 'NIKOLA_AI' : prev));
      }
      setError(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Błąd połączenia z siecią wewnętrzną 25.240.0.1';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const fetchAudit = async () => {
    try {
      const res = await fetch('/api/security/audit');
      if (res.ok) {
        const data = (await res.json()) as SecurityAuditReport;
        setAudit(data);
      }
    } catch {
      // handled gracefully in UI
    }
  };

  useEffect(() => {
    fetchState();
    fetchAudit();
    const interval = setInterval(fetchState, 4000);
    return () => clearInterval(interval);
  }, []);

  const executeTerminalCommand = async (rawCmd: string) => {
    const cmd = rawCmd.trim();
    if (!cmd || isTermRunning) return;
    setTerminalError(null);
    setIsTermRunning(true);
    try {
      const res = await fetch('/api/linux/terminal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cmd }),
      });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        if (data.audit) {
          setAudit(data.audit);
        }
        const deployedList = data.state?.deployedAssets || [];
        if (
          (data.rootReport?.reportId?.startsWith('DEPLOY') ||
            data.rootReport?.reportId?.startsWith('RAID-10') ||
            data.rootReport?.reportId?.startsWith('ST-VLLM')) &&
          deployedList.length > 0
        ) {
          const latest = deployedList[deployedList.length - 1];
          setUeFocusTargetId(latest.id);
          setUePulseTargetId(latest.id);
        }
        setUePulseNonce((n) => n + 1);
      } else {
        const errBody = await res.json().catch(() => null);
        setTerminalError(errBody?.error || `Błąd wykonania polecenia w terminalu (HTTP ${res.status}).`);
      }
    } catch (err) {
      console.error('Terminal command error:', err);
      setTerminalError('Błąd połączenia z serwerem terminala Shadow SI.');
    } finally {
      setIsTermRunning(false);
    }
  };

  const sendChatMessage = async (promptToSend: string) => {
    if (!promptToSend.trim() || isChatSubmitting) return;

    setChatError(null);
    setIsChatSubmitting(true);

    try {
      const isRoot = promptToSend.toLowerCase().startsWith('/root');
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptToSend,
          actionType: isRoot ? 'ROOT_COMMAND' : undefined,
          targetChannel:
            state?.chat?.attachedEntity === 'Nikola' ? 'NIKOLA_AI' : chatTarget,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        const deployedList = data.state?.deployedAssets || [];
        if (
          (data.rootReport?.reportId?.startsWith('DEPLOY') ||
            data.rootReport?.reportId?.startsWith('RAID-10') ||
            data.rootReport?.reportId?.startsWith('ST-VLLM')) &&
          deployedList.length > 0
        ) {
          const latest = deployedList[deployedList.length - 1];
          setUeFocusTargetId(latest.id);
          setUePulseTargetId(latest.id);
        }
        setUePulseNonce((n) => n + 1);
      } else {
        const errBody = await res.json().catch(() => null);
        setChatError(errBody?.error || 'Nie udało się wysłać wiadomości do silnika vLLM Lucy_01.');
      }
    } catch (err) {
      console.error('Chat error:', err);
      setChatError('Błąd połączenia z lokalnym serwerem czatu Lucy_01.');
    } finally {
      setIsChatSubmitting(false);
    }
  };

  const delegateNikolaTask = async (prompt: string): Promise<boolean> => {
    setChatError(null);
    try {
      const res = await fetch('/api/nikola/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChatError(data.error || 'Nie udało się utworzyć zadania subagenta Nikola.');
        return false;
      }
      setState(data.state);
      return true;
    } catch (err) {
      console.error('Nikola task delegation error:', err);
      setChatError('Błąd połączenia podczas delegowania zadania do Nikoli.');
      return false;
    }
  };

  const handleAskNikolaAboutVaultItem = (item: OperatorVaultItem) => {
    setActiveSection('chat');
    const prompt = `Przeanalizuj mój wpis ze Skarbca Operatora v3.0.0 (${item.category}: "${item.title}") i zaproponuj konkretne rozwinięcie lub integrację w Linux Shadow SI v3.0.0.`;
    void sendChatMessage(prompt);
  };

  const handleClearChatMessages = async () => {
    try {
      const res = await fetch('/api/chat/clear', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        setActionNotice('Wyczyszczono wszystkie wiadomości w module Czat AI.');
      }
    } catch (err) {
      console.error('Clear messages error:', err);
    }
  };

  const handleToggleAutonomous = async (nextEnabled: boolean) => {
    try {
      const res = await fetch('/api/system/autonomous', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        setActionNotice(
          nextEnabled
            ? 'Włączono automatyczne działanie systemu w tle i na statku Lucy_01 (SSH + MCP).'
            : 'Wstrzymano automatyczne działanie w tle.'
        );
      }
    } catch (err) {
      console.error('Autonomous toggle error:', err);
    }
  };

  const handleFleetControl = async (payload: {
    alertLevel?: ShadowSiSystemState['fleet']['alertLevel'];
    activeFormation?: ShadowSiSystemState['fleet']['activeFormation'];
    vesselId?: string;
    vesselStatus?: ShadowSiSystemState['fleet']['vessels'][number]['status'];
    fleetOrder?: string;
  }) => {
    try {
      const res = await fetch('/api/fleet/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        setState(data);
      }
    } catch (err) {
      console.error('Fleet control error:', err);
    }
  };

  const handleRunSecurityAudit = async () => {
    setActionBusy('audit');
    setActionNotice(null);
    try {
      const res = await fetch('/api/security/audit');
      if (res.ok) {
        const data = (await res.json()) as SecurityAuditReport;
        setAudit(data);
        setActionNotice(
          `Audyt ${data.auditId} zakończony: przeskanowano ${data.filesScanned} plików, wykryto ${data.backdoorFindingsCount} backdoorów.`
        );
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleSystemSync = async () => {
    setActionBusy('sync');
    setActionNotice(null);
    try {
      const res = await fetch('/api/system/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(payload?.error || `Synchronizacja nie powiodła się (${res.status})`);
      }
      const data = await res.json();
      setState(data.state);
      if (data.audit) setAudit(data.audit);
      const vesselTotal = data.state?.fleet?.vessels?.length ?? 8;
      const deployed = data.state?.deployedAssets || [];
      const deployedNames = deployed.map((a: { name: string }) => a.name).join(', ');
      const raidSuffix = data.state?.raidMirror?.enabled
        ? ` · RAID-10: ${data.state.raidMirror.primaryHostName} (${data.state.raidMirror.syncHealthPct}% SYNC)`
        : '';
      if (deployed.length > 0) {
        setUePulseTargetId(deployed[deployed.length - 1].id);
      }
      setUePulseNonce((n) => n + 1);
      setActionNotice(
        `Zsynchronizowano ${data.state?.osName || 'Linux Shadow SI'}, flotę (${vesselTotal}/${vesselTotal}), Mesh (${data.state?.meshHamachi?.onlinePeers ?? 12}/${data.state?.meshHamachi?.totalPeers ?? 12})${deployed.length > 0 ? `, /root: ${deployedNames}` : ' oraz sensory SSH+MCP'}${raidSuffix}.`
      );
    } catch (error) {
      setActionNotice(error instanceof Error ? error.message : 'Nie udało się zsynchronizować systemu.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleConfigureRaidMirror = async (hostName = 'Orbital_station') => {
    setActionBusy('raid');
    setActionNotice(null);
    try {
      const res = await fetch('/api/raid/mirror', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hostName }),
      });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        if (data.audit) setAudit(data.audit);
        const rm = data.state?.raidMirror;
        const deployed = data.state?.deployedAssets || [];
        if (deployed.length > 0) {
          setUeFocusTargetId(deployed[deployed.length - 1].id);
          setUePulseTargetId(deployed[deployed.length - 1].id);
        }
        setUePulseNonce((n) => n + 1);
        setActionNotice(
          `Skonfigurowano odbicie lustrzane RAID-10 na hoście ${rm?.primaryHostName || hostName} (${rm?.primaryHostIp || '25.240.0.18'}) · 4/4 wolumeny ${rm?.syncHealthPct ?? 100}% SYNC · vLLM ${data.state?.vllmEngine?.throughputTokensPerSec ?? 1480} tok/s.`
        );
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleConfigureVllmFallback = async () => {
    setActionBusy('vllm-fallback');
    setActionNotice(null);
    try {
      const res = await fetch('/api/vllm/fallback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ primaryHost: 'Orbital_station' }),
      });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        if (data.audit) setAudit(data.audit);
        setActionNotice(
          `Ustawiono vLLM z ${data.state?.vllmEngine?.fallbackHost || 'Lucy_01'} jako fallback modelu vLLM ze stacji ${data.state?.vllmEngine?.primaryHost || 'Orbital_station'} (${data.state?.vllmEngine?.throughputTokensPerSec ?? 1480} tok/s).`
        );
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleScanSensors = async () => {
    setActionBusy('sensors');
    setActionNotice(null);
    try {
      const res = await fetch('/api/sensors/scan', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        const vesselCount = data.state.fleet.vessels.length;
        setActionNotice(
          `Zakończono skan sensorów SSH+MCP #${data.state.fleet.sensorGrid.sweepCount}: śledzonych ${vesselCount}/${vesselCount} jednostek floty i ${data.state.fleet.sensorGrid.totalDetectedObjects} obiektów w zasięgu.`
        );
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleSetNetworkIsolation = async (targetMode: NetworkIsolationMode) => {
    setActionBusy('isolation');
    setActionNotice(null);
    try {
      const res = await fetch('/api/network/isolation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: targetMode }),
      });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        if (targetMode === 'STANDARD_DOUBLE_VPN') {
          setActionNotice(
            'Przywrócono standardowy tryb szyfrowany Double-VPN przez Lucy_01.'
          );
        }
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleConnectAllShipsSshMcp = async () => {
    setActionBusy('fleet-ssh-mcp');
    setActionNotice(null);
    try {
      const res = await fetch('/api/fleet/connect-ssh-mcp', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        setActionNotice(
          `Podłączono wszystkie statki z modułu Lucy_01 (${data.connectedCount}/${data.state.fleet.vessels.length}) po hybrydzie SSH + MCP.`
        );
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleConfigureMesh = async (payload: {
    topology?: MeshHamachiTopology;
    version?: HamachiProtocolVersion;
    enabled?: boolean;
  }) => {
    setActionBusy('mesh');
    setActionNotice(null);
    try {
      const res = await fetch('/api/mesh/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        if (payload.topology) {
          setActionNotice(
            `Zaktualizowano topologię ShadowMesh + Hamachi na ${payload.topology} (${data.state.meshHamachi?.activeMeshLinks ?? 0} aktywnych łączy).`
          );
        }
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleDeployMesh = async () => {
    setActionBusy('mesh');
    setActionNotice(null);
    try {
      const res = await fetch('/api/mesh/deploy', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        setActionNotice(
          `Wdrożono ShadowMesh · Hamachi (1.x, 2.x, 3.x + v6) w całej infrastrukturze: ${data.state.meshHamachi?.onlinePeers ?? 12}/${data.state.meshHamachi?.totalPeers ?? 12} węzłów, ${data.state.meshHamachi?.activeMeshLinks ?? 66} łączy.`
        );
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleMigrateShadowSi = async () => {
    setActionBusy('si');
    setActionNotice(null);
    try {
      const res = await fetch('/api/si/migrate', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        setActionNotice(
          `Przeprowadzono pełną migrację ${data.state.shadowSi?.databases?.length ?? 5}/${data.state.shadowSi?.databases?.length ?? 5} baz danych i wdrożono Linux Shadow SI v3.0.0 (indeks rozumowania: ${data.state.shadowSi?.reasoningIndexPct ?? 100.0}%).`
        );
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleProcureSiModule = async (moduleId: string) => {
    setActionBusy('si');
    setActionNotice(null);
    try {
      const res = await fetch('/api/si/procure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleId }),
      });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        setActionNotice(
          data.acquiredCount > 0
            ? `Zakupiono i wdrożono zasoby wspomagające SI v3.0.0 (${data.acquiredCount} pakietów · ${data.state.vllmEngine?.throughputTokensPerSec ?? 1920} tok/s na Lucy_01).`
            : 'Wybrane zasoby są już wdrożone w klastrze Lucy_01.'
        );
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleExecuteRescueScript = async (scriptId: string) => {
    setActionBusy('emergency');
    setActionNotice(null);
    try {
      const res = await fetch('/api/emergency/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scriptId }),
      });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        setActionNotice(data.summary || 'Wykonano autoryzowaną procedurę ratunkową Lucy_01.');
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleDeactivateEmergency = async () => {
    setActionBusy('emergency');
    setActionNotice(null);
    try {
      const res = await fetch('/api/emergency/nominal', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        setActionNotice('Przywrócono nominalny tryb zarządzania okrętem Lucy_01.');
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleDisconnectAll = async () => {
    setActionBusy('disconnect');
    setActionNotice(null);
    try {
      const res = await fetch('/api/system/disconnect-all', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        if (data.audit) setAudit(data.audit);
        setActionNotice(
          'Wszystkie połączenia sieciowe, węzły, bazy danych, flota i zewnętrzne AI zostały rozłączone (tryb pełnej izolacji).'
        );
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleFactoryReset = async () => {
    setActionBusy('reset');
    setActionNotice(null);
    try {
      const res = await fetch('/api/system/factory-reset', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        if (data.audit) setAudit(data.audit);
        setConfirmResetOpen(false);
        setActionNotice(
          'Ustawienia fabryczne zostały wprowadzone. Pamięć sesyjna i historia zostały wyzerowane.'
        );
      }
    } finally {
      setActionBusy(null);
    }
  };

  if (loading && !state) {
    return (
      <div className="min-h-screen bg-[#070a12] text-slate-100 flex flex-col items-center justify-center p-6 font-mono">
        <div className="w-10 h-10 rounded-full border-2 border-cyan-500 border-t-transparent animate-spin mb-4" />
        <div className="text-cyan-400 font-semibold tracking-wider text-sm">
          Ładowanie jądra Shadow SI v3.0.0 (Lucy_01 · Sensory SSH+MCP · Skarbiec)...
        </div>
      </div>
    );
  }

  if (error && !state) {
    return (
      <div className="min-h-screen bg-[#070a12] text-slate-100 flex flex-col items-center justify-center p-6 font-mono">
        <div className="max-w-md w-full bg-[#0f131d] border border-red-500/50 rounded-xl p-6 text-center shadow-2xl">
          <div className="text-red-400 font-bold text-lg mb-2">Błąd rozruchu jądra</div>
          <p className="text-sm text-slate-300 mb-4">{error}</p>
          <button
            type="button"
            onClick={fetchState}
            className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold rounded-lg text-xs transition-colors"
          >
            Spróbuj ponownie
          </button>
        </div>
      </div>
    );
  }

  if (!state) return null;

  const isOfflineMode = Boolean(state.networkIsolation?.offlineModeActive) && !state.allDisconnected;
  const isFleetOnlyMode = Boolean(state.networkIsolation?.fleetOnlyModeActive) && !state.allDisconnected;
  const connectedSshMcpCount = state.fleet.vessels.filter(
    (v) => v.sshMcpLink?.status === 'CONNECTED_SSH_MCP' && !state.allDisconnected
  ).length;
  const autonomousShipsActiveCount = state.fleet.vessels.filter(
    (v) =>
      v.sshMcpLink?.status === 'CONNECTED_SSH_MCP' &&
      v.autonomousAgent?.deployed &&
      v.autonomousAgent?.status === 'AUTONOMOUS_ACTIVE' &&
      !state.allDisconnected
  ).length;

  return (
    <div className="min-h-screen bg-[#070a12] text-slate-100 font-sans flex flex-col overflow-x-hidden">
      {/* TOP HEADER BAR — Responsive sticky header: single-row on xl+ (>=1280px), clean two-row on <1280px so 'Mesh & Hamachi', 'Shadow SI' and 'Synchronizuj system' are never hidden or clipped */}
      <header className="bg-[#0f131d] border-b border-slate-800 sticky top-0 z-30 px-4 xl:px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5">
          <span className="font-bold tracking-tight text-slate-100 font-display text-[15px] whitespace-nowrap shrink-0">
            {state.osName || 'Linux Shadow SI v3.0.0'}
          </span>

          {/* Wide desktop inline nav (>= 1280px) */}
          <nav
            aria-label="Nawigacja główna"
            className="hidden xl:flex items-center gap-3.5 text-[13px] font-medium"
          >
            {(
              [
                { id: 'console', label: 'Terminal' },
                { id: 'kernel', label: 'Jądro i vLLM' },
                { id: 'ship', label: 'Flota Lucy_01' },
                { id: 'mesh', label: 'Mesh & Hamachi' },
                { id: 'si', label: 'Shadow SI' },
                { id: 'vault', label: 'Skarbiec v4' },
                { id: 'chat', label: 'Czat AI' },
                { id: 'security', label: 'Bezpieczeństwo' },
              ] as Array<{ id: ActiveSection; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`pb-0.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === item.id
                    ? 'text-cyan-400 border-b-2 border-cyan-400 font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Tactical controls — wrap cleanly on narrow viewports so 'Synchronizuj system' is never clipped */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={isOfflineMode}
              disabled={actionBusy === 'isolation'}
              title="Odcina wszystkie połączenia z zewnątrz od systemu"
              onClick={() =>
                handleSetNetworkIsolation(
                  isOfflineMode ? 'STANDARD_DOUBLE_VPN' : 'OFFLINE_EXTERNAL_CUT'
                )
              }
              className={`px-2.5 py-1.5 rounded-lg border font-mono text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                isOfflineMode
                  ? 'bg-rose-500 hover:bg-rose-400 border-rose-400 text-slate-950 font-bold'
                  : 'bg-[#141a28] hover:bg-rose-500/20 border-slate-700 hover:border-rose-400/60 text-rose-200 font-semibold'
              }`}
            >
              {isOfflineMode ? 'Tryb Offline: AKTYWNY' : 'Tryb Offline'}
            </button>

            <button
              type="button"
              aria-pressed={isFleetOnlyMode}
              disabled={actionBusy === 'isolation'}
              title="Odcina połączenia zewnętrzne w całej infrastrukturze podłączonej do systemu (wyłącznie zamknięta sieć floty)"
              onClick={() =>
                handleSetNetworkIsolation(
                  isFleetOnlyMode ? 'STANDARD_DOUBLE_VPN' : 'FLEET_ONLY_ISOLATED'
                )
              }
              className={`px-2.5 py-1.5 rounded-lg border font-mono text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                isFleetOnlyMode
                  ? 'bg-amber-400 hover:bg-amber-300 border-amber-300 text-slate-950 font-bold'
                  : 'bg-[#141a28] hover:bg-amber-500/20 border-slate-700 hover:border-amber-400/60 text-amber-200 font-semibold'
              }`}
            >
              {isFleetOnlyMode ? 'Tylko Flota: AKTYWNY' : 'Tylko Flota'}
            </button>

            <button
              type="button"
              disabled={actionBusy === 'sync'}
              onClick={handleSystemSync}
              className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {actionBusy === 'sync'
                ? 'Synchronizacja...'
                : state.allDisconnected
                  ? 'Połącz i zsynchronizuj'
                  : 'Synchronizuj system'}
            </button>
          </div>
        </div>

        {/* Compact / Laptop / Preview-Pane / Mobile nav (< 1280px) — always shows full 'Mesh & Hamachi' and 'Shadow SI' labels without horizontal clipping */}
        <nav
          aria-label="Nawigacja modułów"
          className="xl:hidden flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2.5 mt-2.5 border-t border-slate-800/80 text-xs font-medium"
        >
          {(
            [
              { id: 'console', label: 'Terminal' },
              { id: 'kernel', label: 'Jądro i vLLM' },
              { id: 'ship', label: 'Flota Lucy_01' },
              { id: 'mesh', label: 'Mesh & Hamachi' },
              { id: 'si', label: 'Shadow SI' },
              { id: 'vault', label: 'Skarbiec v4' },
              { id: 'chat', label: 'Czat AI' },
              { id: 'security', label: 'Bezpieczeństwo' },
            ] as Array<{ id: ActiveSection; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id)}
              className={`pb-0.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === item.id
                  ? 'text-cyan-400 border-b-2 border-cyan-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* OFFLINE MODE BANNER (EXTERNAL CONNECTIONS CUT) */}
      {isOfflineMode && (
        <div className="max-w-[1440px] w-full mx-auto px-4 md:px-6 pt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#1e1017] border border-rose-500/55 rounded-lg px-4 py-2.5 text-xs text-rose-200 font-mono">
            <span>
              TRYB OFFLINE AKTYWNY: Wszystkie połączenia z zewnątrz (WAN / Internet / bramy zdalne) są całkowicie odcięte od systemu ({state.networkIsolation.blockedExternalEndpointsCount} zablokowanych punktów wyjścia).
            </span>
            <button
              type="button"
              disabled={actionBusy === 'isolation'}
              onClick={() => handleSetNetworkIsolation('STANDARD_DOUBLE_VPN')}
              className="text-cyan-300 hover:text-cyan-200 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Wyłącz tryb offline
            </button>
          </div>
        </div>
      )}

      {/* FLEET-ONLY BANNER (ENTIRE CONNECTED INFRASTRUCTURE EXTERNAL CONNECTIONS CUT) */}
      {isFleetOnlyMode && (
        <div className="max-w-[1440px] w-full mx-auto px-4 md:px-6 pt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#1d170c] border border-amber-400/55 rounded-lg px-4 py-2.5 text-xs text-amber-200 font-mono">
            <span>
              TRYB TYLKO FLOTA AKTYWNY: Odcięto połączenia zewnętrzne w całej podłączonej infrastrukturze ({state.networkIsolation.isolatedInfrastructureCount} węzłów: rdzeń, Lucy_01, {connectedSshMcpCount}/{state.fleet.vessels.length} statków floty, vLLM, sensory, bazy). Aktywna wyłącznie zamknięta sieć wewnętrzna floty SSH+MCP.
            </span>
            <button
              type="button"
              disabled={actionBusy === 'isolation'}
              onClick={() => handleSetNetworkIsolation('STANDARD_DOUBLE_VPN')}
              className="text-cyan-300 hover:text-cyan-200 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Wyłącz tryb Tylko Flota
            </button>
          </div>
        </div>
      )}

      {/* TOTAL ISOLATION / DISCONNECTED BANNER */}
      {state.allDisconnected && (
        <div className="max-w-[1440px] w-full mx-auto px-4 md:px-6 pt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#1d1015] border border-rose-500/45 rounded-lg px-4 py-2.5 text-xs text-rose-200 font-mono">
            <span>
              TRYB PEŁNEJ IZOLACJI: Wszystkie połączenia (Double-VPN, vLLM :8000, bazy danych, flota Lucy_01, Wizualizacja Three.js i zewnętrzne AI) są rozłączone (0 aktywnych).
            </span>
            <button
              type="button"
              disabled={actionBusy === 'sync'}
              onClick={handleSystemSync}
              className="text-cyan-300 hover:text-cyan-200 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Przywróć połączenia
            </button>
          </div>
        </div>
      )}

      {/* GLOBAL FEEDBACK BANNER */}
      {actionNotice && (
        <div className="max-w-[1440px] w-full mx-auto px-4 md:px-6 pt-4">
          <div className="flex items-center justify-between gap-4 bg-[#101c22] border border-emerald-500/40 rounded-lg px-4 py-2.5 text-xs text-emerald-200 font-mono">
            <span>{actionNotice}</span>
            <button
              type="button"
              onClick={() => setActionNotice(null)}
              className="text-slate-400 hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Zamknij
            </button>
          </div>
        </div>
      )}

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {activeSection === 'console' && (
          <>
            {/* LEFT COLUMN: Interactive Terminal & Wizualizacja Three.js 3D Viewport */}
            <div className="lg:col-span-8">
              <TerminalModule
                state={state}
                isTermRunning={isTermRunning}
                terminalError={terminalError}
                onDismissError={() => setTerminalError(null)}
                onExecuteCommand={executeTerminalCommand}
                lastPulseNonce={uePulseNonce}
                lastPulseTargetId={uePulseTargetId}
                focusTargetId={ueFocusTargetId}
              />
            </div>

            {/* RIGHT COLUMN: Quick Executable Commands & System Summary */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              <div className="bg-[#0f131d] border border-slate-800 rounded-xl p-5 flex flex-col gap-3.5">
                <div>
                  <h2 className="font-bold text-sm text-slate-100">Szybkie polecenia terminala</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Każde polecenie generuje własny raport operacyjny z unikalnym identyfikatorem.
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  {[
                    {
                      label: 'Pełna diagnostyka systemu (sysinfo)',
                      cmd: 'sysinfo',
                      tone: 'text-emerald-300',
                    },
                    {
                      label: 'Obiekty i sensory taktyczne SSH+MCP',
                      cmd: 'obiekty',
                      tone: 'text-sky-300',
                    },
                    {
                      label: `Pełna flota i misje Lucy_01 (${state.fleet.vessels.length}/${state.fleet.totalVessels})`,
                      cmd: 'flota lucy_01',
                      tone: 'text-slate-200',
                    },
                    {
                      label: 'Bazy Shadow SI v3.0.0 i pamięć HBM3e',
                      cmd: 'bazy',
                      tone: 'text-cyan-300',
                    },
                    {
                      label: `Skarbiec Operatora v4 (${state.operatorVault?.items.length ?? 0} wpisów)`,
                      cmd: 'vault',
                      tone: 'text-emerald-300',
                    },
                    {
                      label: `Sieć Mesh & Hamachi (${state.meshHamachi?.totalPeers ?? 12} węzłów)`,
                      cmd: 'mesh',
                      tone: 'text-sky-300',
                    },
                    {
                      label: 'Pliki projektu w AI Studio (ls src)',
                      cmd: 'ls src',
                      tone: 'text-emerald-300',
                    },
                    {
                      label: 'Status subagenta Nikola (nikola status)',
                      cmd: 'nikola status',
                      tone: 'text-cyan-300',
                    },
                    {
                      label: 'Ostatnie logi jądra (journalctl)',
                      cmd: 'journalctl',
                      tone: 'text-amber-300',
                    },
                    {
                      label: 'Rozłącz wszystko (pełna izolacja)',
                      cmd: 'rozłącz wszystko',
                      tone: 'text-rose-300',
                    },
                  ].map((item) => (
                    <button
                      key={item.cmd}
                      type="button"
                      disabled={isTermRunning}
                      onClick={() => executeTerminalCommand(item.cmd)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-lg bg-[#141a28] hover:bg-[#1a2235] border border-slate-800 text-xs font-mono ${item.tone} transition-colors cursor-pointer`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Security & vLLM Overview Card */}
              <div className="bg-[#0f131d] border border-slate-800 rounded-xl p-5 flex flex-col gap-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-sm text-slate-100">Stan zabezpieczeń i pamięci</h2>
                  <button
                    type="button"
                    onClick={() => setActiveSection('security')}
                    className="text-xs text-cyan-400 hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Pełny audyt
                  </button>
                </div>
                <div className="space-y-2.5 font-mono text-xs text-slate-300 tabular-nums">
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">Audyt backdoorów</span>
                    <span className="text-emerald-400 font-semibold">
                      {audit ? `${audit.backdoorFindingsCount} wykrytych (${audit.filesScanned} plików)` : 'Skanowanie...'}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">Double-VPN (1 tunel)</span>
                    <span className={state.allDisconnected ? 'text-rose-400 font-semibold' : 'text-cyan-300'}>
                      {state.allDisconnected
                        ? 'ROZŁĄCZONO (0 Gbps)'
                        : `${state.raidMirror?.enabled ? state.raidMirror.primaryHostName : state.doubleVpn.sshMcpHybrid?.routingShip || 'Lucy_01'} SSH+MCP · ${state.doubleVpn.activeTunnelLatencyMs} ms`}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">Most SSH + MCP</span>
                    <span className={state.allDisconnected ? 'text-rose-400 font-semibold' : 'text-emerald-400 font-semibold'}>
                      {state.allDisconnected
                        ? 'OFFLINE'
                        : `AKTYWNY (${(state.doubleVpn.sshMcpHybrid?.routingShip || 'LUCY_01').toUpperCase()})`}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">Silnik API (Primary)</span>
                    <span className={state.allDisconnected ? 'text-rose-400 font-semibold' : 'text-sky-400 font-semibold'}>
                      {state.allDisconnected
                        ? 'OFFLINE'
                        : `vLLM · ${state.vllmEngine.primaryHost || state.vllmEngine.hostShip || 'Lucy_01'}`}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">Fallback vLLM</span>
                    <span className={state.allDisconnected ? 'text-rose-400 font-semibold' : state.vllmEngine.fallbackHost ? 'text-emerald-400 font-semibold' : 'text-slate-400'}>
                      {state.allDisconnected
                        ? 'OFFLINE'
                        : state.vllmEngine.fallbackHost
                          ? `${state.vllmEngine.fallbackHost} (< ${state.vllmEngine.failoverLatencyMs ?? 0.06} ms)`
                          : 'Nieustawiony'}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">Operator (Lojalność)</span>
                    <span className="text-emerald-300 font-semibold">
                      {state.vllmEngine.authorizedOperator || 'Mateusz Mitek'}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">Przypięty RAM (vLLM)</span>
                    <span className={state.allDisconnected ? 'text-rose-400 font-semibold' : 'text-slate-100'}>
                      {state.allDisconnected
                        ? '0 GB · OFFLINE'
                        : `${state.vllmEngine.ramPinnedGb} GB · ${state.vllmEngine.throughputTokensPerSec} tok/s`}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">Odbicie RAID (Host)</span>
                    <button
                      type="button"
                      onClick={() => setActiveSection('kernel')}
                      className={`font-semibold hover:underline cursor-pointer ${
                        state.allDisconnected
                          ? 'text-rose-400'
                          : state.raidMirror?.enabled
                            ? 'text-amber-300'
                            : 'text-slate-400'
                      }`}
                    >
                      {state.allDisconnected
                        ? 'OFFLINE'
                        : state.raidMirror?.enabled
                          ? `RAID-10 · ${state.raidMirror.primaryHostName} (${state.raidMirror.syncHealthPct}%)`
                          : 'NIEAKTYWNE (Skonfiguruj)'}
                    </button>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">Połączenia z zewnątrz</span>
                    <span
                      className={
                        isOfflineMode || state.allDisconnected
                          ? 'text-rose-400 font-semibold'
                          : isFleetOnlyMode
                            ? 'text-amber-300 font-semibold'
                            : 'text-emerald-400 font-semibold'
                      }
                    >
                      {state.allDisconnected
                        ? 'ODCIĘTE (IZOLACJA)'
                        : isOfflineMode
                          ? 'ODCIĘTE (TRYB OFFLINE)'
                          : isFleetOnlyMode
                            ? `ODCIĘTE W INFRASTRUKTURZE (${state.networkIsolation.isolatedInfrastructureCount})`
                            : 'DOUBLE-VPN (0 API ZEWN.)'}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">Statki SSH+MCP (Lucy_01)</span>
                    <span className={state.allDisconnected ? 'text-rose-400 font-semibold' : 'text-emerald-400 font-semibold'}>
                      {state.allDisconnected
                        ? `0/${state.fleet.vessels.length} ROZŁĄCZONE`
                        : `${connectedSshMcpCount}/${state.fleet.vessels.length} POŁĄCZONE`}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">Flota i sensory SSH+MCP</span>
                    <span className={state.allDisconnected ? 'text-rose-400 font-semibold' : 'text-sky-300 font-semibold'}>
                      {state.allDisconnected
                        ? 'OFFLINE'
                        : `${state.fleet.vessels.length}/${state.fleet.totalVessels} jedn. · ${state.fleet.sensorGrid?.totalDetectedObjects ?? 10} obiektów`}
                    </span>
                  </div>
                  {state.meshHamachi && (
                    <div className="flex justify-between border-b border-slate-800 pb-1.5">
                      <span className="text-slate-400">Mesh &amp; Hamachi (1.x–3.x+v6)</span>
                      <button
                        type="button"
                        onClick={() => setActiveSection('mesh')}
                        className={`font-semibold hover:underline cursor-pointer ${
                          state.allDisconnected || state.meshHamachi.status === 'OFFLINE'
                            ? 'text-rose-400'
                            : isFleetOnlyMode
                              ? 'text-amber-300'
                              : 'text-emerald-400'
                        }`}
                      >
                        {state.allDisconnected || state.meshHamachi.status === 'OFFLINE'
                          ? 'OFFLINE'
                          : `${state.meshHamachi.onlinePeers}/${state.meshHamachi.totalPeers} węzłów · ${state.meshHamachi.activeMeshLinks} łączy`}
                      </button>
                    </div>
                  )}
                  {state.shadowSi && (
                    <div className="flex justify-between border-b border-slate-800 pb-1.5">
                      <span className="text-slate-400">{state.shadowSi.edition || 'Linux Shadow SI'}</span>
                      <button
                        type="button"
                        onClick={() => setActiveSection('si')}
                        className={`font-semibold hover:underline cursor-pointer ${
                          state.allDisconnected || state.shadowSi.migrationStatus === 'OFFLINE'
                            ? 'text-rose-400'
                            : 'text-cyan-300'
                        }`}
                      >
                        {state.allDisconnected || state.shadowSi.migrationStatus === 'OFFLINE'
                          ? 'OFFLINE'
                          : `${state.shadowSi.databases.length}/${state.shadowSi.databases.length} baz · ${state.shadowSi.reasoningIndexPct}% APEX`}
                      </button>
                    </div>
                  )}
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">Skarbiec Operatora v4</span>
                    <button
                      type="button"
                      onClick={() => setActiveSection('vault')}
                      className="font-semibold text-emerald-300 hover:underline cursor-pointer"
                    >
                      {state.operatorVault?.items.length ?? 0} wpisów (Lokalnie)
                    </button>
                  </div>
                  {state.pointSingularity?.enabled && (
                    <div className="flex justify-between border-b border-slate-800 pb-1.5">
                      <span className="text-slate-400">
                        Punkt Geometrii v{state.pointSingularity.version || '3.0.0'}
                      </span>
                      <span className="text-cyan-300 font-semibold">
                        0D · dt = 0.00 ms (100% APEX)
                      </span>
                    </div>
                  )}
                  {state.debianBase?.enabled && (
                    <div className="flex justify-between border-b border-slate-800 pb-1.5">
                      <span className="text-slate-400">Baza OS / Integracja</span>
                      <span className="text-emerald-300 font-semibold">
                        {state.debianBase.distroName.replace('GNU/Linux ', '')}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">Dowództwo i ratunek</span>
                    <span className={state.emergencyRecovery?.overrideActive ? 'text-amber-300 font-semibold' : 'text-emerald-400 font-semibold'}>
                      {state.emergencyRecovery?.overrideActive
                        ? 'NAJWYŻSZE DOWÓDZTWO SI (ROOT)'
                        : `${state.emergencyRecovery?.scripts?.length ?? 4} skrypty · UZBROJONE`}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">echo-2809 / omega-relay-07</span>
                    <span className="text-rose-400 font-semibold">
                      USUNIĘTE · ROZŁĄCZONE
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-1.5">
                    <span className="text-slate-400">Autonomia statków (SSH+MCP)</span>
                    <span className={state.autonomousBackground?.enabled && !state.allDisconnected ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                      {state.autonomousBackground?.enabled && !state.allDisconnected
                        ? `${autonomousShipsActiveCount}/${state.fleet.vessels.length} AKTYWNE · #${state.autonomousBackground.cyclesCompleted}`
                        : 'WSTRZYMANA'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Wykonane raporty</span>
                    <span className="text-amber-400 font-semibold">
                      {state.vllmEngine.totalCommandsProcessed}
                    </span>
                  </div>
                </div>
              </div>

              {/* Background Daemon Logs */}
              <div className="bg-[#0f131d] border border-slate-800 rounded-xl p-5 flex flex-col gap-3">
                <h2 className="font-bold text-sm text-slate-100">Dziennik zdarzeń systemu</h2>
                <div className="space-y-2 font-mono text-[11px] max-h-[210px] overflow-y-auto pr-1">
                  {state.chat.backgroundLogs.map((log) => (
                    <div key={log.id} className="p-2.5 rounded-lg bg-[#080b12] border border-slate-800/80 space-y-1">
                      <div className="flex items-center justify-between text-slate-400 tabular-nums">
                        <span className="text-cyan-400 font-semibold">{log.source}</span>
                        <span>{new Date(log.timestamp).toLocaleTimeString()}</span>
                      </div>
                      <div className="text-slate-300 leading-relaxed">{log.message}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {activeSection === 'kernel' && (
          <div className="lg:col-span-12 flex flex-col gap-6">
            <div className="bg-[#0f131d] border border-slate-800 rounded-xl p-6 flex flex-col gap-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <h1 className="text-lg font-bold text-slate-100">
                    Architektura jądra Shadow SI v3.0.0 i klastra vLLM RAM
                  </h1>
                  <p className="text-xs text-slate-400 mt-1">
                    {state.kernelVersion} · Wydanie: {state.releaseInfo?.codename || 'OMNIPOINT_NEXUS_OPERATOR_VAULT'} · Reaktor: {state.ship.reactorOutputGw} GW · Kadłub: {state.ship.hullIntegrityPct}%
                  </p>
                </div>
              </div>

              {/* Shadow SI v3.0.0 Release Highlights */}
              {state.releaseInfo && (
                <div className="bg-[#0d1726] border border-cyan-500/30 rounded-xl p-4 space-y-2 font-mono text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-cyan-300 font-bold">
                      WDROŻONO LINUX SHADOW{' '}
                      {state.releaseInfo.version.startsWith('SI') || state.releaseInfo.version.startsWith('v')
                        ? state.releaseInfo.version
                        : `v${state.releaseInfo.version}`}{' '}
                      ({state.releaseInfo.codename})
                    </span>
                    <span className="text-emerald-400">
                      Aktualizacja z v{state.releaseInfo.upgradedFrom} · ZWERYFIKOWANO
                    </span>
                  </div>
                  <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px] text-slate-300">
                    {state.releaseInfo.highlights.map((item, idx) => (
                      <li key={idx} className="leading-relaxed">
                        • {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Single Double-VPN Tunnel via Lucy_01 (SSH + MCP Hybrid) */}
              <div className="bg-[#111927] border border-sky-500/35 rounded-xl p-4 grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
                <div>
                  <div className="text-slate-400">Jeden Tunel Double-VPN</div>
                  <div className="text-sky-400 font-semibold mt-1">
                    {state.doubleVpn.sshMcpHybrid?.routingShip || 'Lucy_01'} · {state.doubleVpn.status}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {state.doubleVpn.sshMcpHybrid?.sshEndpoint || 'ssh://root@lucy-01.leo.orbital:22'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Hybryda SSH + MCP</div>
                  <div className="text-emerald-400 font-semibold mt-1">
                    {state.doubleVpn.sshMcpHybrid?.protocol || 'MCP/1.2 + OpenSSH 9.8'}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {state.doubleVpn.sshMcpHybrid?.mcpEndpoint || 'mcp+tls://lucy-01.internal.mesh:9443'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Szyfrowanie i Statki SSH+MCP</div>
                  <div className="text-slate-100 font-semibold mt-1">
                    {state.doubleVpn.sshMcpHybrid?.cipher || 'Ed25519 + ChaCha20-Poly1305'}
                  </div>
                  <div className="text-[11px] text-emerald-300 mt-1">
                    Podłączone statki (SSH+MCP): {connectedSshMcpCount}/{state.fleet.vessels.length} jednostek floty Lucy_01
                  </div>
                </div>
              </div>

              {/* Primary vLLM API Engine (Orbital_station) + Fallback (Lucy_01) */}
              <div className="bg-[#101c22] border border-emerald-500/35 rounded-xl p-4 flex flex-col gap-3 font-mono text-xs">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <div className="text-slate-400">Główny Silnik API (Primary)</div>
                    <div className="text-emerald-400 font-semibold mt-1">
                      vLLM · {state.vllmEngine.primaryHost || state.vllmEngine.hostShip || 'Lucy_01'}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 break-all">
                      {state.vllmEngine.primaryEndpoint || state.vllmEngine.apiEndpoint || 'http://lucy-01.leo.orbital:8000/v1/chat/completions'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Model Primary &amp; Zasoby RAM</div>
                    <div className="text-sky-300 font-semibold mt-1">
                      {state.vllmEngine.primaryModelId || state.vllmEngine.modelId}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {state.vllmEngine.ramPinnedGb} GB RAM + {state.vllmEngine.vramPinnedGb} GB VRAM @ {state.vllmEngine.throughputTokensPerSec} tok/s (PL/EN)
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Wyłączna Lojalność Operatora</div>
                    <div className="text-amber-300 font-semibold mt-1">
                      {state.vllmEngine.authorizedOperator || 'Mateusz Mitek'}
                    </div>
                    <div className="text-[11px] text-emerald-300 mt-1">
                      Zewnętrzne API: WYŁĄCZONE · Przetwarzanie: AKTYWNE
                    </div>
                  </div>
                </div>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
                  <div className="text-[11px] text-slate-300">
                    <span className="text-slate-400">Fallback vLLM (Failover): </span>
                    <span className={state.vllmEngine.fallbackHost ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                      {state.vllmEngine.fallbackHost
                        ? `${state.vllmEngine.fallbackHost} — ${state.vllmEngine.fallbackModelId || 'Lucy01-Shadow-SI-v3.0.0-Omnipoint-405B-PL-EN'} (${state.vllmEngine.fallbackEndpoint}) · < ${state.vllmEngine.failoverLatencyMs ?? 0.06} ms`
                        : 'Nieaktywny — ustaw Lucy_01 jako zapasowy serwer modelu Orbital_station'}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={actionBusy === 'vllm-fallback'}
                    onClick={handleConfigureVllmFallback}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-bold text-[11px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {actionBusy === 'vllm-fallback'
                      ? 'Konfigurowanie...'
                      : state.vllmEngine.fallbackHost
                        ? 'Weryfikuj Fallback Lucy_01 → Orbital_station'
                        : 'Ustaw Lucy_01 jako Fallback'}
                  </button>
                </div>
              </div>

              {/* RAID-10 System Mirror Matrix hosted on Orbital_station */}
              <div className="bg-[#121822] border border-amber-400/40 rounded-xl p-4 flex flex-col gap-4 font-mono text-xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-amber-300 font-bold">
                      Odbicie Lustrzane RAID-10 Systemu · Host: {state.raidMirror?.primaryHostName || 'Orbital_station'}
                    </div>
                    <div className="text-[11px] text-slate-300">
                      {state.raidMirror?.enabled
                        ? `Macierz ${state.raidMirror.arrayId} (${state.raidMirror.raidLevel}) · ${state.raidMirror.syncHealthPct}% SYNC (${state.raidMirror.totalMirroredBytesLabel}) · Failover: ${state.raidMirror.failoverHostName} (${state.raidMirror.failoverHostIp}) · ${state.raidMirror.encryptionCipher}`
                        : 'Macierz lustrzana RAID-10 oczekuje na konfigurację na hoście Orbital_station (lustro jądra, vLLM RAM, baz SI i audytu).'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={actionBusy === 'raid'}
                    onClick={() => handleConfigureRaidMirror('Orbital_station')}
                    className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-bold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {actionBusy === 'raid'
                      ? 'Synchronizacja RAID-10...'
                      : state.raidMirror?.enabled
                        ? 'Weryfikuj / Synchronizuj RAID-10 (Orbital_station)'
                        : 'Wdróż RAID-10 na Orbital_station'}
                  </button>
                </div>

                {state.raidMirror?.enabled && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
                    {state.raidMirror.volumes.map((vol) => (
                      <div
                        key={vol.device}
                        className="p-3 rounded-lg bg-[#0b1019] border border-slate-800 flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-cyan-300 font-bold">
                            {vol.device} ({vol.mountPoint}) · {vol.raidLevel}
                          </span>
                          <span className="text-emerald-400 font-semibold shrink-0 tabular-nums">
                            {vol.syncProgressPct}% SYNC · {vol.latencyMs} ms
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-200">{vol.label}</div>
                        <div className="text-[10px] text-slate-400">
                          {vol.primaryHost} ↔ {vol.mirrorPeer} · {vol.capacityLabel} · {vol.checksumAlgo}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Autonomous Background Execution Banner (All 8 Connected Ships via SSH + MCP) */}
              <div className="bg-[#111728] border border-cyan-500/35 rounded-xl p-4 flex flex-col gap-3.5 font-mono text-xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-cyan-300 font-semibold">
                      Automatyczne działanie systemu wdrożone w podłączonych statkach ({autonomousShipsActiveCount}/{state.fleet.vessels.length} · SSH + MCP)
                    </div>
                    <div className="text-[11px] text-slate-300">
                      {state.autonomousBackground?.lastCycleSummary ||
                        'Automatyczna pętla synchronizacji i agentów shadow-agent-v6.0.0 we wszystkich podłączonych statkach przez hybrydę SSH + MCP.'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Most: {state.autonomousBackground?.bridgeProtocol} · Cykl: #{state.autonomousBackground?.cyclesCompleted ?? 1} (co {state.autonomousBackground?.intervalSeconds ?? 15} s) · echo-2809 &amp; omega-relay-07: <span className="text-rose-400 font-semibold">USUNIĘTE</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={state.allDisconnected}
                    onClick={() => handleToggleAutonomous(!(state.autonomousBackground?.enabled ?? true))}
                    className={`px-4 py-2 rounded-lg font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                      state.autonomousBackground?.enabled && !state.allDisconnected
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                        : 'bg-slate-700 hover:bg-slate-600 text-slate-100'
                    }`}
                  >
                    {state.autonomousBackground?.enabled && !state.allDisconnected
                      ? `Autonomia statków (${autonomousShipsActiveCount}/${state.fleet.vessels.length}): AKTYWNA`
                      : 'Wdróż automatykę na statkach'}
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2.5 border-t border-slate-800/90 text-[10px]">
                  {state.fleet.vessels.map((vessel) => {
                    const isAgentActive =
                      !state.allDisconnected &&
                      vessel.sshMcpLink?.status === 'CONNECTED_SSH_MCP' &&
                      vessel.autonomousAgent?.status === 'AUTONOMOUS_ACTIVE';
                    return (
                      <div
                        key={vessel.id}
                        className="px-2.5 py-2 rounded-lg bg-[#0b101d] border border-slate-800 flex items-center justify-between gap-2"
                      >
                        <span className="text-slate-100 font-semibold truncate">{vessel.callsign}</span>
                        <span
                          className={
                            isAgentActive
                              ? 'text-emerald-400 font-semibold shrink-0 tabular-nums'
                              : 'text-amber-400 font-semibold shrink-0'
                          }
                        >
                          {isAgentActive
                            ? `AKTYWNY #${vessel.autonomousAgent?.cycleCount ?? 1}`
                            : state.allDisconnected
                              ? 'OFFLINE'
                              : 'PAUZA'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {state.doubleVpn.formulas.map((f) => (
                  <div
                    key={f.id}
                    className="bg-[#141a28] border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-semibold text-cyan-400 font-mono">{f.title}</div>
                      <div className="text-sm font-bold font-mono text-slate-100 mt-1">
                        {f.formulaExpression}
                      </div>
                      <p className="text-xs text-slate-400 mt-2">{f.description}</p>
                    </div>
                    <div className="flex items-baseline justify-between pt-2 border-t border-slate-800/80 font-mono tabular-nums">
                      <span className="text-[11px] text-slate-400">Wynik obliczeniowy</span>
                      <span className="text-sm font-bold text-emerald-400">
                        {f.computedValue} {f.unit}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-3 pt-2">
                <h2 className="font-bold text-sm text-slate-100">Aktywne podsystemy jądra</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {state.ship.subsystems.map((sub) => (
                    <div
                      key={sub.id}
                      className="bg-[#141a28] border border-slate-800 rounded-xl p-4 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-slate-100">{sub.name}</span>
                        <span
                          className={`text-xs font-mono font-semibold shrink-0 ${
                            sub.status === 'DISCONNECTED' ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {sub.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{sub.telemetryNote}</p>
                      <div className="flex items-center justify-between text-xs font-mono text-slate-400 pt-2 border-t border-slate-800/80 tabular-nums">
                        <span>Temperatura: {sub.temperatureK} K</span>
                        <span>Alokacja mocy: {sub.powerAllocationPct}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeSection === 'ship' && (
          <div className="lg:col-span-12 flex flex-col gap-6">
            <div className="bg-[#0f131d] border border-slate-800 rounded-xl p-6 flex flex-col gap-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <h1 className="text-lg font-bold text-slate-100">
                    Moduł Lucy_01 · Flota, Misje i Mapa Układu Słonecznego
                  </h1>
                  <p className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
                    {state.fleet.commandCenterName} · Jednostki: {state.fleet.totalVessels} · Hybryda SSH+MCP: {connectedSshMcpCount}/{state.fleet.vessels.length} · Autonomia statków: {autonomousShipsActiveCount}/{state.fleet.vessels.length}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={actionBusy === 'fleet-ssh-mcp'}
                  onClick={handleConnectAllShipsSshMcp}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold font-mono text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {actionBusy === 'fleet-ssh-mcp'
                    ? 'Łączenie SSH+MCP...'
                    : `Połącz wszystkie statki SSH+MCP (${connectedSshMcpCount}/${state.fleet.vessels.length})`}
                </button>
              </div>

              {/* Mass Effect Style Solar System Tactical Map with Full 8-Unit Fleet & SSH+MCP Sensors */}
              <SolarSystemMap
                vessels={state.fleet.vessels}
                missions={state.fleet.lucyMissions || []}
                sensorGrid={state.fleet.sensorGrid}
                allDisconnected={state.allDisconnected}
                onScanSensors={handleScanSensors}
                isScanningSensors={actionBusy === 'sensors'}
              />

              {/* All 8 Fleet Units — placed directly beneath Solar System Map */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-bold text-sm text-slate-100">
                    Wszystkie jednostki floty Lucy_01 ({state.fleet.vessels.length} / {state.fleet.totalVessels})
                  </h2>
                  <span className="font-mono text-xs text-emerald-400">
                    Łączna moc floty: {state.fleet.combinedReactorGw} GW · Obiekty w zasięgu sensorów: {state.fleet.sensorGrid?.totalDetectedObjects ?? 0} · Formacja: {state.fleet.activeFormation}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {state.fleet.vessels.map((vessel) => {
                    const isLucy = vessel.id === 'vessel-lucy-01';
                    return (
                      <div
                        key={vessel.id}
                        className={`border rounded-xl p-4 flex flex-col justify-between gap-3 ${
                          isLucy
                            ? 'bg-[#121c33] border-cyan-400'
                            : 'bg-[#141a28] border-slate-800'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-mono">
                            <span className="font-bold text-cyan-400">{vessel.callsign}</span>
                            <span
                              className={
                                vessel.status === 'ROZŁĄCZONY'
                                  ? 'text-rose-400 font-semibold'
                                  : vessel.status === 'AKTYWNY_W_MISJI'
                                    ? 'text-emerald-400 font-semibold'
                                    : 'text-amber-400 font-semibold'
                              }
                            >
                              {vessel.status}
                            </span>
                          </div>
                          <h3 className="font-bold text-sm text-slate-100">{vessel.vesselName}</h3>
                          <p className="text-xs text-slate-300 leading-relaxed">{vessel.assignedTask}</p>
                        </div>

                        <div className="space-y-2 pt-2.5 border-t border-slate-800/80 font-mono text-xs tabular-nums">
                          <div className="flex justify-between gap-2 text-slate-400">
                            <span>Sektor</span>
                            <span className="text-slate-100 font-semibold text-right">{vessel.sector.split('—')[0].trim()}</span>
                          </div>
                          <div className="flex justify-between text-slate-400">
                            <span>Zasięg sensorów</span>
                            <span className="text-sky-300 font-semibold">{vessel.sensorRangeAu ?? 0.34} AU (SSH+MCP)</span>
                          </div>
                          <div className="flex justify-between text-slate-400">
                            <span>Reaktor</span>
                            <span className="text-amber-400 font-semibold">{vessel.reactorGw} GW</span>
                          </div>
                          {vessel.sshMcpLink && (
                            <div className="pt-2 mt-1 border-t border-slate-800/80 space-y-0.5 text-[10px]">
                              <div className="flex justify-between">
                                <span className="text-slate-400">Hybryda SSH+MCP</span>
                                <span
                                  className={
                                    vessel.sshMcpLink.status === 'CONNECTED_SSH_MCP' && !state.allDisconnected
                                      ? 'text-emerald-400 font-semibold'
                                      : 'text-rose-400 font-semibold'
                                  }
                                >
                                  {vessel.sshMcpLink.status === 'CONNECTED_SSH_MCP' && !state.allDisconnected
                                    ? `POŁĄCZONY · ${vessel.sshMcpLink.latencyMs} ms`
                                    : 'ROZŁĄCZONY'}
                                </span>
                              </div>
                              <div className="text-cyan-300/90 truncate" title={vessel.sshMcpLink.sshEndpoint}>
                                {vessel.sshMcpLink.sshEndpoint}
                              </div>
                              <div className="text-slate-400 truncate" title={vessel.sshMcpLink.mcpEndpoint}>
                                {vessel.sshMcpLink.mcpEndpoint}
                              </div>
                              {vessel.autonomousAgent && (
                                <div className="flex justify-between pt-1 mt-1 border-t border-slate-800/70">
                                  <span className="text-slate-400">Agent autonomiczny</span>
                                  <span
                                    className={
                                      vessel.autonomousAgent.status === 'AUTONOMOUS_ACTIVE' && !state.allDisconnected
                                        ? 'text-emerald-300 font-semibold'
                                        : 'text-amber-400 font-semibold'
                                    }
                                  >
                                    {vessel.autonomousAgent.status === 'AUTONOMOUS_ACTIVE' && !state.allDisconnected
                                      ? `AKTYWNY · #${vessel.autonomousAgent.cycleCount}`
                                      : vessel.autonomousAgent.status === 'PAUSED'
                                        ? 'PAUZA'
                                        : 'OFFLINE'}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              handleFleetControl({
                                vesselId: vessel.id,
                                vesselStatus: 'AKTYWNY_W_MISJI',
                              })
                            }
                            className="w-full py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
                          >
                            Potwierdź gotowość misji
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Dedicated Lucy_01 Missions Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-sm text-slate-100">
                    Aktywne misje okrętu Lucy_01 ({(state.fleet.lucyMissions || []).length})
                  </h2>
                  <span className="font-mono text-xs text-sky-400">
                    Przekaźnik SSH+MCP: {state.doubleVpn.sshMcpHybrid?.status || 'CONNECTED'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(state.fleet.lucyMissions || []).map((mission) => (
                    <div
                      key={mission.id}
                      className="bg-[#121928] border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between font-mono text-xs">
                          <span className="text-sky-400 font-bold">{mission.code}</span>
                          <span
                            className={
                              mission.status === 'PRIORYTETOWA'
                                ? 'text-amber-400 font-semibold'
                                : 'text-emerald-400 font-semibold'
                            }
                          >
                            {mission.status}
                          </span>
                        </div>
                        <div className="font-bold text-sm text-slate-100">{mission.title}</div>
                        <p className="text-xs text-slate-300 leading-relaxed">{mission.objective}</p>
                      </div>
                      <div className="space-y-2 pt-2 border-t border-slate-800/80 font-mono text-[11px]">
                        <div className="flex items-center justify-between text-slate-400">
                          <span>Sektor: {mission.sector}</span>
                          <span className="text-cyan-300 font-semibold tabular-nums">
                            Postęp: {mission.progressPct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-sky-400 rounded-full"
                            style={{ width: `${mission.progressPct}%` }}
                          />
                        </div>
                        <div className="text-slate-400">
                          Jednostki: <span className="text-slate-200">{mission.assignedUnits.join(', ')}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeSection === 'chat' && (
          <div className="lg:col-span-12">
            <ChatModule
              state={state}
              chatTarget={chatTarget}
              onChangeTarget={setChatTarget}
              isChatSubmitting={isChatSubmitting}
              onDelegateTask={delegateNikolaTask}
              chatError={chatError}
              onDismissError={() => setChatError(null)}
              onSendMessage={sendChatMessage}
              onClearMessages={handleClearChatMessages}
              lastPulseNonce={uePulseNonce}
              lastPulseTargetId={uePulseTargetId}
              focusTargetId={ueFocusTargetId}
            />
          </div>
        )}

        {activeSection === 'security' && (
          <div className="lg:col-span-12 flex flex-col gap-6">
            <div className="bg-[#0f131d] border border-slate-800 rounded-xl p-6 flex flex-col gap-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <h1 className="text-lg font-bold text-slate-100">
                    Audyt zabezpieczeń, skanowanie backdoorów i ustawienia fabryczne
                  </h1>
                  <p className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
                    Ostatni reset fabryczny: {new Date(state.lastFactoryResetAt).toLocaleString()} · Ostatnia synchronizacja: {new Date(state.lastSynchronizedAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={actionBusy === 'disconnect' || state.allDisconnected}
                    onClick={handleDisconnectAll}
                    className="px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {actionBusy === 'disconnect'
                      ? 'Rozłączanie...'
                      : state.allDisconnected
                        ? 'Wszystko rozłączone'
                        : 'Rozłącz wszystko'}
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy === 'audit'}
                    onClick={handleRunSecurityAudit}
                    className="px-4 py-2 rounded-lg bg-[#141a28] hover:bg-[#1d2538] border border-slate-700 text-slate-100 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {actionBusy === 'audit' ? 'Skanowanie...' : 'Uruchom audyt ponownie'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(true)}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Przywróć ustawienia fabryczne
                  </button>
                </div>
              </div>

              {/* Inline Factory Reset Confirmation */}
              {confirmResetOpen && (
                <div className="bg-[#1b1512] border border-amber-500/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-amber-300">
                      Potwierdź przywrócenie ustawień fabrycznych
                    </div>
                    <p className="text-xs text-slate-300 mt-1">
                      Wyczyszczony zostanie bieżący stan sesyjny, historia terminala i czatu, a następnie uruchomiony zostanie czysty skan bezpieczeństwa.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmResetOpen(false)}
                      className="px-3.5 py-2 rounded-lg bg-[#0f131d] border border-slate-700 text-slate-300 text-xs font-medium whitespace-nowrap cursor-pointer"
                    >
                      Anuluj
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy === 'reset'}
                      onClick={handleFactoryReset}
                      className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs whitespace-nowrap cursor-pointer"
                    >
                      {actionBusy === 'reset' ? 'Resetowanie...' : 'Potwierdź reset fabryczny'}
                    </button>
                  </div>
                </div>
              )}

              {/* Network Isolation & Infrastructure External Cut Matrix */}
              {state.networkIsolation && (
                <div className="space-y-3 pt-2 border-t border-slate-800">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                      <h2 className="font-bold text-sm text-slate-100">
                        Izolacja zewnętrznych połączeń w całej podłączonej infrastrukturze ({state.networkIsolation.nodes.length} węzłów)
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5 font-mono">
                        Polityka zapory: {state.networkIsolation.activeFirewallPolicy}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={actionBusy === 'isolation'}
                        onClick={() =>
                          handleSetNetworkIsolation(
                            isOfflineMode ? 'STANDARD_DOUBLE_VPN' : 'OFFLINE_EXTERNAL_CUT'
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg font-mono text-xs font-semibold cursor-pointer ${
                          isOfflineMode
                            ? 'bg-rose-500 text-slate-950'
                            : 'bg-[#141a28] border border-rose-500/40 text-rose-200 hover:bg-rose-500/20'
                        }`}
                      >
                        {isOfflineMode ? 'Tryb Offline: AKTYWNY' : 'Włącz Tryb Offline'}
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy === 'isolation'}
                        onClick={() =>
                          handleSetNetworkIsolation(
                            isFleetOnlyMode ? 'STANDARD_DOUBLE_VPN' : 'FLEET_ONLY_ISOLATED'
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg font-mono text-xs font-semibold cursor-pointer ${
                          isFleetOnlyMode
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-[#141a28] border border-amber-500/40 text-amber-200 hover:bg-amber-500/20'
                        }`}
                      >
                        {isFleetOnlyMode ? 'Tylko Flota: AKTYWNY' : 'Włącz Tylko Flota'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 font-mono text-[11px]">
                    {state.networkIsolation.nodes.map((node) => (
                      <div
                        key={node.id}
                        className="p-3 rounded-lg bg-[#121826] border border-slate-800 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-100 font-semibold truncate">{node.name}</span>
                          <span
                            className={
                              node.externalConnectionsStatus === 'BLOCKED_OFFLINE'
                                ? 'text-rose-400 font-bold shrink-0'
                                : node.externalConnectionsStatus === 'BLOCKED_FLEET_ONLY'
                                  ? 'text-amber-300 font-bold shrink-0'
                                  : 'text-emerald-400 font-semibold shrink-0'
                            }
                          >
                            {node.externalConnectionsStatus === 'BLOCKED_OFFLINE'
                              ? 'ZEWN. ODCIĘTE'
                              : node.externalConnectionsStatus === 'BLOCKED_FLEET_ONLY'
                                ? 'TYLKO FLOTA'
                                : 'DOUBLE-VPN'}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">{node.firewallRule}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Authorized Emergency Break-Glass Procedures & Rescue Scripts for Lucy_01 */}
              {state.emergencyRecovery && (
                <div className="space-y-4 pt-2 border-t border-slate-800">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h2 className="font-bold text-sm text-slate-100">
                        Procedury awaryjne, kanał Break-Glass i skrypty ratunkowe przejęcia infrastruktury Lucy_01
                      </h2>
                      <p className="text-xs text-slate-400 mt-1 font-mono">
                        Kanał: {state.emergencyRecovery.failsafeChannelEndpoint} · Ochrona: {state.emergencyRecovery.cryptographicGuard}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-3 py-1.5 rounded-lg font-mono text-xs font-semibold border ${
                          state.emergencyRecovery.overrideActive
                            ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                            : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        }`}
                      >
                        {state.emergencyRecovery.overrideActive
                          ? 'PRZEJĘCIE LUCY_01: AKTYWNE'
                          : 'KANAŁ RATUNKOWY: UZBROJONY'}
                      </span>
                      {state.emergencyRecovery.overrideActive && (
                        <button
                          type="button"
                          disabled={actionBusy === 'emergency'}
                          onClick={handleDeactivateEmergency}
                          className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-mono text-slate-100 transition-colors cursor-pointer"
                        >
                          Przywróć tryb nominalny
                        </button>
                      )}
                    </div>
                  </div>

                  {state.emergencyRecovery.lastExecutionReport && (
                    <div className="p-3 rounded-lg bg-[#141f2d] border border-amber-400/40 font-mono text-xs text-amber-200">
                      {state.emergencyRecovery.lastExecutionReport}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {state.emergencyRecovery.scripts.map((scr) => {
                      const isExpanded = expandedScriptId === scr.id;
                      return (
                        <div
                          key={scr.id}
                          className={`rounded-xl p-4 border flex flex-col justify-between gap-3 ${
                            scr.status === 'EXECUTED'
                              ? 'bg-[#171d2c] border-amber-400/60'
                              : 'bg-[#141a28] border-slate-800'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between font-mono text-[11px]">
                              <span className="text-cyan-400 font-bold">{scr.code}</span>
                              <span
                                className={
                                  scr.status === 'EXECUTED'
                                    ? 'text-amber-300 font-semibold'
                                    : scr.status === 'ARMED'
                                      ? 'text-emerald-400 font-semibold'
                                      : 'text-sky-300 font-semibold'
                                }
                              >
                                {scr.status === 'EXECUTED'
                                  ? `WYKONANO (${scr.executionCount}x)`
                                  : scr.status === 'ARMED'
                                    ? 'UZBROJONY'
                                    : 'GOTOWY'}
                              </span>
                            </div>
                            <h3 className="font-bold text-sm text-slate-100">{scr.title}</h3>
                            <div className="text-xs text-slate-300">Cel: {scr.targetSystem}</div>
                            <div className="text-[11px] font-mono text-slate-400">
                              Wyzwalacz: {scr.triggerCondition} · {scr.protocol}
                            </div>

                            {isExpanded && (
                              <pre className="mt-2 p-2.5 rounded-lg bg-[#080b12] border border-slate-800 font-mono text-[10px] text-emerald-300 overflow-x-auto leading-relaxed whitespace-pre-wrap">
                                {scr.scriptPreview}
                              </pre>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                            <button
                              type="button"
                              onClick={() => setExpandedScriptId(isExpanded ? null : scr.id)}
                              className="text-xs font-mono text-slate-300 hover:text-cyan-300 cursor-pointer"
                            >
                              {isExpanded ? 'Ukryj skrypt' : 'Pokaż skrypt'}
                            </button>
                            <button
                              type="button"
                              disabled={actionBusy === 'emergency'}
                              onClick={() => handleExecuteRescueScript(scr.id)}
                              className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold font-mono text-xs transition-colors cursor-pointer"
                            >
                              Uruchom procedurę
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Summary KPIs */}
              {audit && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums pt-2 border-t border-slate-800">
                    <div className="bg-[#141a28] border border-slate-800 rounded-xl p-4">
                      <div className="text-xs text-slate-400">Status ogólny</div>
                      <div
                        className={`text-lg font-bold mt-1 ${
                          audit.overallStatus === 'CLEAN' ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {audit.overallStatus === 'CLEAN' ? 'CZYSTY (ZWERYFIKOWANO)' : 'WYMAGA UWAGI'}
                      </div>
                    </div>
                    <div className="bg-[#141a28] border border-slate-800 rounded-xl p-4">
                      <div className="text-xs text-slate-400">Wykryte backdoory</div>
                      <div className="text-lg font-bold mt-1 text-emerald-400">
                        {audit.backdoorFindingsCount}
                      </div>
                    </div>
                    <div className="bg-[#141a28] border border-slate-800 rounded-xl p-4">
                      <div className="text-xs text-slate-400">Przeskanowane pliki</div>
                      <div className="text-lg font-bold mt-1 text-slate-100">
                        {audit.filesScanned}
                      </div>
                    </div>
                    <div className="bg-[#141a28] border border-slate-800 rounded-xl p-4">
                      <div className="text-xs text-slate-400">Zarejestrowane trasy API</div>
                      <div className="text-lg font-bold mt-1 text-cyan-400">
                        {audit.registeredRoutes.length}
                      </div>
                    </div>
                  </div>

                  {/* Individual Security Checks */}
                  <div className="space-y-3">
                    <h2 className="font-bold text-sm text-slate-100">
                      Szczegóły kontroli bezpieczeństwa ({audit.auditId})
                    </h2>
                    <div className="grid grid-cols-1 gap-3">
                      {audit.checks.map((chk) => (
                        <div
                          key={chk.id}
                          className="bg-[#141a28] border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="text-sm font-semibold text-slate-100">{chk.title}</div>
                            <div className="text-xs text-slate-300 leading-relaxed">{chk.details}</div>
                          </div>
                          <span
                            className={`font-mono text-xs font-bold shrink-0 ${
                              chk.status === 'PASS'
                                ? 'text-emerald-400'
                                : chk.status === 'WARNING'
                                  ? 'text-amber-400'
                                  : 'text-rose-400'
                            }`}
                          >
                            {chk.status === 'PASS' ? 'ZWERYFIKOWANO' : chk.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
        {activeSection === 'mesh' && state.meshHamachi && (
          <MeshHamachiPanel
            mesh={state.meshHamachi}
            allDisconnected={state.allDisconnected}
            isFleetOnlyMode={isFleetOnlyMode}
            isOfflineMode={isOfflineMode}
            busy={actionBusy === 'mesh'}
            onConfigureMesh={handleConfigureMesh}
            onDeployMesh={handleDeployMesh}
          />
        )}
        {activeSection === 'si' && state.shadowSi && (
          <ShadowSiPanel
            shadowSi={state.shadowSi}
            vllmModelId={state.vllmEngine.modelId}
            vllmRamGb={state.vllmEngine.ramPinnedGb}
            vllmVramGb={state.vllmEngine.vramPinnedGb}
            vllmThroughputTokSec={state.vllmEngine.throughputTokensPerSec}
            authorizedOperator={state.vllmEngine.authorizedOperator}
            allDisconnected={state.allDisconnected}
            isFleetOnlyMode={isFleetOnlyMode}
            busy={actionBusy === 'si'}
            onMigrateSi={handleMigrateShadowSi}
            onProcureModule={handleProcureSiModule}
          />
        )}
        {activeSection === 'vault' && (
          <div className="lg:col-span-12">
            <OperatorVaultPanel
              vault={state.operatorVault}
              onVaultStateChange={fetchState}
              onAskNikolaAboutItem={handleAskNikolaAboutVaultItem}
            />
          </div>
        )}
      </main>
    </div>
  );
}
