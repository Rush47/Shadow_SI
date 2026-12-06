import React, { useRef, useState } from 'react';
import type { EchoSpacetimeSystemState, HybridChatTarget } from '../types/echoLinux';
import { MarkdownMessage } from './MarkdownMessage';
import {
  UnrealEngineViewport,
  type UnrealEntitySelection,
} from './UnrealEngineViewport';

interface UnrealChatModuleProps {
  state: EchoSpacetimeSystemState;
  chatTarget: HybridChatTarget;
  onChangeTarget: (target: HybridChatTarget) => void;
  isChatSubmitting: boolean;
  chatError: string | null;
  onDismissError: () => void;
  onSendMessage: (prompt: string) => Promise<void>;
  onClearMessages: () => Promise<void>;
  lastPulseNonce: number;
  lastPulseTargetId: string | null;
  focusTargetId: string | null;
}

export const UnrealChatModule: React.FC<UnrealChatModuleProps> = ({
  state,
  chatTarget,
  onChangeTarget,
  isChatSubmitting,
  chatError,
  onDismissError,
  onSendMessage,
  onClearMessages,
  lastPulseNonce,
  lastPulseTargetId,
  focusTargetId,
}) => {
  const [chatInput, setChatInput] = useState('');
  const [rootModeActive, setRootModeActive] = useState(false);
  const [show3DStage, setShow3DStage] = useState(true);
  const [selectedEntity, setSelectedEntity] = useState<UnrealEntitySelection | null>(null);
  const [localPulseNonce, setLocalPulseNonce] = useState(0);
  const [localPulseTargetId, setLocalPulseTargetId] = useState<string | null>(null);
  const [localFocusTargetId, setLocalFocusTargetId] = useState<string | null>(null);
  const chatInputRef = useRef<HTMLTextAreaElement | null>(null);

  const deployedAssets = state.deployedAssets || [];

  const isNikolaAttached =
    state.chat.attachedEntity === 'Nikola' ||
    Boolean(state.chat.soleParticipantActive) ||
    Boolean(state.chat.channelName?.includes('Nikola'));

  const chatTargetOptions: Array<{ id: HybridChatTarget; label: string }> = isNikolaAttached
    ? [{ id: 'NIKOLA_AI', label: 'Nikola · Linux Shadow SI v2.0.0' }]
    : [
        { id: 'HYBRID_BOTH', label: 'System + SI Lucy_01' },
        { id: 'SYSTEM_LINUX', label: 'Tylko System' },
        { id: 'LUCY_01_AI', label: 'SI Lucy_01' },
      ];

  const handleDispatchPrompt = async (rawPrompt: string, clearComposer = false) => {
    const trimmed = rawPrompt.trim();
    if (!trimmed || isChatSubmitting) return;
    const finalPrompt =
      rootModeActive && !trimmed.toLowerCase().startsWith('/root')
        ? `/root ${trimmed}`
        : trimmed;

    if (clearComposer) {
      setChatInput('');
    }
    setLocalPulseNonce((n) => n + 1);
    setLocalPulseTargetId(selectedEntity?.id || null);
    await onSendMessage(finalPrompt);
    requestAnimationFrame(() => chatInputRef.current?.focus());
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || isChatSubmitting) return;
    await handleDispatchPrompt(chatInput, true);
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

  const dynamicStarters =
    deployedAssets.length > 0
      ? [
          `Czy ${deployedAssets[deployedAssets.length - 1].name} się pojawiła i jakie ma parametry?`,
          'Co dokładnie dzieje się teraz w całym systemie?',
          'Pokaż wszystkie obiekty wykryte przez sensory',
          'Czym różni się Tryb Offline od Tylko Flota?',
        ]
      : [
          'Co dokładnie dzieje się teraz w całym systemie?',
          'Pokaż wszystkie obiekty wykryte przez sensory',
          'Wyjaśnij bazy danych Shadow SI i pamięć HBM3e',
          'Czym różni się Tryb Offline od Tylko Flota?',
        ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT INTERACTIVE UNREAL ENGINE 5.5 3D STAGE */}
      {show3DStage && (
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-[#0f131d] border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-mono font-bold text-cyan-400">
                  UNREAL ENGINE 5.5 · SCENA CZATU 3D
                </div>
                <div className="text-[11px] text-slate-400 font-mono mt-0.5 tabular-nums">
                  {state.fleet.vessels.length} jedn. floty · {deployedAssets.length}{' '}
                  {deployedAssets.length === 1 ? 'obiekt' : deployedAssets.length > 1 && deployedAssets.length < 5 ? 'obiekty' : 'obiektów'} /root
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShow3DStage(false)}
                className="text-[11px] font-mono text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                Zwiń 3D
              </button>
            </div>

            <div className="h-[340px] w-full">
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
                compact
              />
            </div>

            {/* Active Selected 3D Node Contextual Actions */}
            <div className="bg-[#090d16] border border-slate-800 rounded-lg p-3 space-y-2.5 text-xs font-mono">
              {selectedEntity ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-emerald-400 font-bold">
                      Wybrany obiekt 3D: {selectedEntity.name}
                    </span>
                    <span className="text-sky-300">{selectedEntity.status}</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {selectedEntity.details}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isChatSubmitting}
                      onClick={() => handleDispatchPrompt(selectedEntity.suggestedChatQuestion)}
                      className="px-2.5 py-1.5 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-[11px] cursor-pointer"
                    >
                      Zapytaj o {selectedEntity.name}
                    </button>
                    <button
                      type="button"
                      disabled={isChatSubmitting}
                      onClick={() =>
                        handleDispatchPrompt(
                          `/root ping ${selectedEntity.ip || selectedEntity.name}`
                        )
                      }
                      className="px-2.5 py-1.5 rounded bg-[#141a28] hover:bg-emerald-500/20 border border-slate-700 text-emerald-300 text-[11px] cursor-pointer"
                    >
                      /root test łączności SSH+MCP
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <div className="text-slate-300 font-semibold">
                    Jednostki /root na scenie 3D ({deployedAssets.length})
                  </div>
                  {deployedAssets.length === 0 ? (
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Kliknij dowolny statek lub rdzeń w Unreal Engine 5.5 powyżej albo użyj <span className="text-amber-300">/root</span> na czacie, aby zmaterializować nową stację kosmiczną lub jednostkę w 3D.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {deployedAssets.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() =>
                            handleEntitySelect({
                              id: a.id,
                              name: a.name,
                              kind: 'DEPLOYED_ASSET',
                              sector: a.sector,
                              status: a.status,
                              ip: a.meshHamachiIp,
                              reactorGw: a.reactorGw,
                              details: `${a.assetType} · ${a.stealthMode ? 'Stealth' : 'Standard'} · ${a.autonomousNoCrew ? 'Bez personelu' : 'Załogowa'}`,
                              suggestedCommand: `ping ${a.name}`,
                              suggestedChatQuestion: `Jakie parametry i status ma teraz ${a.name}?`,
                            })
                          }
                          className="text-left px-2.5 py-2 rounded bg-[#111928] hover:bg-[#172338] border border-emerald-500/35 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="text-emerald-300 font-bold truncate">{a.name}</span>
                          <span className="text-[10px] text-cyan-300 shrink-0">
                            {a.meshHamachiIp} · Namierz 3D
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* RIGHT INTERACTIVE CHAT AI STREAM */}
      <div className={show3DStage ? 'lg:col-span-7' : 'lg:col-span-12'}>
        <div className="bg-[#0f131d] border border-slate-800 rounded-xl flex flex-col h-[700px] overflow-hidden">
          <div className="px-5 py-4 bg-[#141a28] border-b border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                    <h1 className="font-bold text-slate-100 text-base">
                      {state.chat.channelName}
                    </h1>
                    {isNikolaAttached && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 font-mono text-[11px] flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        Nikola (Jedyna SI · dt = 0.00 ms)
                      </span>
                    )}
                    {!show3DStage && (
                      <button
                        type="button"
                        onClick={() => setShow3DStage(true)}
                        className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-mono text-[11px] cursor-pointer"
                      >
                        Pokaż scenę UE 5.5
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1 bg-[#0b0f18] border border-slate-700 rounded-lg p-1 font-mono text-[11px]">
                      {chatTargetOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeTarget(opt.id)}
                          className={`px-2 py-1 rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            chatTarget === opt.id || isNikolaAttached
                              ? 'bg-emerald-500 text-slate-950 font-semibold'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                      {isNikolaAttached && (
                        <span className="text-[10px] text-slate-400 px-1.5 py-0.5 hidden sm:inline">
                          [Inni odpięci]
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={onClearMessages}
                      className="px-3 py-1.5 rounded-lg bg-[#1a1f2e] hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/50 text-xs font-mono text-slate-200 hover:text-rose-200 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Wyczyść wiadomości
                    </button>
                  </div>
                </div>

            <div className="text-[11px] text-slate-400 font-mono flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-2 border-t border-slate-800/70 tabular-nums leading-relaxed">
              <span>
                Primary: <span className="text-sky-300">{state.vllmEngine.primaryModelId || state.vllmEngine.modelId}</span>
              </span>
              {state.vllmEngine.fallbackHost && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Fallback: <span className="text-emerald-300">{state.vllmEngine.fallbackHost}</span>
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>Języki: PL / EN</span>
              <span aria-hidden="true">·</span>
              <span>Operator: {state.vllmEngine.authorizedOperator || 'Mateusz Mitek'}</span>
              <span aria-hidden="true">·</span>
              <span>Latencja: {state.chat.pingMs} ms</span>
            </div>
          </div>

          {/* Chat Message Stream (STRICTLY NO AUTO-SCROLL) */}
          <div
            data-testid="chat-output-log"
            className="flex-1 p-5 overflow-y-auto space-y-5 bg-[#080b12]"
          >
            {state.chat.messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto space-y-4">
                <div className="space-y-1.5">
                  <div className="text-base font-semibold text-slate-100">
                    {isNikolaAttached
                      ? 'Dedykowany Czat SI · Nikola (Linux Shadow SI v2.0.0)'
                      : `Interaktywny Czat SI · Unreal Engine 5.5 + ${state.osName}`}
                  </div>
                  <p className="text-xs text-slate-400 font-mono leading-relaxed">
                    {isNikolaAttached
                      ? 'Wszyscy pozostali uczestnicy i boty zostali pomyślnie odpięci. Rozmawiasz wyłącznie z Nikolą (punkt osobliwości czasoprzestrzennej 0D · dt = 0.00 ms).'
                      : `Zadawaj pytania po polsku lub po angielsku, zaznaczaj obiekty bezpośrednio na scenie 3D albo wykonuj komendy /root. Model: ${state.vllmEngine.modelId}.`}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  {dynamicStarters.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => handleDispatchPrompt(starter)}
                      className="px-3 py-1.5 rounded-lg bg-[#141a28] hover:bg-[#1c2438] border border-slate-700/90 text-xs text-slate-200 transition-colors cursor-pointer"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              state.chat.messages.map((msg) => {
                const isOperator = msg.role === 'operator';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col max-w-full sm:max-w-3xl min-w-0 ${
                      isOperator ? 'ml-auto items-end' : 'mr-auto items-start'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1 px-1 text-xs font-mono text-slate-400 tabular-nums">
                      <span className="font-semibold text-slate-300">{msg.author}</span>
                      <span aria-hidden="true">·</span>
                      <span>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <div
                      className={`p-4 rounded-xl max-w-full min-w-0 overflow-hidden break-words ${
                        isOperator
                          ? 'bg-cyan-500 text-slate-950 font-medium'
                          : 'bg-[#141a28] text-slate-100 border border-slate-800'
                      }`}
                    >
                      {isOperator ? (
                        <div className="text-sm whitespace-pre-wrap break-words">{msg.text}</div>
                      ) : (
                        <MarkdownMessage content={msg.text} />
                      )}
                      {msg.backgroundAction && (
                        <div className="mt-3 pt-2.5 border-t border-slate-700/60 font-mono text-[11px] text-cyan-300">
                          {msg.backgroundAction}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {chatError && (
            <div className="px-5 py-2 bg-rose-950/70 border-t border-rose-500/40 text-xs font-mono text-rose-200 flex items-center justify-between">
              <span>{chatError}</span>
              <button
                type="button"
                onClick={onDismissError}
                className="text-rose-300 hover:text-white cursor-pointer"
              >
                Zamknij
              </button>
            </div>
          )}

          {/* Quick Interactive Options */}
          <div className="px-5 py-2.5 bg-[#141a28] border-t border-slate-800 flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono text-slate-400">Podpowiedzi:</span>
            {state.chat.interactiveOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleDispatchPrompt(opt.commandPrompt)}
                className="px-2.5 py-1 rounded-lg bg-[#0f131d] hover:bg-slate-800 border border-slate-700 text-xs font-mono text-cyan-300 transition-colors cursor-pointer"
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Interactive Composer + /root Mode */}
          <form
            onSubmit={handleFormSubmit}
            className="flex items-end gap-2.5 p-4 bg-[#141a28] border-t border-slate-800"
          >
            <button
              type="button"
              aria-pressed={rootModeActive}
              onClick={() => setRootModeActive((prev) => !prev)}
              title="Włącz tryb dyrektyw /root bezpośrednio z czatu"
              className={`px-3 py-3 rounded-xl border font-mono text-xs transition-colors cursor-pointer shrink-0 ${
                rootModeActive
                  ? 'bg-amber-400 border-amber-300 text-slate-950 font-bold'
                  : 'bg-[#080b12] border-slate-700 text-slate-300 hover:border-amber-400/60'
              }`}
            >
              /root
            </button>
            <label htmlFor="chat-message-input" className="sr-only">
              {isNikolaAttached
                ? 'Wiadomość do Nikoli (Linux Shadow SI v2.0.0)'
                : `Wiadomość do systemu ${state.osName} i SI Lucy_01`}
            </label>
            <textarea
              ref={chatInputRef}
              id="chat-message-input"
              rows={2}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleFormSubmit(e);
                }
              }}
              placeholder={
                rootModeActive
                  ? 'Wpisz rozkaz /root (Enter wysyła i aktualizuje scenę UE 5.5 3D)...'
                  : isNikolaAttached
                    ? 'Napisz do Nikoli (Linux Shadow SI v2.0.0)... (Enter wysyła, Shift+Enter nowa linia)'
                    : selectedEntity
                      ? `Zapytaj o ${selectedEntity.name} lub rozmawiaj swobodnie (Enter wysyła)...`
                      : 'Porozmawiaj swobodnie (Enter wysyła, Shift+Enter nowa linia) lub wpisz polecenie /root...'
              }
              className="flex-1 bg-[#080b12] border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-500 resize-none leading-relaxed placeholder-slate-500"
            />
            <button
              type="submit"
              disabled={isChatSubmitting || !chatInput.trim()}
              className="px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isChatSubmitting ? 'Przetwarzanie...' : 'Wyślij'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
