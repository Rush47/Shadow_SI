import React, { useState } from 'react';
import type { EchoSpacetimeSystemState } from '../types/echoLinux';
import {
  UnrealEngineViewport,
  type UnrealEntitySelection,
} from './UnrealEngineViewport';

interface UnrealTerminalModuleProps {
  state: EchoSpacetimeSystemState;
  isTermRunning: boolean;
  onExecuteCommand: (rawCmd: string) => Promise<void>;
  lastPulseNonce: number;
  lastPulseTargetId: string | null;
  focusTargetId: string | null;
}

export const UnrealTerminalModule: React.FC<UnrealTerminalModuleProps> = ({
  state,
  isTermRunning,
  onExecuteCommand,
  lastPulseNonce,
  lastPulseTargetId,
  focusTargetId,
}) => {
  const [termInput, setTermInput] = useState('');
  const [termHistoryCursor, setTermHistoryCursor] = useState<number | null>(null);
  const [rootModeActive, setRootModeActive] = useState(false);
  const [selectedEntity, setSelectedEntity] = useState<UnrealEntitySelection | null>(null);
  const [localPulseNonce, setLocalPulseNonce] = useState(0);
  const [localPulseTargetId, setLocalPulseTargetId] = useState<string | null>(null);
  const [localFocusTargetId, setLocalFocusTargetId] = useState<string | null>(null);

  const deployedAssets = state.deployedAssets || [];

  const handleRunCommand = async (rawCmd: string) => {
    const trimmed = rawCmd.trim();
    if (!trimmed || isTermRunning) return;
    const finalCmd =
      rootModeActive && !trimmed.toLowerCase().startsWith('/root') && trimmed.toLowerCase() !== 'clear'
        ? `/root ${trimmed}`
        : trimmed;

    setLocalPulseNonce((n) => n + 1);
    setLocalPulseTargetId(selectedEntity?.id || null);
    await onExecuteCommand(finalCmd);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!termInput.trim() || isTermRunning) return;
    const cmd = termInput;
    setTermInput('');
    setTermHistoryCursor(null);
    await handleRunCommand(cmd);
  };

  const handleEntitySelect = (entity: UnrealEntitySelection | null) => {
    setSelectedEntity(entity);
    if (entity) {
      setLocalFocusTargetId(entity.id);
      setLocalPulseTargetId(entity.id);
      setLocalPulseNonce((n) => n + 1);
    } else {
      setLocalFocusTargetId('ALL');
    }
  };

  const combinedPulseNonce = lastPulseNonce + localPulseNonce;
  const effectivePulseTarget = localPulseTargetId || lastPulseTargetId || selectedEntity?.id || null;
  const effectiveFocusTarget = focusTargetId || localFocusTargetId || null;

  return (
    <div className="flex flex-col gap-6">
      {/* Interactive Unreal Engine 5.5 Console Window */}
      <div className="bg-[#0f131d] border border-slate-800 rounded-xl flex flex-col h-[520px] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#141a28] border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono text-xs font-bold text-cyan-400 shrink-0">
              UE 5.5 TERMINAL
            </span>
            <span className="font-mono text-xs font-semibold text-slate-200 truncate">
              {state.linux.currentUser}@{state.linux.hostname}:{state.linux.workingDirectory}
            </span>
            <span className="text-xs font-mono text-slate-400 hidden sm:inline">
              · {state.kernelVersion}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onExecuteCommand('sysinfo')}
              className="text-xs font-mono text-slate-300 hover:text-cyan-300 transition-colors whitespace-nowrap cursor-pointer"
            >
              Diagnostyka
            </button>
            <button
              type="button"
              onClick={() => onExecuteCommand('help')}
              className="text-xs font-mono text-slate-300 hover:text-cyan-300 transition-colors whitespace-nowrap cursor-pointer"
            >
              Pomoc
            </button>
            <button
              type="button"
              onClick={() => onExecuteCommand('clear')}
              className="text-xs font-mono text-cyan-400 hover:text-cyan-300 transition-colors whitespace-nowrap cursor-pointer"
            >
              Wyczyść ekran
            </button>
          </div>
        </div>

        {/* Selected 3D Actor Direct Context Bar */}
        {selectedEntity && (
          <div className="px-4 py-2 bg-[#0d1926] border-b border-cyan-500/30 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-emerald-400 font-bold shrink-0">
                Cel 3D UE 5.5: {selectedEntity.name}
              </span>
              <span className="text-slate-300 truncate">{selectedEntity.sector}</span>
              {selectedEntity.ip && (
                <span className="text-cyan-300 shrink-0">({selectedEntity.ip})</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={isTermRunning}
                onClick={() => onExecuteCommand(`Jakie parametry ma ${selectedEntity.name}?`)}
                className="px-2.5 py-1 rounded bg-[#141a28] hover:bg-cyan-500/20 border border-slate-700 text-cyan-300 cursor-pointer"
              >
                Status
              </button>
              <button
                type="button"
                disabled={isTermRunning}
                onClick={() => onExecuteCommand(selectedEntity.suggestedCommand)}
                className="px-2.5 py-1 rounded bg-[#141a28] hover:bg-emerald-500/20 border border-slate-700 text-emerald-300 cursor-pointer"
              >
                {selectedEntity.suggestedCommand}
              </button>
            </div>
          </div>
        )}

        {/* Terminal Manual-Scroll Output Area (STRICTLY NO AUTO-SCROLL) */}
        <div
          data-testid="terminal-output-log"
          className="flex-1 p-4 font-mono text-xs overflow-y-auto space-y-3 bg-[#080b12]"
        >
          {state.linux.terminalHistory.length === 0 ? (
            <div className="text-slate-400 leading-relaxed space-y-2">
              <p>
                Interaktywny Terminal <span className="text-cyan-300 font-semibold">{state.osName}</span> spięty na żywo z silnikiem <span className="text-sky-300 font-semibold">Unreal Engine 5.5 (Lumen + Nanite)</span>.
              </p>
              <p className="text-slate-500">
                Kliknij dowolny obiekt w scenie 3D poniżej albo wpisz komendę (`sysinfo`, `flota`, `obiekty`, `mesh`, `ping &lt;cel&gt;`, `help`), pytanie opisowe lub dyrektywę `/root Stwórz ... Nazwij ją: &lt;Nazwa&gt;`.
              </p>
            </div>
          ) : (
            state.linux.terminalHistory.map((item) => (
              <div key={item.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-slate-400">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-emerald-400 font-bold shrink-0">
                      {state.linux.currentUser}@{state.linux.hostname}:~#
                    </span>
                    <span className="text-slate-100 font-semibold break-all">
                      {item.command}
                    </span>
                  </div>
                  {item.rootReport && (
                    <span className="text-[11px] text-cyan-400 tabular-nums shrink-0">
                      {item.rootReport.reportId}
                    </span>
                  )}
                </div>
                <div className="text-slate-300 whitespace-pre-wrap bg-[#0f131d] border border-slate-800/90 p-3 rounded-lg leading-relaxed">
                  {item.output}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Terminal Interactive Input + /root Toggle */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-3 bg-[#141a28] border-t border-slate-800"
        >
          <button
            type="button"
            aria-pressed={rootModeActive}
            onClick={() => setRootModeActive((prev) => !prev)}
            title="Automatycznie poprzedzaj komendy uprawnieniami /root"
            className={`px-2.5 py-2 rounded-lg border font-mono text-xs transition-colors cursor-pointer shrink-0 ${
              rootModeActive
                ? 'bg-amber-400 border-amber-300 text-slate-950 font-bold'
                : 'bg-[#080b12] border-slate-700 text-slate-300 hover:border-amber-400/60'
            }`}
          >
            /root
          </button>
          <label
            htmlFor="terminal-command-input"
            className="font-mono text-xs text-emerald-400 font-bold shrink-0 hidden sm:inline"
          >
            {state.linux.currentUser}@{state.linux.hostname}:~#
          </label>
          <input
            id="terminal-command-input"
            type="text"
            value={termInput}
            onChange={(e) => {
              setTermInput(e.target.value);
              setTermHistoryCursor(null);
            }}
            onKeyDown={(e) => {
              const cmds = state.linux.terminalHistory.map((h) => h.command);
              if (e.key === 'ArrowUp' && cmds.length > 0) {
                e.preventDefault();
                const nextIdx =
                  termHistoryCursor === null ? cmds.length - 1 : Math.max(0, termHistoryCursor - 1);
                setTermHistoryCursor(nextIdx);
                setTermInput(cmds[nextIdx] || '');
              } else if (e.key === 'ArrowDown' && termHistoryCursor !== null) {
                e.preventDefault();
                if (termHistoryCursor >= cmds.length - 1) {
                  setTermHistoryCursor(null);
                  setTermInput('');
                } else {
                  const nextIdx = termHistoryCursor + 1;
                  setTermHistoryCursor(nextIdx);
                  setTermInput(cmds[nextIdx] || '');
                }
              }
            }}
            placeholder={
              rootModeActive
                ? 'Wpisz dyrektywę /root (np. Stwórz stację kosmiczną ... Nazwij ją: Orbital_station)...'
                : 'Wpisz komendę (sysinfo, flota, obiekty, mesh, help), pytanie lub /root ...'
            }
            className="flex-1 min-w-[200px] bg-[#080b12] border border-slate-800 rounded-lg px-3 py-2 font-mono text-xs text-slate-100 focus:outline-none focus:border-cyan-500 placeholder-slate-500"
          />
          <button
            type="submit"
            disabled={isTermRunning || !termInput.trim()}
            className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold font-mono text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isTermRunning ? 'Wykonywanie...' : 'Wykonaj'}
          </button>
        </form>
      </div>

      {/* Live 3D Unreal Engine 5.5 Interactive Tactical Stage */}
      <div className="bg-[#0e121a] border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-100">
            Silnik Graficzny Unreal Engine 5.5 · Interaktywna Scena 3D (Lumen GI &amp; Nanite)
          </span>
          <span className="font-mono text-sky-400 tabular-nums">
            Flota: {state.fleet.vessels.length} jedn. · Wdrożenia /root: {deployedAssets.length} · {state.unityEngine.renderResolution}
          </span>
        </div>
        <div className="h-[320px] w-full">
          <UnrealEngineViewport
            engine={state.unityEngine}
            vessels={state.fleet.vessels}
            deployedAssets={deployedAssets}
            raidMirror={state.raidMirror}
            selectedEntityId={selectedEntity?.id || null}
            onSelectEntity={handleEntitySelect}
            lastPulseNonce={combinedPulseNonce}
            lastPulseTargetId={effectivePulseTarget}
            focusTargetId={effectiveFocusTarget}
          />
        </div>
      </div>
    </div>
  );
};
