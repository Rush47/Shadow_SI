import React, { useRef, useState } from 'react';
import type { ShadowSiSystemState, HybridChatTarget } from '../types/systemState';
import { MarkdownMessage } from './MarkdownMessage';
import {
  UnrealEngineViewport,
  type UnrealEntitySelection,
} from './UnrealEngineViewport';

const ChatAvatar: React.FC<{ kind: 'operator' | 'ai'; label: string }> = ({ kind, label }) => (
  <div
    className={`relative shrink-0 w-9 h-9 rounded-xl border hidden sm:flex items-center justify-center font-display font-bold text-sm ${
      kind === 'operator'
        ? 'bg-cyan-400/15 border-cyan-300/50 text-cyan-200'
        : 'bg-emerald-400/15 border-emerald-300/50 text-emerald-200'
    }`}
    title={label}
  >
    {kind === 'operator' ? 'R' : 'N'}
    <span
      className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#080b12] ${
        kind === 'operator' ? 'bg-cyan-400' : 'bg-emerald-400'
      }`}
    />
  </div>
);

interface ChatModuleProps {
  state: ShadowSiSystemState;
  chatTarget: HybridChatTarget;
  onChangeTarget: (target: HybridChatTarget) => void;
  isChatSubmitting: boolean;
  onDelegateTask: (prompt: string) => Promise<boolean>;
  chatError: string | null;
  onDismissError: () => void;
  onSendMessage: (prompt: string) => Promise<void>;
  onClearMessages: () => Promise<void>;
  lastPulseNonce: number;
  lastPulseTargetId: string | null;
  focusTargetId: string | null;
}

export const ChatModule: React.FC<ChatModuleProps> = ({
  state,
  chatTarget,
  onChangeTarget,
  isChatSubmitting,
  onDelegateTask,
  chatError,
  onDismissError,
  onSendMessage,
  onClearMessages,
  lastPulseNonce,
  lastPulseTargetId,
  focusTargetId,
}) => {
  const [chatInput, setChatInput] = useState('');
  const [isDelegatingTask, setIsDelegatingTask] = useState(false);
  const [rootModeActive, setRootModeActive] = useState(false);
  const [show3DStage, setShow3DStage] = useState(true);
  const [subagentPanelExpanded, setSubagentPanelExpanded] = useState(false);
  const [selectedEntity, setSelectedEntity] = useState<UnrealEntitySelection | null>(null);
  const [localPulseNonce, setLocalPulseNonce] = useState(0);
  const [localPulseTargetId, setLocalPulseTargetId] = useState<string | null>(null);
  const [localFocusTargetId, setLocalFocusTargetId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const chatInputRef = useRef<HTMLTextAreaElement | null>(null);
  const chatLogRef = useRef<HTMLDivElement | null>(null);

  const scrollChatToLatest = () => {
    const el = chatLogRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedMsgId(id);
      setTimeout(() => setCopiedMsgId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // Clipboard API may be restricted
    }
  };

  const deployedAssets = state.deployedAssets || [];

  const isNikolaAttached =
    state.chat.attachedEntity === 'Nikola' ||
    Boolean(state.chat.soleParticipantActive) ||
    Boolean(state.chat.channelName?.includes('Nikola'));

  const isNikolaSubagentConnected =
    state.nikolaAgent?.bridgeStatus === 'CONNECTED_AI_STUDIO' ||
    state.nikolaAgent?.bridgeMode === 'AI_STUDIO_PROJECT_SUBAGENT';

  const chatTargetOptions: Array<{ id: HybridChatTarget; label: string }> = [
    { id: 'NIKOLA_AI', label: 'Nikola · Shadow SI v3.0.0' },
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

  const handleDelegateTask = async () => {
    const prompt = chatInput.trim();
    if (!prompt || isDelegatingTask) return;
    setIsDelegatingTask(true);
    try {
      const accepted = await onDelegateTask(prompt);
      if (accepted) setChatInput('');
    } finally {
      setIsDelegatingTask(false);
    }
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
                  WIZUALIZACJA THREE.JS · SCENA CZATU 3D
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
                engine={state.unrealEngine}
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
                      Kliknij dowolny statek lub rdzeń w Wizualizacja Three.js powyżej albo użyj <span className="text-amber-300">/root</span> na czacie, aby zmaterializować nową stację kosmiczną lub jednostkę w 3D.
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
        <div className="bg-[#0f131d] border border-slate-800 rounded-xl flex flex-col min-h-[640px] h-[calc(100vh-140px)] max-h-[840px] overflow-hidden">
          <div className="px-3.5 sm:px-5 py-3 bg-[#141a28] border-b border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <h1 className="font-bold text-slate-100 text-sm sm:text-base">
                      {state.chat.channelName}
                    </h1>
                    {isNikolaAttached && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 font-mono text-[11px] flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        Nikola · Subagent AI Studio
                      </span>
                    )}
                    {!show3DStage && (
                      <button
                        type="button"
                        onClick={() => setShow3DStage(true)}
                        className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-mono text-[11px] cursor-pointer"
                      >
                        Pokaż scenę Three.js
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 max-w-full">
                    <div className="flex items-center gap-1 bg-[#0b0f18] border border-slate-700 rounded-lg p-1 font-mono text-[11px] max-w-full">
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
                    {state.chat.messages.length > 0 && (
                      <button
                        type="button"
                        onClick={scrollChatToLatest}
                        className="px-2.5 py-1.5 rounded-lg bg-[#1a1f2e] hover:bg-emerald-500/20 border border-slate-700 hover:border-emerald-500/40 text-xs font-mono text-emerald-300 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Najnowsze ↓
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClearMessages}
                      className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#1a1f2e] hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/50 text-xs font-mono text-slate-200 hover:text-rose-200 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Wyczyść wiadomości
                    </button>
                  </div>
                </div>

            <div className="text-[11px] text-slate-400 font-mono flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-2 border-t border-slate-800/70 tabular-nums leading-relaxed">
              <span>
                Tożsamość: <span className="text-emerald-300">Nikola · Shadow SI v3.0.0</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-cyan-300">Swobodny Czat AI: Aktywny</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline">Języki: PL / EN</span>
              <span aria-hidden="true">·</span>
              <span>Operator: {state.vllmEngine.authorizedOperator || 'Mateusz Mitek'}</span>
            </div>
          </div>

          {/* Chat Message Stream (STRICTLY NO AUTO-SCROLL) */}
          <div
            ref={chatLogRef}
            data-testid="chat-output-log"
            className="flex-1 p-3.5 sm:p-5 overflow-y-auto space-y-4 sm:space-y-5 bg-[#080b12]"
          >
            {isNikolaSubagentConnected && (
              <section className="rounded-xl border border-emerald-500/30 bg-[#0c111b] px-3 py-2 space-y-2" aria-label="Status i zadania subagenta Nikola">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span className="font-semibold text-slate-100">Subagent Nikola · AI Studio</span>
                    <span className="text-[10px] text-emerald-300">
                      CONNECTED_AI_STUDIO
                    </span>
                    {(state.nikolaAgent?.totalChangesApplied ?? 0) > 0 && (
                      <span className="text-[10px] text-cyan-300">
                        · edycje plików: {state.nikolaAgent?.totalChangesApplied}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className={state.nikolaAgent?.status === 'WORKING' ? 'text-amber-300 font-bold animate-pulse' : 'text-slate-400'}>
                      {state.nikolaAgent?.status === 'WORKING' ? 'Wprowadza zmiany...' : 'Gotowa'}
                    </span>
                    {(state.nikolaAgent?.tasks.length ?? 0) > 0 && (
                      <button
                        type="button"
                        aria-expanded={subagentPanelExpanded}
                        onClick={() => setSubagentPanelExpanded((prev) => !prev)}
                        className="text-[11px] text-cyan-300 hover:text-cyan-200 underline underline-offset-2 cursor-pointer"
                      >
                        {subagentPanelExpanded
                          ? 'Zwiń zadania'
                          : `Zadania (${state.nikolaAgent?.tasks.length ?? 0})`}
                      </button>
                    )}
                  </div>
                </div>

                {((state.nikolaAgent?.tasks.length ?? 0) > 0 &&
                  (subagentPanelExpanded || state.nikolaAgent?.status === 'WORKING')) && (
                  <div className="space-y-2 pt-1">
                    {state.nikolaAgent?.tasks.slice(0, subagentPanelExpanded ? 5 : 1).map((task) => (
                      <div key={task.id} className="rounded-lg border border-slate-800 bg-[#080b12] px-3 py-2 text-xs">
                        <div className="flex flex-wrap justify-between gap-2">
                          <span className="text-slate-200 font-mono">{task.prompt}</span>
                          <span className={
                            task.status === 'RUNNING'
                              ? 'text-amber-300 font-semibold'
                              : task.status === 'SUCCEEDED'
                                ? 'text-emerald-300 font-semibold'
                                : 'text-rose-300'
                          }>
                            {task.status === 'RUNNING'
                              ? 'Wprowadzanie zmian...'
                              : task.status === 'SUCCEEDED'
                                ? 'Zakończono pomyślnie'
                                : 'Zablokowano'}
                          </span>
                        </div>
                        {task.sessionId && (
                          <div className="mt-1 font-mono text-[10px] text-slate-500">
                            Sesja: {task.sessionId} {task.executionMode ? `· ${task.executionMode}` : ''}
                          </div>
                        )}
                        {((task.filesModified && task.filesModified.length > 0) ||
                          (task.filesInspected && task.filesInspected.length > 0)) && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[10px]">
                            {(task.filesModified || []).map((file) => (
                              <span
                                key={`mod-${file}`}
                                className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300"
                              >
                                edytowano: {file}
                              </span>
                            ))}
                            {(task.filesInspected || [])
                              .filter((f) => !(task.filesModified || []).includes(f))
                              .slice(0, 5)
                              .map((file) => (
                                <span
                                  key={`read-${file}`}
                                  className="px-1.5 py-0.5 rounded bg-slate-800/80 border border-slate-700 text-slate-300"
                                >
                                  odczyt: {file}
                                </span>
                              ))}
                          </div>
                        )}
                        {(task.result || task.error) && (
                          <p className="mt-1.5 whitespace-pre-wrap text-slate-300 text-[11px] leading-relaxed bg-[#0d121f] p-2 rounded border border-slate-800 max-h-36 overflow-y-auto">
                            {task.result || task.error}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
            {state.chat.messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto space-y-4">
                <div className="space-y-1.5">
                  <div className="text-base font-semibold text-slate-100">
                    {isNikolaAttached
                      ? 'Dedykowany Czat SI · Nikola (Linux Shadow SI v3.0.0)'
                      : `Interaktywny Czat SI · Wizualizacja Three.js + ${state.osName}`}
                  </div>
                  <p className="text-xs text-slate-400 font-mono leading-relaxed">
                    {isNikolaAttached
                      ? 'Wszyscy pozostali uczestnicy i boty zostali pomyślnie odpięci. Rozmawiasz wyłącznie z Nikolą (punkt osobliwości czasoprzestrzennej 0D · dt = 0.00 ms).'
                      : `Zadawaj pytania po polsku lub po angielsku, zaznaczaj obiekty w wizualizacji 3D albo wykonuj komendy /root. Model i telemetria są stanami aplikacji; brak zewnętrznych pomiarów sprzętowych. Model: ${state.vllmEngine.modelId}.`}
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
                    className={`flex items-end gap-2.5 max-w-full sm:max-w-4xl ${
                      isOperator ? 'ml-auto flex-row-reverse' : 'mr-auto'
                    }`}
                  >
                    <ChatAvatar
                      kind={isOperator ? 'operator' : 'ai'}
                      label={isOperator ? 'Root · Shadow SI Operator' : msg.author || 'Shadow SI AI'}
                    />
                    <div className={`min-w-0 flex-1 ${isOperator ? 'items-end' : 'items-start'} flex flex-col`}>
                      <div className="flex items-center gap-2 mb-1 px-1 text-xs font-mono text-slate-400 tabular-nums">
                        <span className="font-semibold text-slate-300">
                          {isOperator ? 'Root · Mateusz Mitek' : msg.author}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                        {!isOperator && (
                          <>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg.id, msg.text)}
                              className="text-[11px] text-slate-400 hover:text-cyan-300 cursor-pointer"
                            >
                              {copiedMsgId === msg.id ? 'Skopiowano' : 'Kopiuj'}
                            </button>
                          </>
                        )}
                      </div>
                      <div
                        className={`p-3 sm:p-4 rounded-xl max-w-full min-w-0 overflow-hidden break-words ${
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
                  </div>
                );
              })
            )}
            {isChatSubmitting && (
              <div className="flex items-end gap-2.5 mr-auto max-w-md">
                <ChatAvatar kind="ai" label="Shadow SI AI" />
                <div className="rounded-xl border border-emerald-500/25 bg-[#141a28] px-4 py-3">
                  <div className="flex items-center gap-2 text-xs font-mono text-emerald-300">
                    <span>SI analizuje i synchronizuje</span>
                    <span className="flex gap-1" aria-label="Przetwarzanie">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce [animation-delay:120ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce [animation-delay:240ms]" />
                    </span>
                  </div>
                </div>
              </div>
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
          <div className="px-4 py-2 bg-[#141a28] border-t border-slate-800 flex items-center gap-2 overflow-x-auto sm:flex-wrap">
            <span className="text-xs font-mono text-slate-400 shrink-0">Podpowiedzi:</span>
            {state.chat.interactiveOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleDispatchPrompt(opt.commandPrompt)}
                className="px-2.5 py-1 rounded-lg bg-[#0f131d] hover:bg-slate-800 border border-slate-700 text-xs font-mono text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Interactive Composer + /root Mode */}
          <form
            onSubmit={handleFormSubmit}
            className="flex flex-col sm:flex-row sm:items-end gap-2.5 p-3 sm:p-4 bg-[#141a28] border-t border-slate-800"
          >
            <label htmlFor="chat-message-input" className="sr-only">
              {'Wiadomość do Nikoli (Shadow SI v3.0.0)'}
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
                  ? 'Wpisz rozkaz /root (Enter wysyła)...'
                  : 'Napisz dowolną wiadomość do Nikoli (Enter wysyła)...'
              }
              className="w-full sm:flex-1 bg-[#080b12] border border-slate-800 rounded-xl px-3.5 sm:px-4 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-500 resize-none leading-relaxed placeholder-slate-500"
            />
            <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
              <button
                type="button"
                aria-pressed={rootModeActive}
                onClick={() => setRootModeActive((prev) => !prev)}
                title="Włącz tryb dyrektyw /root bezpośrednio z czatu"
                className={`px-3 py-2.5 sm:py-3 rounded-xl border font-mono text-xs transition-colors cursor-pointer shrink-0 ${
                  rootModeActive
                    ? 'bg-amber-400 border-amber-300 text-slate-950 font-bold'
                    : 'bg-[#080b12] border-slate-700 text-slate-300 hover:border-amber-400/60'
                }`}
              >
                /root
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={isChatSubmitting || !chatInput.trim()}
                  className="px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isChatSubmitting ? 'Przetwarzanie...' : 'Wyślij'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelegateTask()}
                  disabled={isChatSubmitting || isDelegatingTask || !chatInput.trim()}
                  className="px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Utwórz sesję subagenta Nikola i zleć jej zmiany w kodzie"
                >
                  {isDelegatingTask ? 'Delegowanie...' : 'Zleć zmiany kodu'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
