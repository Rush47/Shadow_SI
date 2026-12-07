import type { NikolaAgentState, NikolaAgentTask } from '../types/systemState';

export const NIKOLA_AI_STUDIO_CAPABILITIES = [
  'Wprowadzanie zmian w projekcie w AI Studio',
  'Dwukierunkowy most subagenta Nikola (Linux Shadow SI v3.0.0)',
  'Autonomiczna analiza struktury i kodu w /app/applet',
  'Wykonywanie zadań i modyfikacji plików projektu',
  'Weryfikacja testów jednostkowych i walidacja kompilacji TypeScript',
  'Automatyczna synchronizacja ze stanem Shadow SI',
];

export function createNikolaAgentState(): NikolaAgentState {
  return {
    displayName: 'Nikola',
    status: 'IDLE',
    bridgeStatus: 'CONNECTED_AI_STUDIO',
    bridgeMode: 'AI_STUDIO_PROJECT_SUBAGENT',
    bridgeLatencyMs: 0.1,
    capabilities: NIKOLA_AI_STUDIO_CAPABILITIES,
    totalChangesApplied: 0,
    tasks: [],
  };
}

export function recoverNikolaAgentState(current: NikolaAgentState | undefined): NikolaAgentState {
  const tasks = (current?.tasks ?? []).map((task) =>
    task.status === 'RUNNING'
      ? {
          ...task,
          status: 'BLOCKED' as const,
          completedAt: new Date().toISOString(),
          error: 'Sesja została przerwana podczas restartu serwera.',
        }
      : task
  );
  return {
    displayName: 'Nikola',
    status: 'IDLE',
    bridgeStatus: current?.bridgeStatus || 'CONNECTED_AI_STUDIO',
    bridgeMode: current?.bridgeMode || 'AI_STUDIO_PROJECT_SUBAGENT',
    bridgeLatencyMs: current?.bridgeLatencyMs ?? 0.1,
    capabilities: current?.capabilities || NIKOLA_AI_STUDIO_CAPABILITIES,
    lastProjectActionAt: current?.lastProjectActionAt,
    totalChangesApplied: current?.totalChangesApplied ?? 0,
    tasks,
  };
}

export function connectNikolaSubagentToAiStudio(
  current: NikolaAgentState | undefined,
  nowIso: string
): NikolaAgentState {
  return {
    displayName: 'Nikola',
    status: current?.status === 'WORKING' ? 'WORKING' : 'IDLE',
    bridgeStatus: 'CONNECTED_AI_STUDIO',
    bridgeMode: 'AI_STUDIO_PROJECT_SUBAGENT',
    bridgeLatencyMs: 0.1,
    capabilities: NIKOLA_AI_STUDIO_CAPABILITIES,
    lastProjectActionAt: nowIso,
    totalChangesApplied: current?.totalChangesApplied ?? 0,
    tasks: current?.tasks ?? [],
  };
}

export function createNikolaTask(
  current: NikolaAgentState | undefined,
  id: string,
  prompt: string,
  createdAt: string,
  executionMode: 'AI_STUDIO_PROJECT_BRIDGE' | 'EXTERNAL_RUNNER' = 'AI_STUDIO_PROJECT_BRIDGE'
): NikolaAgentState {
  const task: NikolaAgentTask = {
    id,
    prompt,
    status: 'RUNNING',
    createdAt,
    executionMode,
  };
  return {
    displayName: 'Nikola',
    status: 'WORKING',
    bridgeStatus: current?.bridgeStatus || 'CONNECTED_AI_STUDIO',
    bridgeMode: current?.bridgeMode || 'AI_STUDIO_PROJECT_SUBAGENT',
    bridgeLatencyMs: current?.bridgeLatencyMs ?? 0.1,
    capabilities: current?.capabilities || NIKOLA_AI_STUDIO_CAPABILITIES,
    lastProjectActionAt: current?.lastProjectActionAt,
    totalChangesApplied: current?.totalChangesApplied ?? 0,
    tasks: [task, ...(current?.tasks ?? [])].slice(0, 25),
  };
}

