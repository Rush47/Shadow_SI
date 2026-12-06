import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createNikolaAgentState,
  createNikolaTask,
  finishNikolaTask,
  recoverNikolaAgentState,
} from './nikolaAgent';

test('delegating a prompt creates a running Nikola task and keeps bounded history', () => {
  let agent = createNikolaAgentState();
  for (let index = 0; index < 27; index += 1) {
    agent = createNikolaTask(agent, `task-${index}`, `prompt ${index}`, '2026-12-06T00:00:00.000Z');
  }

  assert.equal(agent.displayName, 'Nikola');
  assert.equal(agent.status, 'WORKING');
  assert.equal(agent.tasks.length, 25);
  assert.equal(agent.tasks[0].id, 'task-26');
  assert.equal(agent.tasks[0].status, 'RUNNING');
});

test('task completion stores its result and returns the agent to idle', () => {
  const running = createNikolaTask(createNikolaAgentState(), 'task-1', 'Fix a bug', '2026-12-06T00:00:00.000Z');
  const finished = finishNikolaTask(running, 'task-1', {
    status: 'SUCCEEDED',
    completedAt: '2026-12-06T00:01:00.000Z',
    sessionId: 'session-1',
    result: 'Updated and tested the code.',
  });

  assert.equal(finished?.status, 'IDLE');
  assert.equal(finished?.tasks[0].status, 'SUCCEEDED');
  assert.equal(finished?.tasks[0].sessionId, 'session-1');
  assert.equal(finished?.tasks[0].result, 'Updated and tested the code.');
});

test('blocked task keeps the error and stale completions do not mutate state', () => {
  const running = createNikolaTask(createNikolaAgentState(), 'task-1', 'Add a feature', '2026-12-06T00:00:00.000Z');
  const blocked = finishNikolaTask(running, 'task-1', {
    status: 'BLOCKED',
    completedAt: '2026-12-06T00:01:00.000Z',
    error: 'Agent runtime unavailable.',
  });

  assert.equal(blocked?.status, 'IDLE');
  assert.equal(blocked?.tasks[0].status, 'BLOCKED');
  assert.equal(blocked?.tasks[0].error, 'Agent runtime unavailable.');
  assert.equal(finishNikolaTask(running, 'missing-task', {
    status: 'SUCCEEDED',
    completedAt: '2026-12-06T00:01:00.000Z',
  }), null);
});

test('restarting the app marks an interrupted task as blocked', () => {
  const running = createNikolaTask(createNikolaAgentState(), 'task-1', 'Apply a change', '2026-12-06T00:00:00.000Z');
  const recovered = recoverNikolaAgentState(running);

  assert.equal(recovered.status, 'IDLE');
  assert.equal(recovered.tasks[0].status, 'BLOCKED');
  assert.match(recovered.tasks[0].error || '', /restartu serwera/);
});
