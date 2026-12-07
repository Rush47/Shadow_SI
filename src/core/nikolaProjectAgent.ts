import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type, type Content, type FunctionDeclaration } from '@google/genai';
import { isPathConfinedToBase, scanSourceTextForBackdoors } from './securityAudit';

const IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.playwright-cli',
  '.aistudio',
  'data',
  '.vscode',
]);

const ALLOWED_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.css',
  '.html',
  '.json',
  '.md',
  '.txt',
]);

const BLOCKED_FILENAMES = new Set([
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  'package-lock.json',
]);

const MAX_FILE_SIZE_BYTES = 256 * 1024;
const MAX_LIST_RESULTS = 150;
const MAX_SEARCH_MATCHES = 60;

export interface NikolaProjectToolContext {
  workspaceRoot: string;
  filesInspected: Set<string>;
  filesModified: Set<string>;
}

export interface NikolaProjectSubagentInput {
  workspaceRoot: string;
  prompt: string;
  operatorName: string;
  apiKey?: string;
  modelCandidates?: string[];
  maxSteps?: number;
  aiClient?: Pick<GoogleGenAI, 'models'>;
}

export interface NikolaProjectSubagentOutcome {
  status: 'SUCCEEDED' | 'BLOCKED';
  sessionId: string;
  result?: string;
  error?: string;
  modelUsed?: string;
  filesInspected: string[];
  filesModified: string[];
  toolCallsCount: number;
}

export function resolveSafeProjectPath(
  workspaceRoot: string,
  relPathInput: string,
  options: { allowDirectory?: boolean; forWrite?: boolean } = {}
): { ok: true; absPath: string; relPath: string } | { ok: false; error: string } {
  if (typeof relPathInput !== 'string') {
    return { ok: false, error: 'Ścieżka musi być tekstem.' };
  }
  const cleaned = relPathInput.replace(/\0/g, '').trim().replace(/^\/+/, '');
  if (!cleaned && !options.allowDirectory) {
    return { ok: false, error: 'Ścieżka pliku nie może być pusta.' };
  }
  const resolvedRoot = path.resolve(workspaceRoot);
  const absPath = path.resolve(resolvedRoot, cleaned || '.');

  if (!isPathConfinedToBase(resolvedRoot, absPath)) {
    return { ok: false, error: 'Odmowa dostępu: ścieżka wykracza poza katalog roboczy projektu.' };
  }

  const relPath = path.relative(resolvedRoot, absPath).replace(/\\/g, '/');
  const segments = relPath ? relPath.split('/') : [];

  for (const segment of segments) {
    if (IGNORED_DIRS.has(segment)) {
      return { ok: false, error: `Odmowa dostępu do zastrzeżonego katalogu: ${segment}` };
    }
    if (segment.startsWith('.env') || BLOCKED_FILENAMES.has(segment)) {
      return { ok: false, error: `Odmowa dostępu do pliku chronionego: ${segment}` };
    }
  }

  if (options.forWrite) {
    if (!relPath) {
      return { ok: false, error: 'Nie można zapisać katalogu głównego jako pliku.' };
    }
    const ext = path.extname(absPath).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return {
        ok: false,
        error: `Niedozwolone rozszerzenie pliku do zapisu (${ext || 'brak'}). Dozwolone: ${Array.from(ALLOWED_EXTENSIONS).join(', ')}.`,
      };
    }
  }

  return { ok: true, absPath, relPath: relPath || '.' };
}

export function listProjectFilesTool(
  ctx: NikolaProjectToolContext,
  directoryInput = '.'
): { ok: boolean; files?: string[]; truncated?: boolean; error?: string } {
  const resolved = resolveSafeProjectPath(ctx.workspaceRoot, directoryInput, { allowDirectory: true });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!fs.existsSync(resolved.absPath)) {
    return { ok: false, error: `Katalog nie istnieje: ${directoryInput}` };
  }
  const stat = fs.statSync(resolved.absPath);
  if (!stat.isDirectory()) {
    return { ok: false, error: `Ścieżka nie jest katalogiem: ${directoryInput}` };
  }

  const results: string[] = [];
  let truncated = false;

  const walk = (dirAbs: string) => {
    if (results.length >= MAX_LIST_RESULTS) {
      truncated = true;
      return;
    }
    const entries = fs.readdirSync(dirAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (results.length >= MAX_LIST_RESULTS) {
        truncated = true;
        return;
      }
      if (IGNORED_DIRS.has(entry.name) || entry.name.startsWith('.env') || BLOCKED_FILENAMES.has(entry.name)) {
        continue;
      }
      const childAbs = path.join(dirAbs, entry.name);
      if (entry.isDirectory()) {
        walk(childAbs);
      } else if (entry.isFile()) {
        const rel = path.relative(path.resolve(ctx.workspaceRoot), childAbs).replace(/\\/g, '/');
        results.push(rel);
      }
    }
  };

  walk(resolved.absPath);
  return { ok: true, files: results, truncated };
}