export function finishNikolaTask(
  current: NikolaAgentState | undefined,
  taskId: string,
  outcome: {
    status: 'SUCCEEDED' | 'BLOCKED';
    completedAt: string;
    sessionId?: string;
    result?: string;
    error?: string;
    executionMode?: 'AI_STUDIO_PROJECT_BRIDGE' | 'EXTERNAL_RUNNER';
    filesInspected?: string[];
    filesModified?: string[];
  }
): NikolaAgentState | null {
  if (!current?.tasks.some((task) => task.id === taskId && task.status === 'RUNNING')) {
    return null;
  }
  const tasks = current.tasks.map((task) =>
    task.id === taskId && task.status === 'RUNNING'
      ? { ...task, ...outcome }
      : task
  );
  const isSuccess = outcome.status === 'SUCCEEDED';
  const modifiedDelta = isSuccess
    ? Array.isArray(outcome.filesModified)
      ? outcome.filesModified.length
      : outcome.executionMode === 'EXTERNAL_RUNNER'
        ? 1
        : 0
    : 0;
  return {
    displayName: 'Nikola',
    status: tasks.some((task) => task.status === 'RUNNING') ? 'WORKING' : 'IDLE',
    bridgeStatus: current.bridgeStatus || 'CONNECTED_AI_STUDIO',
    bridgeMode: current.bridgeMode || 'AI_STUDIO_PROJECT_SUBAGENT',
    bridgeLatencyMs: current.bridgeLatencyMs ?? 0.1,
    capabilities: current.capabilities || NIKOLA_AI_STUDIO_CAPABILITIES,
    lastProjectActionAt: outcome.completedAt,
    totalChangesApplied: (current.totalChangesApplied ?? 0) + modifiedDelta,
    tasks,
  };
}

export function normalizeSubagentText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ą/g, 'a')
    .replace(/ć/g, 'c')
    .replace(/ę/g, 'e')
    .replace(/ł/g, 'l')
    .replace(/ń/g, 'n')
    .replace(/ó/g, 'o')
    .replace(/ś/g, 's')
    .replace(/[źż]/g, 'z')
    .trim();
}

export function isConnectNikolaSubagentDirective(rawCommand: string): boolean {
  const norm = normalizeSubagentText(rawCommand);
  if (!norm) return false;
  if (norm.includes('?') || /^(?:czy|kto|jaki|jakie|gdzie|dlaczego|czemu|ile)\b/.test(norm)) {
    return false;
  }

  const mentionsNikola = /\bnikol[aeyęi]?\b/.test(norm);
  const mentionsSubagent = /\b(subagent\w*|sub-agent\w*|agent\w*)\b/.test(norm);
  const mentionsProjectChanges =
    /(wprowadzani\w*\s+zmian|zmian\w*\s+w\s+(?:tym\s+)?projekcie|edycj\w*\s+projektu|zmiany\s+kodu|zmian\w*\s+kodu|do\s+zmian)/.test(
      norm
    );
  const mentionsConnectVerb =
    /(podlacz|podepnij|dolacz|aktywuj|wlacz|uruchom|skonfiguruj|zintegruj|connect|attach|enable)/.test(
      norm
    );
  const mentionsAiStudio = /\b(ai\s*studio|studio)\b/.test(norm);

  // Exact combinations
  if (mentionsNikola && mentionsSubagent && (mentionsProjectChanges || mentionsConnectVerb || mentionsAiStudio)) {
    return true;
  }

  if (mentionsNikola && mentionsConnectVerb && (mentionsProjectChanges || mentionsAiStudio)) {
    return true;
  }

  if (mentionsSubagent && mentionsProjectChanges && (mentionsConnectVerb || mentionsAiStudio)) {
    return true;
  }

  return false;
}
