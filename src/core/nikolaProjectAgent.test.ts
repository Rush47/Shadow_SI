import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  listProjectFilesTool,
  readProjectFileTool,
  replaceInProjectFileTool,
  resolveSafeProjectPath,
  runNikolaProjectSubagent,
  searchProjectCodeTool,
  writeProjectFileTool,
  type NikolaProjectToolContext,
} from './nikolaProjectAgent';

function createTempWorkspace(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nikola-subagent-test-'));
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src', 'hello.ts'), 'export const greeting = "Hello World";\n', 'utf-8');
  fs.writeFileSync(path.join(dir, '.env'), 'SECRET_KEY=top-secret\n', 'utf-8');
  fs.writeFileSync(path.join(dir, 'data', 'shadow-si-state.json'), '{}', 'utf-8');
  return dir;
}

test('resolveSafeProjectPath blocks traversal, .env, data/, and disallowed write extensions', () => {
  const root = createTempWorkspace();
  try {
    assert.equal(resolveSafeProjectPath(root, '../etc/passwd').ok, false);
    assert.equal(resolveSafeProjectPath(root, '.env').ok, false);
    assert.equal(resolveSafeProjectPath(root, '.env.local').ok, false);
    assert.equal(resolveSafeProjectPath(root, 'data/shadow-si-state.json').ok, false);
    assert.equal(resolveSafeProjectPath(root, 'node_modules/pkg/index.js').ok, false);
    assert.equal(resolveSafeProjectPath(root, 'src/script.sh', { forWrite: true }).ok, false);

    const okRead = resolveSafeProjectPath(root, 'src/hello.ts');
    assert.equal(okRead.ok, true);
    const okWrite = resolveSafeProjectPath(root, 'src/hello.ts', { forWrite: true });
    assert.equal(okWrite.ok, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('workspace tools list, read, search, replace, write, and reject forbidden backdoor patterns', () => {
  const root = createTempWorkspace();
  try {
    const ctx: NikolaProjectToolContext = {
      workspaceRoot: root,
      filesInspected: new Set(),
      filesModified: new Set(),
    };

    const listed = listProjectFilesTool(ctx, '.');
    assert.equal(listed.ok, true);
    assert.deepEqual(listed.files, ['src/hello.ts']);

    const searched = searchProjectCodeTool(ctx, 'Hello World');
    assert.equal(searched.ok, true);
    assert.equal(searched.matches?.length, 1);
    assert.equal(searched.matches?.[0].file, 'src/hello.ts');

    const read = readProjectFileTool(ctx, 'src/hello.ts');
    assert.equal(read.ok, true);
    assert.match(read.content || '', /1: export const greeting = "Hello World";/);

    const blockedBackdoor = replaceInProjectFileTool(
      ctx,
      'src/hello.ts',
      '"Hello World"',
      'eval("1+1")'
    );
    assert.equal(blockedBackdoor.ok, false);
    assert.match(blockedBackdoor.error || '', /bezpieczeństwa/i);

    const replaced = replaceInProjectFileTool(
      ctx,
      'src/hello.ts',
      '"Hello World"',
      '"Witaj Nikola"'
    );
    assert.equal(replaced.ok, true);
    assert.equal(fs.readFileSync(path.join(root, 'src', 'hello.ts'), 'utf-8'), 'export const greeting = "Witaj Nikola";\n');

    const written = writeProjectFileTool(ctx, 'docs/NOTE.md', '# Notatka Nikoli\n');
    assert.equal(written.ok, true);
    assert.equal(fs.readFileSync(path.join(root, 'docs', 'NOTE.md'), 'utf-8'), '# Notatka Nikoli\n');
    assert.deepEqual(Array.from(ctx.filesModified).sort(), ['docs/NOTE.md', 'src/hello.ts']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('runNikolaProjectSubagent executes real file edit via tool calling and reports modified files', async () => {
  const root = createTempWorkspace();
  try {
    let callNum = 0;
    const mockAi = {
      models: {
        generateContent: async () => {
          callNum += 1;
          if (callNum === 1) {
            return {
              candidates: [
                {
                  content: {
                    role: 'model',
                    parts: [
                      {
                        functionCall: {
                          id: 'fc-1',
                          name: 'read_project_file',
                          args: { filePath: 'src/hello.ts' },
                        },
                      },
                    ],
                  },
                },
              ],
              functionCalls: [
                {
                  id: 'fc-1',
                  name: 'read_project_file',
                  args: { filePath: 'src/hello.ts' },
                },
              ],
            };
          }
          if (callNum === 2) {
            return {
              candidates: [
                {
                  content: {
                    role: 'model',
                    parts: [
                      {
                        functionCall: {
                          id: 'fc-2',
                          name: 'replace_in_project_file',
                          args: {
                            filePath: 'src/hello.ts',
                            targetText: 'Hello World',
                            replacementText: 'Shadow SI v3.0.0',
                          },
                        },
                      },
                    ],
                  },
                },
              ],
              functionCalls: [
                {
                  id: 'fc-2',
                  name: 'replace_in_project_file',
                  args: {
                    filePath: 'src/hello.ts',
                    targetText: 'Hello World',
                    replacementText: 'Shadow SI v3.0.0',
                  },
                },
              ],
            };
          }
          return {
            text: 'Zaktualizowano powitanie w pliku src/hello.ts na Shadow SI v3.0.0.',
            functionCalls: undefined,
          };
        },
      },
    } as unknown as Parameters<typeof runNikolaProjectSubagent>[0]['aiClient'];

    const outcome = await runNikolaProjectSubagent({
      workspaceRoot: root,
      prompt: 'Zmień powitanie w src/hello.ts na Shadow SI v3.0.0',
      operatorName: 'Mateusz Mitek',
      aiClient: mockAi,
      modelCandidates: ['gemini-4-hydrogen'],
    });

    assert.equal(outcome.status, 'SUCCEEDED');
    assert.equal(outcome.toolCallsCount, 2);
    assert.deepEqual(outcome.filesInspected, ['src/hello.ts']);
    assert.deepEqual(outcome.filesModified, ['src/hello.ts']);
    assert.match(outcome.result || '', /src\/hello\.ts/);
    assert.equal(
      fs.readFileSync(path.join(root, 'src', 'hello.ts'), 'utf-8'),
      'export const greeting = "Shadow SI v3.0.0";\n'
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('runNikolaProjectSubagent falls back on 429 quota error and honestly reports BLOCKED if all models fail', async () => {
  const root = createTempWorkspace();
  try {
    const triedModels: string[] = [];
    const fallbackAi = {
      models: {
        generateContent: async (req: { model: string }) => {
          triedModels.push(req.model);
          if (req.model === 'gemini-4-hydrogen') {
            throw new Error('429 RESOURCE_EXHAUSTED quota exceeded');
          }
          return { text: 'Sprawdzono projekt za pomocą modelu zapasowego.' };
        },
      },
    } as unknown as Parameters<typeof runNikolaProjectSubagent>[0]['aiClient'];

    const okRes = await runNikolaProjectSubagent({
      workspaceRoot: root,
      prompt: 'Sprawdź projekt',
      operatorName: 'Mateusz Mitek',
      aiClient: fallbackAi,
      modelCandidates: ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
    });
    assert.equal(okRes.status, 'SUCCEEDED');
    assert.equal(okRes.modelUsed, 'gemini-3.1-flash-lite');
    assert.deepEqual(triedModels, ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);

    const exhaustedAi = {
      models: {
        generateContent: async () => {
          throw new Error('429 RESOURCE_EXHAUSTED quota exceeded');
        },
      },
    } as unknown as Parameters<typeof runNikolaProjectSubagent>[0]['aiClient'];

    const blockedRes = await runNikolaProjectSubagent({
      workspaceRoot: root,
      prompt: 'Sprawdź projekt',
      operatorName: 'Mateusz Mitek',
      aiClient: exhaustedAi,
      modelCandidates: ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
    });
    assert.equal(blockedRes.status, 'BLOCKED');
    assert.match(blockedRes.error || '', /429 RESOURCE_EXHAUSTED|Settings > Secrets/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