export function readProjectFileTool(
  ctx: NikolaProjectToolContext,
  filePath: string,
  startLine?: number,
  endLine?: number
): { ok: boolean; filePath?: string; totalLines?: number; content?: string; error?: string } {
  const resolved = resolveSafeProjectPath(ctx.workspaceRoot, filePath);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!fs.existsSync(resolved.absPath)) {
    return { ok: false, error: `Plik nie istnieje: ${filePath}` };
  }
  const stat = fs.statSync(resolved.absPath);
  if (!stat.isFile()) {
    return { ok: false, error: `Ścieżka nie jest plikiem: ${filePath}` };
  }
  if (stat.size > MAX_FILE_SIZE_BYTES) {
    return { ok: false, error: `Plik przekracza limit 256 KB: ${filePath}` };
  }

  const raw = fs.readFileSync(resolved.absPath, 'utf-8');
  const lines = raw.split('\n');
  const start = Math.max(1, typeof startLine === 'number' && Number.isFinite(startLine) ? Math.floor(startLine) : 1);
  const maxSpanEnd = Math.min(lines.length, start + 299);
  const end =
    typeof endLine === 'number' && Number.isFinite(endLine)
      ? Math.min(lines.length, Math.max(start, Math.floor(endLine)), start + 399)
      : maxSpanEnd;

  const numbered = lines
    .slice(start - 1, end)
    .map((line, idx) => `${start + idx}: ${line}`)
    .join('\n');

  ctx.filesInspected.add(resolved.relPath);
  return {
    ok: true,
    filePath: resolved.relPath,
    totalLines: lines.length,
    content: numbered,
  };
}

export function searchProjectCodeTool(
  ctx: NikolaProjectToolContext,
  query: string,
  directoryInput = '.'
): { ok: boolean; matches?: Array<{ file: string; line: number; preview: string }>; error?: string } {
  const needle = typeof query === 'string' ? query.trim() : '';
  if (!needle) return { ok: false, error: 'Zapytanie wyszukiwania nie może być puste.' };

  const listRes = listProjectFilesTool(ctx, directoryInput);
  if (!listRes.ok || !listRes.files) return { ok: false, error: listRes.error || 'Błąd listowania plików.' };

  const lowerNeedle = needle.toLowerCase();
  const matches: Array<{ file: string; line: number; preview: string }> = [];

  for (const relFile of listRes.files) {
    if (matches.length >= MAX_SEARCH_MATCHES) break;
    const ext = path.extname(relFile).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) continue;

    const absFile = path.resolve(ctx.workspaceRoot, relFile);
    try {
      const stat = fs.statSync(absFile);
      if (stat.size > MAX_FILE_SIZE_BYTES) continue;
      const lines = fs.readFileSync(absFile, 'utf-8').split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].toLowerCase().includes(lowerNeedle)) {
          ctx.filesInspected.add(relFile);
          matches.push({
            file: relFile,
            line: i + 1,
            preview: lines[i].trim().slice(0, 180),
          });
          if (matches.length >= MAX_SEARCH_MATCHES) break;
        }
      }
    } catch {
      // skip unreadable file
    }
  }

  return { ok: true, matches };
}

