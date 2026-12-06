import type { NikolaAgentState, NikolaAgentTask } from '../types/systemState';

export function createNikolaAgentState(): NikolaAgentState {
  return { displayName: 'Nikola', status: 'IDLE', tasks: [] };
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
  return { displayName: 'Nikola', status: 'IDLE', tasks };
}

export function createNikolaTask(
  current: NikolaAgentState | undefined,
  id: string,
  prompt: string,
  createdAt: string
): NikolaAgentState {
  const task: NikolaAgentTask = {
    id,
    prompt,
    status: 'RUNNING',
    createdAt,
  };
  return {
    displayName: 'Nikola',
    status: 'WORKING',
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
  return {
    displayName: 'Nikola',
    status: tasks.some((task) => task.status === 'RUNNING') ? 'WORKING' : 'IDLE',
    tasks,
  };
}
