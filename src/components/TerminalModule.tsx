import React, { useRef, useState } from 'react';
import type { ShadowSiSystemState } from '../types/systemState';
import {
  UnrealEngineViewport,
  type UnrealEntitySelection,
} from './UnrealEngineViewport';

interface TerminalModuleProps {
  state: ShadowSiSystemState;
  isTermRunning: boolean;
  terminalError?: string | null;
  onDismissError?: () => void;
  onExecuteCommand: (rawCmd: string) => Promise<void>;
  lastPulseNonce: number;
  lastPulseTargetId: string | null;
  focusTargetId: string | null;
}

export const TerminalModule: React.FC<TerminalModuleProps> = ({
  state,
  isTermRunning,
  terminalError,
  onDismissError,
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
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const outputRef = useRef<HTMLDivElement | null>(null);

  const deployedAssets = state.deployedAssets || [];

  const scrollToLatest = () => {
    const el = outputRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  };

  const handleCopyOutput = async (id: string, text: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // Clipboard API may be unavailable in restricted frames
    }
  };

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
      {/* Interactive Wizualizacja Three.js Console Window */}
      <div className="bg-[#0f131d] border border-slate-800 rounded-xl flex flex-col h-[540px] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#141a28] border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono text-xs font-bold text-cyan-400 shrink-0">
              SHADOW TERMINAL · AI SHELL
            </span>
            <span className="font-mono text-xs font-semibold text-slate-200 truncate">
              {state.linux.currentUser}@{state.linux.hostname}:{state.linux.workingDirectory}
            </span>
            <span className="text-xs font-mono text-slate-400 hidden sm:inline">
              · {state.kernelVersion}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {state.linux.terminalHistory.length > 0 && (
              <button
                type="button"
                onClick={scrollToLatest}
                className="text-xs font-mono text-emerald-300 hover:text-emerald-200 transition-colors whitespace-nowrap cursor-pointer"
              >
                Najnowsze ↓
              </button>
            )}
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
                Cel 3D Three.js: {selectedEntity.name}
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
          ref={outputRef}
          data-testid="terminal-output-log"
          className="flex-1 p-4 font-mono text-xs overflow-y-auto space-y-3 bg-[#080b12]"
        >
          {state.linux.terminalHistory.length === 0 ? (
            <div className="text-slate-400 leading-relaxed space-y-2">
              <p>
                Interaktywny Terminal <span className="text-cyan-300 font-semibold">{state.osName}</span> — aktywny interpreter <span className="text-emerald-300 font-semibold">Nikola AI Shell</span> (obsługuje dowolne polecenie, komendy Linux, pliki projektu i dyrektywy <span className="text-amber-300">/root</span>).
              </p>
              <p className="text-slate-500">
                Przykłady: `sysinfo`, `ls src`, `cat package.json`, `grep invokeLucy`, `echo test`, `256 * 12`, `nikola status`, `help` albo dowolne pytanie/zadanie po polsku lub angielsku.
              </p>
            </div>
          ) : (
            state.linux.terminalHistory.map((item) => {
              const exitCode = item.rootReport?.exitCode ?? 0;
              return (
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
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded border tabular-nums ${
                          exitCode === 0
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                            : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                        }`}
                      >
                        EXIT {exitCode}
                      </span>
                      {item.rootReport && (
                        <span className="text-[11px] text-cyan-400 tabular-nums hidden sm:inline">
                          {item.rootReport.reportId}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCopyOutput(item.id, item.output)}
                        className="text-[10px] text-slate-400 hover:text-cyan-300 cursor-pointer"
                      >
                        {copiedId === item.id ? 'Skopiowano' : 'Kopiuj'}
                      </button>
                    </div>
                  </div>
                  <div className="text-slate-300 whitespace-pre-wrap break-words bg-[#0f131d] border border-slate-800/90 p-3 rounded-lg leading-relaxed">
                    {item.output}
                  </div>
                </div>
              );
            })
          )}
          {isTermRunning && (
            <div className="flex items-center gap-2 text-cyan-300 bg-[#0f131d] border border-cyan-500/30 rounded-lg px-3 py-2.5">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
              <span>Nikola wykonuje polecenie w terminalu...</span>
            </div>
          )}
        </div>

        {terminalError && (
          <div className="px-4 py-2 bg-rose-950/75 border-t border-rose-500/40 text-xs font-mono text-rose-200 flex items-center justify-between gap-2">
            <span>{terminalError}</span>
            {onDismissError && (
              <button
                type="button"
                onClick={onDismissError}
                className="text-rose-300 hover:text-white cursor-pointer shrink-0"
              >
                Zamknij
              </button>
            )}
          </div>
        )}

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
                ? 'Wpisz dowolną dyrektywę /root (systemową, analizę AI lub wdrożenie)...'
                : 'Wpisz dowolne polecenie (np. ls src, cat package.json, echo, 256*12, pytanie AI lub /root ...)'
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

      {/* Live 3D Wizualizacja Three.js Interactive Tactical Stage */}
      <div className="bg-[#0e121a] border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-100">
            Silnik Graficzny Wizualizacja Three.js · Interaktywna Scena 3D (Lumen GI &amp; Nanite)
          </span>
          <span className="font-mono text-sky-400 tabular-nums">
            Flota: {state.fleet.vessels.length} jedn. · Wdrożenia /root: {deployedAssets.length} · {state.unrealEngine.renderResolution}
          </span>
        </div>
        <div className="h-[320px] w-full">
          <UnrealEngineViewport
            engine={state.unrealEngine}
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