export function replaceInProjectFileTool(
  ctx: NikolaProjectToolContext,
  filePath: string,
  targetText: string,
  replacementText: string
): { ok: boolean; filePath?: string; message?: string; error?: string } {
  const resolved = resolveSafeProjectPath(ctx.workspaceRoot, filePath, { forWrite: true });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!fs.existsSync(resolved.absPath)) {
    return { ok: false, error: `Plik do edycji nie istnieje: ${filePath}` };
  }
  if (typeof targetText !== 'string' || !targetText) {
    return { ok: false, error: 'targetText nie może być pusty.' };
  }
  if (typeof replacementText !== 'string') {
    return { ok: false, error: 'replacementText musi być tekstem.' };
  }

  const original = fs.readFileSync(resolved.absPath, 'utf-8');
  const firstIdx = original.indexOf(targetText);
  if (firstIdx === -1) {
    return { ok: false, error: `Nie znaleziono dokładnego fragmentu targetText w pliku ${resolved.relPath}.` };
  }
  const secondIdx = original.indexOf(targetText, firstIdx + targetText.length);
  if (secondIdx !== -1) {
    return {
      ok: false,
      error: `Fragment targetText występuje wielokrotnie w ${resolved.relPath}. Podaj bardziej precyzyjny kontekst.`,
    };
  }

  const updated =
    original.slice(0, firstIdx) + replacementText + original.slice(firstIdx + targetText.length);

  if (Buffer.byteLength(updated, 'utf-8') > MAX_FILE_SIZE_BYTES) {
    return { ok: false, error: 'Wynikowy plik przekracza limit 256 KB.' };
  }

  if (!resolved.relPath.endsWith('securityAudit.ts') && !resolved.relPath.endsWith('.test.ts')) {
    const findings = scanSourceTextForBackdoors(resolved.relPath, updated);
    if (findings.length > 0) {
      return {
        ok: false,
        error: `Zablokowano zapis z powodu reguł bezpieczeństwa (${findings.map((f) => f.label).join(', ')}).`,
      };
    }
  }

  fs.writeFileSync(resolved.absPath, updated, 'utf-8');
  ctx.filesInspected.add(resolved.relPath);
  ctx.filesModified.add(resolved.relPath);
  return {
    ok: true,
    filePath: resolved.relPath,
    message: `Zaktualizowano plik ${resolved.relPath}.`,
  };
}

export function writeProjectFileTool(
  ctx: NikolaProjectToolContext,
  filePath: string,
  content: string
): { ok: boolean; filePath?: string; message?: string; error?: string } {
  const resolved = resolveSafeProjectPath(ctx.workspaceRoot, filePath, { forWrite: true });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (typeof content !== 'string') {
    return { ok: false, error: 'Treść pliku musi być tekstem.' };
  }
  if (Buffer.byteLength(content, 'utf-8') > MAX_FILE_SIZE_BYTES) {
    return { ok: false, error: 'Plik przekracza limit 256 KB.' };
  }

  if (!resolved.relPath.endsWith('securityAudit.ts') && !resolved.relPath.endsWith('.test.ts')) {
    const findings = scanSourceTextForBackdoors(resolved.relPath, content);
    if (findings.length > 0) {
      return {
        ok: false,
        error: `Zablokowano zapis z powodu reguł bezpieczeństwa (${findings.map((f) => f.label).join(', ')}).`,
      };
    }
  }

  const parentDir = path.dirname(resolved.absPath);
  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true });
  }
  fs.writeFileSync(resolved.absPath, content, 'utf-8');
  ctx.filesModified.add(resolved.relPath);
  return {
    ok: true,
    filePath: resolved.relPath,
    message: `Zapisano plik ${resolved.relPath}.`,
  };
}

export const NIKOLA_PROJECT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'list_project_files',
    description: 'Listuje pliki w katalogu roboczym projektu AI Studio (domyślnie cały projekt).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        directory: {
          type: Type.STRING,
          description: 'Względna ścieżka katalogu, np. "src" lub ".".',
        },
      },
    },
  },
  {
    name: 'read_project_file',
    description: 'Odczytuje zawartość wskazanego pliku projektu wraz z numerami linii.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        filePath: {
          type: Type.STRING,
          description: 'Względna ścieżka pliku, np. "src/App.tsx" lub "package.json".',
        },
        startLine: {
          type: Type.INTEGER,
          description: 'Opcjonalny numer linii początkowej (od 1).',
        },
        endLine: {
          type: Type.INTEGER,
          description: 'Opcjonalny numer linii końcowej.',
        },
      },
      required: ['filePath'],
    },
  },
  {
    name: 'search_project_code',
    description: 'Wyszukuje frazę w plikach źródłowych projektu i zwraca dopasowane linie.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Szukany tekst lub nazwa symbolu.',
        },
        directory: {
          type: Type.STRING,
          description: 'Opcjonalny katalog wyszukiwania, np. "src".',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'replace_in_project_file',
    description:
      'Wprowadza precyzyjną zmianę w istniejącym pliku projektu, zamieniając unikalny fragment targetText na replacementText.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        filePath: {
          type: Type.STRING,
          description: 'Względna ścieżka modyfikowanego pliku.',
        },
        targetText: {
          type: Type.STRING,
          description: 'Dokładny, unikalny fragment istniejącego tekstu do zastąpienia.',
        },
        replacementText: {
          type: Type.STRING,
          description: 'Nowy fragment tekstu zastępujący targetText.',
        },
      },
      required: ['filePath', 'targetText', 'replacementText'],
    },
  },
  {
    name: 'write_project_file',
    description: 'Tworzy nowy plik w projekcie lub zapisuje pełną treść wskazanego pliku tekstowego/źródłowego.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        filePath: {
          type: Type.STRING,
          description: 'Względna ścieżka pliku w projekcie.',
        },
        content: {
          type: Type.STRING,
          description: 'Pełna treść pliku do zapisania.',
        },
      },
      required: ['filePath', 'content'],
    },
  },
];

function executeNikolaToolCall(
  ctx: NikolaProjectToolContext,
  name: string,
  args: Record<string, unknown>
): Record<string, unknown> {
  switch (name) {
    case 'list_project_files':
      return listProjectFilesTool(ctx, typeof args.directory === 'string' ? args.directory : '.');
    case 'read_project_file':
      return readProjectFileTool(
        ctx,
        typeof args.filePath === 'string' ? args.filePath : '',
        typeof args.startLine === 'number' ? args.startLine : undefined,
        typeof args.endLine === 'number' ? args.endLine : undefined
      );
    case 'search_project_code':
      return searchProjectCodeTool(
        ctx,
        typeof args.query === 'string' ? args.query : '',
        typeof args.directory === 'string' ? args.directory : '.'
      );
    case 'replace_in_project_file':
      return replaceInProjectFileTool(
        ctx,
        typeof args.filePath === 'string' ? args.filePath : '',
        typeof args.targetText === 'string' ? args.targetText : '',
        typeof args.replacementText === 'string' ? args.replacementText : ''
      );
    case 'write_project_file':
      return writeProjectFileTool(
        ctx,
        typeof args.filePath === 'string' ? args.filePath : '',
        typeof args.content === 'string' ? args.content : ''
      );
    default:
      return { ok: false, error: `Nieznane narzędzie: ${name}` };
  }
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg);
}

function formatReadableGeminiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    return 'Przekroczono limit zapytań (429 RESOURCE_EXHAUSTED) dla bieżącego klucza Gemini API. Sprawdź klucz z włączonym rozliczaniem w Settings > Secrets lub skonfiguruj zewnętrzny runner NIKOLA_AGENT_API_URL.';
  }
  if (/403|PERMISSION_DENIED|API_KEY_INVALID|400/i.test(msg)) {
    return 'Klucz Gemini API został odrzucony (400/403). Zweryfikuj klucz w panelu Settings > Secrets.';
  }
  return `Błąd sesji subagenta Nikola w AI Studio: ${msg.slice(0, 320)}`;
}

export async function runNikolaProjectSubagent(
  input: NikolaProjectSubagentInput
): Promise<NikolaProjectSubagentOutcome> {
  const sessionId = `ai-studio-nikola-${Date.now().toString(36)}`;
  const ctx: NikolaProjectToolContext = {
    workspaceRoot: path.resolve(input.workspaceRoot),
    filesInspected: new Set<string>(),
    filesModified: new Set<string>(),
  };

  const apiKey = input.apiKey ?? process.env.GEMINI_API_KEY;
  if (!input.aiClient && !apiKey) {
    return {
      status: 'BLOCKED',
      sessionId,
      error: 'Brak klucza GEMINI_API_KEY w środowisku serwera oraz brak zewnętrznego runnera NIKOLA_AGENT_API_URL.',
      filesInspected: [],
      filesModified: [],
      toolCallsCount: 0,
    };
  }

  const ai: Pick<GoogleGenAI, 'models'> =
    input.aiClient ||
    new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

  const modelCandidates = input.modelCandidates ?? ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  const maxSteps = Math.max(1, Math.min(15, input.maxSteps ?? 10));

  const systemInstruction =
    `Jesteś Nikola (Linux Shadow SI v3.0.0) — inżynieryjny subagent podłączony bezpośrednio do wprowadzania zmian w tym projekcie w AI Studio.\n` +
    `Operator (Root): ${input.operatorName || 'Mateusz Mitek'}.\n` +
    `Masz dostęp do prawdziwych narzędzi operujących na plikach projektu: list_project_files, read_project_file, search_project_code, replace_in_project_file, write_project_file.\n` +
    `Zasady bezwzględne:\n` +
    `1. Zawsze najpierw sprawdź istniejące pliki za pomocą narzędzi zanim wprowadzisz zmianę lub podasz diagnozę.\n` +
    `2. Jeśli polecenie prosi o zmianę kodu, dokumentacji lub konfiguracji w projekcie — wykonaj ją bezpośrednio przy użyciu replace_in_project_file lub write_project_file.\n` +
    `3. Jeśli polecenie dotyczy wyłącznie analizy lub weryfikacji projektu — użyj narzędzi odczytu i nie modyfikuj plików bez potrzeby.\n` +
    `4. Nigdy nie wymyślaj nazw plików ani wyników, których nie zweryfikowałaś narzędziami. Zakończ zwięzłym podsumowaniem po polsku.`;

  let lastError: unknown = null;

  for (const model of modelCandidates) {
    const contents: Content[] = [
      {
        role: 'user',
        parts: [{ text: input.prompt }],
      },
    ];
    let toolCallsCount = 0;

    try {
      for (let step = 0; step < maxSteps; step++) {
        const response = await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: NIKOLA_PROJECT_TOOL_DECLARATIONS }],
          },
        });

        const modelContent = response.candidates?.[0]?.content;
        const functionCalls = response.functionCalls;

        if (functionCalls && functionCalls.length > 0) {
          if (modelContent) {
            contents.push(modelContent);
          }

          const responseParts = functionCalls.map((call) => {
            toolCallsCount += 1;
            const callArgs =
              call.args && typeof call.args === 'object' ? (call.args as Record<string, unknown>) : {};
            const toolResult = executeNikolaToolCall(ctx, call.name || '', callArgs);
            return {
              functionResponse: {
                id: call.id,
                name: call.name || 'unknown',
                response: toolResult,
              },
            };
          });

          contents.push({
            role: 'user',
            parts: responseParts,
          });
          continue;
        }

        const finalText = (response.text || '').trim();
        if (finalText) {
          return {
            status: 'SUCCEEDED',
            sessionId,
            result: finalText,
            modelUsed: model,
            filesInspected: Array.from(ctx.filesInspected),
            filesModified: Array.from(ctx.filesModified),
            toolCallsCount,
          };
        }

        return {
          status: 'BLOCKED',
          sessionId,
          error: 'Model nie zwrócił podsumowania wykonania zadania.',
          modelUsed: model,
          filesInspected: Array.from(ctx.filesInspected),
          filesModified: Array.from(ctx.filesModified),
          toolCallsCount,
        };
      }

      return {
        status: ctx.filesModified.size > 0 ? 'SUCCEEDED' : 'BLOCKED',
        sessionId,
        result:
          ctx.filesModified.size > 0
            ? `Wprowadzono zmiany w plikach: ${Array.from(ctx.filesModified).join(', ')} (osiągnięto limit kroków narzędziowych).`
            : undefined,
        error:
          ctx.filesModified.size === 0
            ? 'Osiągnięto maksymalny limit kroków narzędziowych bez końcowej odpowiedzi.'
            : undefined,
        modelUsed: model,
        filesInspected: Array.from(ctx.filesInspected),
        filesModified: Array.from(ctx.filesModified),
        toolCallsCount,
      };
    } catch (err) {
      lastError = err;
      // Only fall back to the next free-tier Gemini model on quota/rate-limit before any file writes
      if (isQuotaOrRateLimitError(err) && ctx.filesModified.size === 0) {
        continue;
      }
      break;
    }
  }

  return {
    status: 'BLOCKED',
    sessionId,
    error: formatReadableGeminiError(lastError),
    filesInspected: Array.from(ctx.filesInspected),
    filesModified: Array.from(ctx.filesModified),
    toolCallsCount: 0,
  };
}
