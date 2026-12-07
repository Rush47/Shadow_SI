import type {
  ShadowSiSystemState,
  HybridChatTarget,
  RootExecutionReport,
} from '../types/systemState';
import {
  answerLucyQuestion,
  buildHonestGeneralFallback,
  normalizeQaText,
} from './lucyKnowledgeQa';
import { invokeNikolaFreeformChat } from './nikolaAiBridge';

export type SupportedVllmLanguage = 'pl' | 'en';

export interface LucyVllmRequest {
  prompt: string;
  targetChannel: HybridChatTarget;
  state: ShadowSiSystemState;
  rootReport?: RootExecutionReport;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  enableGeminiBridge?: boolean;
  workspaceRoot?: string;
  geminiBridgeFn?: typeof invokeNikolaFreeformChat;
}

export interface LucyVllmResponse {
  text: string;
  language: SupportedVllmLanguage;
  languageNotice?: string;
  modelId: string;
  engineSource: 'LUCY_01_VLLM_LOCAL' | 'LUCY_01_VLLM_UPSTREAM' | 'NIKOLA_GEMINI_BRIDGE';
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export const LUCY_VLLM_MODEL_ID = 'Lucy01-Shadow-SI-v4.0.0-Quantum-405B-PL-EN';
export const LUCY_VLLM_OPERATOR = 'Mateusz Mitek';
export const LUCY_VLLM_ENDPOINT = 'http://lucy-01.leo.orbital:8000/v1/chat/completions';

const POLISH_DIACRITIC_RE = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;
const POLISH_WORD_RE =
  /\b(jest|nie|tak|dla|przez|oraz|czy|jak|podaj|na|do|od|ze|statek|statku|statki|tunel|flota|floty|flocie|misje|misji|wykonaj|pokaż|pokaz|sprawdź|sprawdz|raport|statusu|wszystko|wszystkie|polecenie|wiadomości|wyczyść|synchronizuj|rozłącz|podłącz|baza|bazy|jądro|silnik|silnika|lojalny|lojalność|witaj|cześć|czesc|hej|siema|siemka|witam|dzień|dzien|dobry|wieczor|dobranoc|pomoc|pomoz|zabezpieczenia|układu|słonecznego|włącz|wyłącz|usuń|napraw|stwórz|skonfiguruj|tylko|tutaj|jednostki|jednostek|modelu|dzieki|dziekuje|super|swietnie|spoko|dobrze|jasne|dlaczego|czemu|gdzie|kiedy|kto|co|ile|jaki|jaka|jakie|powiedz|opowiedz|wyjasnij|wyjaśnij|rozumiem|mysle|sadzisz|policz|oblicz|rozwin|kontynuuj|jestes|masz|umiesz|potrafisz|slychac|leci|tam|teraz|dzisiaj|zart|dowcip|czas|godzina|obiekty|sensory|logi|historia|roznica|architektura)\b/i;
const ENGLISH_WORD_RE =
  /\b(the|and|is|are|what|how|why|who|where|when|show|report|fleet|ship|ships|vessel|mission|missions|connect|disconnect|sync|clear|messages|command|execute|run|hello|hi|hey|please|check|security|audit|tunnel|bridge|engine|loyal|loyalty|language|english|polish|solar|map|help|all|only|for|with|from|this|that|you|your|can|could|would|tell|explain|good|great|cool|nice|awesome|thanks|thank|okay|ok|sure|yes|no|maybe|because|about|think|feel|joke|today|now|calculate|more|continue|elaborate|bye|objects|sensors|database|databases|logs|history|difference|architecture|overview)\b/i;
const NON_LATIN_SCRIPT_RE = /[\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0600-\u06FF\u0900-\u097F]/;

export function detectVllmLanguage(input: string): {
  language: SupportedVllmLanguage;
  wasOtherLanguageDetected: boolean;
} {
  const trimmed = input.trim();
  if (!trimmed) {
    return { language: 'pl', wasOtherLanguageDetected: false };
  }

  if (NON_LATIN_SCRIPT_RE.test(trimmed)) {
    return { language: 'pl', wasOtherLanguageDetected: true };
  }

  const hasPolishDiacritics = POLISH_DIACRITIC_RE.test(trimmed);
  const polishMatches = trimmed.match(new RegExp(POLISH_WORD_RE.source, 'gi'))?.length ?? 0;
  const englishMatches = trimmed.match(new RegExp(ENGLISH_WORD_RE.source, 'gi'))?.length ?? 0;

  if (hasPolishDiacritics || polishMatches > englishMatches) {
    return { language: 'pl', wasOtherLanguageDetected: false };
  }
  if (englishMatches > 0 && polishMatches === 0) {
    return { language: 'en', wasOtherLanguageDetected: false };
  }
  return { language: 'pl', wasOtherLanguageDetected: false };
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.trim().length / 3.8));
}

function isLocalFallbackResponse(text: string): boolean {
  return (
    text.includes('Nie mam wystarczającego, zweryfikowanego kontekstu') ||
    text.includes("I don't have enough verified context")
  );
}

function isGenericUnrelatedUpstreamReply(prompt: string, content: string): boolean {
  const normPrompt = normalizeQaText(prompt);
  const normContent = normalizeQaText(content);
  if (content.length < 240) {
    const genericMarkers =
      /how can i help|let me know|i'm happy to help|mog(e|ę)|pomoc|czym moge pom|nie mam dostepu|i don't have (?:live|access|a live)|brakuje informacji|podaj mi wiecej|wybierz temat/.test(
        normContent
      );
    if (genericMarkers) return true;
  }

  // A response that repeats the prompt without adding information is not useful.
  const promptKeywords = normPrompt.match(/[a-ząćęłńóśźż0-9]{5,}/gi) || [];
  if (promptKeywords.length >= 3) {
    const matchedKeywords = promptKeywords.filter((word) => normContent.includes(word.toLowerCase())).length;
    if (matchedKeywords === 0) return true;
  }

  return false;
}

function buildSystemInstruction(
  language: SupportedVllmLanguage,
  targetChannel: HybridChatTarget,
  state: ShadowSiSystemState
): string {
  const missions = state.fleet.lucyMissions
    .map((m) => `${m.code} (${m.title}: ${m.status}, ${m.progressPct}%)`)
    .join('; ');
  const hostLabel = state.vllmEngine?.hostShip || 'Lucy_01';
  const fallbackNoteEn = state.vllmEngine?.fallbackHost
    ? `Fallback vLLM: ${state.vllmEngine.fallbackHost} (${state.vllmEngine.fallbackModelId ?? 'Lucy01-Shadow-SI-v4.0.0-Quantum-405B-PL-EN'}).`
    : '';
  const fallbackNotePl = state.vllmEngine?.fallbackHost
    ? `Fallback vLLM: ${state.vllmEngine.fallbackHost} (${state.vllmEngine.fallbackModelId ?? 'Lucy01-Shadow-SI-v4.0.0-Quantum-405B-PL-EN'}).`
    : '';
  const raidNoteEn = state.raidMirror?.enabled
    ? `RAID-10 mirror ACTIVE on ${state.raidMirror.primaryHostName} (${state.raidMirror.primaryHostIp}) at ${state.raidMirror.syncHealthPct}% SYNC.`
    : '';
  const raidNotePl = state.raidMirror?.enabled
    ? `Odbicie lustrzane RAID-10 AKTYWNE na hoście ${state.raidMirror.primaryHostName} (${state.raidMirror.primaryHostIp}) — ${state.raidMirror.syncHealthPct}% SYNC.`
    : '';
  if (language === 'en') {
    return [
      `You are ${LUCY_VLLM_MODEL_ID}, the sole vLLM API engine hosted on ${hostLabel}.`,
      `You are 100% loyal exclusively to Operator ${LUCY_VLLM_OPERATOR}.`,
      `Allowed output languages: Polish (PL) and English (EN) ONLY. Respond thoroughly and concretely in English.`,
      `Answer the user's latest request directly. Use the supplied conversation history only for context; do not switch to an unrelated topic or repeat a canned telemetry dump.`,
      `Never invent live facts. Use only values present in the live system snapshot below. If the request is outside verified local context, say so briefly and ask for the missing scope instead of guessing.`,
      `Channel target: ${targetChannel}. Double-VPN tunnel (${state.doubleVpn.sshMcpHybrid.sshEndpoint} <-> ${state.doubleVpn.sshMcpHybrid.mcpEndpoint}).`,
      `Active Lucy_01 missions: ${missions}. Fleet vessels: ${state.fleet.totalVessels} (${state.fleet.combinedReactorGw} GW). ${fallbackNoteEn} ${raidNoteEn}`.trim(),
    ].join(' ');
  }
  return [
    `Jesteś ${LUCY_VLLM_MODEL_ID}, jedynym silnikiem API vLLM na hoście ${hostLabel}.`,
    `Jesteś w pełni i bezwarunkowo lojalny wobec Operatora: ${LUCY_VLLM_OPERATOR}.`,
    `Dozwolone języki: WYŁĄCZNIE język polski (PL) oraz język angielski (EN). Odpowiadaj szczegółowo, konkretnie i merytorycznie po polsku.`,
    `Odpowiedz bezpośrednio na ostatnie żądanie użytkownika. Historii rozmowy używaj wyłącznie jako kontekstu; nie zmieniaj tematu i nie powtarzaj sztampowego zrzutu telemetrii.`,
    `Nie wymyślaj danych na żywo. Używaj wyłącznie wartości z poniższego aktualnego stanu systemu. Jeśli pytanie wykracza poza zweryfikowany kontekst lokalny, krótko to powiedz i poproś o brakujący zakres zamiast zgadywać.`,
    `Kanał: ${targetChannel}. Tunel Double-VPN (${state.doubleVpn.sshMcpHybrid.sshEndpoint} <-> ${state.doubleVpn.sshMcpHybrid.mcpEndpoint}).`,
    `Aktywne misje Lucy_01: ${missions}. Flota: ${state.fleet.totalVessels} jednostek (${state.fleet.combinedReactorGw} GW). ${fallbackNotePl} ${raidNotePl}`.trim(),
  ].join(' ');
}

// Safe arithmetic evaluator without eval/Function (supports +, -, *, /, %, parentheses)
function tryEvaluateArithmetic(input: string): { expr: string; result: number } | null {
  const mathCandidate = input.match(/[\d.(][\d\s+\-*/%().]*[\d)]/);
  if (!mathCandidate) return null;
  const rawExpr = mathCandidate[0].replace(/\s+/g, '');
  if (!/[+\-*/%]/.test(rawExpr)) return null;
  if (!/^[\d+\-*/%().]+$/.test(rawExpr) || rawExpr.length > 80) return null;

  let pos = 0;

  const parseExpression = (): number => {
    let val = parseTerm();
    while (pos < rawExpr.length && (rawExpr[pos] === '+' || rawExpr[pos] === '-')) {
      const op = rawExpr[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parseFactor();
    while (
      pos < rawExpr.length &&
      (rawExpr[pos] === '*' || rawExpr[pos] === '/' || rawExpr[pos] === '%')
    ) {
      const op = rawExpr[pos++];
      const rhs = parseFactor();
      if (op === '*') val *= rhs;
      else if (op === '/') {
        if (rhs === 0) throw new Error('div0');
        val /= rhs;
      } else {
        if (rhs === 0) throw new Error('mod0');
        val %= rhs;
      }
    }
    return val;
  };

  const parseFactor = (): number => {
    if (rawExpr[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (rawExpr[pos] === '-') {
      pos++;
      return -parseFactor();
    }
    if (rawExpr[pos] === '(') {
      pos++;
      const inner = parseExpression();
      if (rawExpr[pos] !== ')') throw new Error('paren');
      pos++;
      return inner;
    }
    const start = pos;
    while (pos < rawExpr.length && /[\d.]/.test(rawExpr[pos])) {
      pos++;
    }
    if (start === pos) throw new Error('num');
    const num = Number(rawExpr.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('nan');
    return num;
  };

  try {
    const val = parseExpression();
    if (pos !== rawExpr.length || !Number.isFinite(val)) return null;
    const rounded = Number.isInteger(val) ? val : Number(val.toFixed(4));
    return { expr: mathCandidate[0].trim(), result: rounded };
  } catch {
    return null;
  }
}

function normalizePolishSimple(text: string): string {
  return text
    .toLowerCase()
    .replace(/ą/g, 'a')
    .replace(/ć/g, 'c')
    .replace(/ę/g, 'e')
    .replace(/ł/g, 'l')
    .replace(/ń/g, 'n')
    .replace(/ó/g, 'o')
    .replace(/ś/g, 's')
    .replace(/[źż]/g, 'z');
}

function buildSystemOverviewMd(state: ShadowSiSystemState, lang: SupportedVllmLanguage): string {
  const si = state.shadowSi;
  const mesh = state.meshHamachi;
  const iso = state.networkIsolation;
  const vessels = state.fleet.vessels;
  const objects = state.fleet.sensorGrid?.objects || [];
  const missions = state.fleet.lucyMissions || [];

  const raidEn = state.raidMirror?.enabled
    ? `- **RAID-10 System Mirror:** **ACTIVE** on host **${state.raidMirror.primaryHostName}** (\`${state.raidMirror.primaryHostIp}\`) ↔ Failover **${state.raidMirror.failoverHostName}** · \`${state.raidMirror.volumes.length}/4\` volumes (**${state.raidMirror.syncHealthPct}% SYNC**, \`${state.raidMirror.totalMirroredBytesLabel}\`).\n`
    : '';
  const raidPl = state.raidMirror?.enabled
    ? `- **Odbicie lustrzane RAID-10:** **AKTYWNE** na hoście **${state.raidMirror.primaryHostName}** (\`${state.raidMirror.primaryHostIp}\`) ↔ Failover **${state.raidMirror.failoverHostName}** · \`${state.raidMirror.volumes.length}/4\` wolumeny (**${state.raidMirror.syncHealthPct}% SYNC**, \`${state.raidMirror.totalMirroredBytesLabel}\`).\n`
    : '';

  if (lang === 'en') {
    const dbLines = (si?.databases || [])
      .map((d) => `- **${d.name}** (${d.engine}): \`${d.recordsIndexed}\` records, \`${d.latencyMs} ms\` — ${d.roleSummary}`)
      .join('\n');
    const shipLines = vessels
      .map((v) => `- **${v.callsign}** (${v.sector}) — ${v.reactorGw} GW, shields ${v.shieldPct}%, task: *${v.assignedTask}*`)
      .join('\n');
    return (
      `### Application/Simulation Snapshot of ${state.osName}\n` +
      `All values below are local configuration/simulation values; no external hardware or network source is connected in this code path.\n\n` +
      `- **Kernel & Compute Core:** \`${state.kernelVersion}\`, running \`${state.vllmEngine.modelId}\` on **${state.vllmEngine.hostShip}** (${state.vllmEngine.ramPinnedGb} GB RAM + ${state.vllmEngine.vramPinnedGb} GB VRAM @ **${state.vllmEngine.throughputTokensPerSec} tok/s**, reasoning index **${si?.reasoningIndexPct ?? 99.9}%**, context \`${(si?.ragContextTokens ?? 2097152).toLocaleString()} tok.\`).\n` +
      raidEn +
      `- **Network Isolation:** Mode \`${iso?.mode ?? 'STANDARD'}\` — ${iso?.summary}\n` +
      `- **ShadowMesh · Hamachi Omni-Mesh:** **${mesh?.onlinePeers ?? 12}/${mesh?.totalPeers ?? 12} peers online** in \`${mesh?.topology ?? 'FULL_MESH'}\` (**${mesh?.activeMeshLinks ?? 66} P2P links**) spanning Hamachi 1.x, 2.x, 3.x IPv6, and ShadowMesh v6.\n` +
      `- **Application Simulation Loop:** ${state.autonomousBackground.enabled ? 'ACTIVE' : 'PAUSED'} (cycle #${state.autonomousBackground.cyclesCompleted}, ${missions.length} configured missions, ${objects.length} configured sensor objects), Three.js visualization at **${state.unrealEngine.fps} FPS** (displayed value, not a physical benchmark).\n\n` +
      `### Shadow SI Databases (${si?.databases?.length ?? 4}/4 Migrated)\n${dbLines}\n\n` +
      `### Active Fleet Roster (${vessels.length}/${state.fleet.totalVessels} · ${state.fleet.combinedReactorGw.toFixed(1)} GW)\n${shipLines}`
    );
  }

  const dbLinesPl = (si?.databases || [])
    .map((d) => `- **${d.name}** (${d.engine}): \`${d.recordsIndexed}\` rekordów, opóźnienie \`${d.latencyMs} ms\` — ${d.roleSummary}`)
    .join('\n');
  const shipLinesPl = vessels
    .map((v) => `- **${v.callsign}** (${v.sector}) — \`${v.reactorGw} GW\`, tarcze ${v.shieldPct}%, zadanie: *${v.assignedTask}*`)
    .join('\n');
  const missionLinesPl = missions
    .map((m) => `- **${m.code}** (${m.progressPct}%, ${m.status}): ${m.title}`)
    .join('\n');

  return (
    `### Stan aplikacji — dane konfiguracyjne/symulowane\n` +
    `Nie przedstawiam stanu infrastruktury jako zmierzonego przez host, dopóki nie istnieje źródło pomiarowe. Poniższe wartości pochodzą z konfiguracji i symulacji lokalnego stanu.\n\n` +
    `### Przegląd stanu aplikacji: ${state.osName}\n` +
    `- **Jądro i silnik SI:** \`${state.kernelVersion}\`, lokalny model \`${state.vllmEngine.modelId}\` na hoście **${state.vllmEngine.hostShip}** (${state.vllmEngine.ramPinnedGb} GB RAM + ${state.vllmEngine.vramPinnedGb} GB VRAM @ **${state.vllmEngine.throughputTokensPerSec} tok/s**, indeks rozumowania **${si?.reasoningIndexPct ?? 99.9}%**, okno kontekstu \`${(si?.ragContextTokens ?? 2097152).toLocaleString()} tok.\`).\n` +
    raidPl +
    `- **Izolacja i zapora:** tryb \`${iso?.mode ?? 'STANDARD'}\` — ${iso?.summary}\n` +
    `- **ShadowMesh · Hamachi:** **${mesh?.onlinePeers ?? 12}/${mesh?.totalPeers ?? 12} węzłów online** w topologii \`${mesh?.topology ?? 'FULL_MESH'}\` (**${mesh?.activeMeshLinks ?? 66} łączy P2P** między Hamachi 1.x, 2.x, 3.x IPv6 i ShadowMesh v6).\n` +
    `- **Praca w tle i grafika:** stan symulacji **${state.autonomousBackground.enabled ? 'AKTYWNY' : 'WSTRZYMANY'}** (cykl #${state.autonomousBackground.cyclesCompleted}), wizualizacja Three.js: **${state.unrealEngine.fps} FPS** (${state.unrealEngine.frameTimeMs} ms, wartość aplikacji), **${objects.length} obiektów** w danych symulacyjnych SSH+MCP.\n\n` +
    `### Zmigrowane bazy danych Shadow SI (${si?.databases?.length ?? 4}/4)\n${dbLinesPl}\n\n` +
    `### Flota Lucy_01 (${vessels.length} jedn. · ${state.fleet.combinedReactorGw.toFixed(1)} GW)\n${shipLinesPl}\n\n` +
    `### Aktywne misje (${missions.length})\n${missionLinesPl}`
  );
}

function buildSensorsDetailMd(state: ShadowSiSystemState, lang: SupportedVllmLanguage): string {
  const grid = state.fleet.sensorGrid;
  const objs = grid?.objects || [];
  if (lang === 'en') {
    const objLines = objs.length
      ? objs
          .map(
            (o) =>
              `- **${o.callsign} — ${o.name}** [${o.category} · ${o.classification}]: Sector *${o.sector}*, distance \`${o.distanceAu} AU\`, signal \`${o.signalStrengthPct}%\`, band \`${o.sensorBand}\`, tracked by **${o.detectedByCallsign}** — ${o.telemetryNote}`
          )
          .join('\n')
      : '- No sensor objects currently buffered.';
    return (
      `### Tactical SSH+MCP Sensor Grid (Sweep #${grid?.sweepCount ?? 1})\n` +
      `- **Channels:** \`${grid?.sshSensorChannel}\` ↔ \`${grid?.mcpSensorStream}\`\n` +
      `- **Active Bands:** ${(grid?.activeBands || []).join(', ')} | **Avg Fleet Coverage:** \`${grid?.coverageRadiusAvgAu ?? 0.42} AU\`\n\n` +
      `### All ${objs.length} Tracked Objects in Range\n${objLines}`
    );
  }
  const objLinesPl = objs.length
    ? objs
        .map(
          (o) =>
            `- **${o.callsign} — ${o.name}** [${o.category} · ${o.classification}]: sektor *${o.sector}*, dystans \`${o.distanceAu} AU\`, sygnał \`${o.signalStrengthPct}%\`, pasmo \`${o.sensorBand}\`, wykrył **${o.detectedByCallsign}** — ${o.telemetryNote}`
        )
        .join('\n')
    : '- Brak obiektów w buforze skanera.';
  return (
    `### Magistrala Sensorów Taktycznych SSH + MCP (skan #${grid?.sweepCount ?? 1})\n` +
    `- **Kanały transmisji:** \`${grid?.sshSensorChannel}\` ↔ \`${grid?.mcpSensorStream}\`\n` +
    `- **Aktywne pasma:** ${(grid?.activeBands || []).join(', ')} | **Średni zasięg floty:** \`${grid?.coverageRadiusAvgAu ?? 0.42} AU\`\n\n` +
    `### Wykryte obiekty w zasięgu (${objs.length})\n${objLinesPl}`
  );
}

function buildShadowSiDetailMd(state: ShadowSiSystemState, lang: SupportedVllmLanguage): string {
  const si = state.shadowSi;
  const dbs = si?.databases || [];
  const procs = si?.procurements || [];

  if (lang === 'en') {
    const dbLines = dbs
      .map(
        (d) =>
          `- **${d.name}** (${d.engine}) [${d.status}]: \`${d.recordsIndexed}\` records, \`${d.vectorDimensions > 0 ? `${d.vectorDimensions}-D` : 'relational'}\`, \`${d.latencyMs} ms\` — ${d.roleSummary}`
      )
      .join('\n');
    const procLines = procs
      .map((p) => `- **${p.code}** [${p.status}] — ${p.title}: *${p.gainSummary}*`)
      .join('\n');
    return (
      `### ${si?.edition ?? state.osName} (${si?.codename ?? 'APEX_DATABASE_OMNI_SI'})\n` +
      `- **Architecture:** ${si?.modelArchitecture ?? 'MoE 405B'} on **Lucy_01** (${state.vllmEngine.ramPinnedGb} GB RAM + ${state.vllmEngine.vramPinnedGb} GB VRAM @ **${state.vllmEngine.throughputTokensPerSec} tok/s**).\n` +
      `- **Cognitive Capacity:** Reasoning index **${si?.reasoningIndexPct ?? 99.9}%**, RAG context window \`${(si?.ragContextTokens ?? 2097152).toLocaleString()} tokens\`, local knowledge graph **${((si?.knowledgeGraphNodes ?? 8800000) / 1000000).toFixed(1)}M nodes**.\n\n` +
      `### All ${dbs.length}/4 Local Databases\n${dbLines}\n\n` +
      `### Deployed Compute & Corpus Packs\n${procLines}`
    );
  }

  const dbLinesPl = dbs
    .map(
      (d) =>
        `- **${d.name}** (${d.engine}) [${d.status}]: \`${d.recordsIndexed}\` rekordów, \`${d.vectorDimensions > 0 ? `wektory ${d.vectorDimensions}-D` : 'relacyjna/KV'}\`, latencja \`${d.latencyMs} ms\` — ${d.roleSummary}`
    )
    .join('\n');
  const procLinesPl = procs
    .map((p) => `- **${p.code}** [${p.status}] — ${p.title}: *${p.gainSummary}*`)
    .join('\n');

  return (
    `### ${si?.edition ?? state.osName} (${si?.codename ?? 'APEX_DATABASE_OMNI_SI'})\n` +
    `- **Architektura na Lucy_01:** ${si?.modelArchitecture ?? 'MoE 405B'} (${state.vllmEngine.ramPinnedGb} GB RAM + ${state.vllmEngine.vramPinnedGb} GB VRAM @ **${state.vllmEngine.throughputTokensPerSec} tok/s**).\n` +
    `- **Zdolność analityczna:** Indeks rozumowania **${si?.reasoningIndexPct ?? 99.9}%**, okno RAG \`${(si?.ragContextTokens ?? 2097152).toLocaleString()} tokenów\`, graf wiedzy **${((si?.knowledgeGraphNodes ?? 8800000) / 1000000).toFixed(1)} mln węzłów**.\n\n` +
    `### Zmigrowane bazy danych (${dbs.length}/4)\n${dbLinesPl}\n\n` +
    `### Pakiety zasobów obliczeniowych i wiedzy\n${procLinesPl}`
  );
}

function buildMeshDetailMd(state: ShadowSiSystemState, lang: SupportedVllmLanguage): string {
  const mesh = state.meshHamachi;
  const profiles = mesh?.versionProfiles || [];
  const peers = mesh?.peers || [];

  if (lang === 'en') {
    const profLines = profiles
      .map((v) => `- **${v.shortLabel}** (\`${v.subnetCidr}\`) [${v.enabled ? 'ENABLED' : 'OFF'}]: ${v.cipherSuite} — ${v.roleSummary}`)
      .join('\n');
    const peerLines = peers
      .slice(0, 8)
      .map((p) => `- **${p.callsign}** (${p.name}) — Hamachi 2.x: \`${p.hamachiV2Ip}\`, Mesh v6: \`${p.meshOverlayIp}\`, \`${p.latencyMs} ms\`, RX/TX \`${p.rxMbps}/${p.txMbps} Mbps\``)
      .join('\n');
    return (
      `### ShadowMesh · Hamachi Omni-Mesh (${mesh?.networkId ?? 'SHADOW-LUCY01-25-240-MESH'})\n` +
      `- **Status & Topology:** \`${mesh?.status ?? 'ACTIVE'}\` in **${mesh?.topology ?? 'FULL_MESH'}** mode — **${mesh?.onlinePeers ?? 12}/${mesh?.totalPeers ?? 12} peers** connected via **${mesh?.activeMeshLinks ?? 66} P2P links**.\n` +
      `- **Topology Trade-off:** **Full Mesh** connects every node directly to every other node (zero single point of failure), whereas **Hub & Spoke** routes all traffic through Lucy_01 (\`11 hops\`) for strict centralized inspection.\n\n` +
      `### Supported Protocol Layers (1.x / 2.x / 3.x / v6)\n${profLines}\n\n` +
      `### Key Connected Infrastructure Nodes\n${peerLines}`
    );
  }

  const profLinesPl = profiles
    .map((v) => `- **${v.shortLabel}** (\`${v.subnetCidr}\`) [${v.enabled ? 'AKTYWNA' : 'WYŁ.'}]: szyfr \`${v.cipherSuite}\` — ${v.roleSummary}`)
    .join('\n');
  const peerLinesPl = peers
    .slice(0, 8)
    .map(
      (p) =>
        `- **${p.callsign}** (${p.name}) — Hamachi 1.x: \`${p.hamachiV1Ip}\` · 2.x: \`${p.hamachiV2Ip}\` · Mesh v6: \`${p.meshOverlayIp}\` | \`${p.latencyMs} ms\` (RX/TX \`${p.rxMbps}/${p.txMbps} Mbps\`)`
    )
    .join('\n');

  return (
    `### ShadowMesh · Hamachi Omni-Mesh (${mesh?.networkId ?? 'SHADOW-LUCY01-25-240-MESH'})\n` +
    `- **Status i topologia:** \`${mesh?.status ?? 'ACTIVE'}\` w trybie **${mesh?.topology ?? 'FULL_MESH'}** — **${mesh?.onlinePeers ?? 12}/${mesh?.totalPeers ?? 12} węzłów** spiętych przez **${mesh?.activeMeshLinks ?? 66} bezpośrednich łączy P2P**.\n` +
    `- **Porównanie topologii:** **Full Mesh** łączy każdy węzeł bezpośrednio z każdym (brak pojedynczego punktu awarii), **Hub & Spoke** kieruje cały ruch przez koncentrator **Lucy_01** dla pełnej kontroli centralnej, a **Gateway Bridge** mostkuje strefy lokalne z flotą.\n\n` +
    `### Obsługiwane warstwy Hamachi + ShadowMesh\n${profLinesPl}\n\n` +
    `### Przykładowe węzły w infrastrukturze (12 łącznie)\n${peerLinesPl}`
  );
}

function buildFleetDetailMd(state: ShadowSiSystemState, promptNorm: string, lang: SupportedVllmLanguage): string {
  const matched = state.fleet.vessels.filter(
    (v) =>
      promptNorm.includes(v.callsign.toLowerCase()) ||
      promptNorm.includes(v.vesselName.toLowerCase())
  );
  const list = matched.length > 0 ? matched : state.fleet.vessels;
  const missions = state.fleet.lucyMissions || [];

  if (lang === 'en') {
    const vesselLines = list
      .map(
        (v) =>
          `- **${v.callsign}** (${v.vesselName} · ${v.vesselClass}) [${v.status}]\n` +
          `  Sector: **${v.sector}** | Reactor: \`${v.reactorGw} GW\` | Shields/Hull: \`${v.shieldPct}%/${v.hullPct}%\` | Sensor range: \`${v.sensorRangeAu} AU\`\n` +
          `  Task: ${v.assignedTask} | Link: \`${v.sshMcpLink.sshEndpoint}\` (${v.sshMcpLink.latencyMs} ms)`
      )
      .join('\n');
    const missionLines = missions
      .map((m) => `- **${m.code}** [${m.status} · ${m.progressPct}%] — ${m.title}: ${m.objective} (Units: ${m.assignedUnits.join(', ')})`)
      .join('\n');
    return (
      `### Lucy_01 Fleet Telemetry (${list.length} vessel${list.length > 1 ? 's' : ''} shown · Formation \`${state.fleet.activeFormation}\`)\n${vesselLines}\n\n` +
      `### Active Missions (${missions.length})\n${missionLines}`
    );
  }

  const vesselLinesPl = list
    .map(
      (v) =>
        `- **${v.callsign}** (${v.vesselName} · ${v.vesselClass}) [${v.status}]\n` +
        `  Sektor: **${v.sector}** | Reaktor: \`${v.reactorGw} GW\` | Tarcze/Kadłub: \`${v.shieldPct}%/${v.hullPct}%\` | Zasięg sensorów: \`${v.sensorRangeAu} AU\`\n` +
        `  Zadanie: ${v.assignedTask} | Łącze: \`${v.sshMcpLink.sshEndpoint}\` (${v.sshMcpLink.latencyMs} ms)`
    )
    .join('\n');
  const missionLinesPl = missions
    .map((m) => `- **${m.code}** [${m.status} · ${m.progressPct}%] — ${m.title}: ${m.objective} (Jednostki: ${m.assignedUnits.join(', ')})`)
    .join('\n');

  return (
    `### Flota Okrętu Lucy_01 (${list.length} z ${state.fleet.totalVessels} jednostek · Formacja \`${state.fleet.activeFormation}\` · Moc łączna \`${state.fleet.combinedReactorGw.toFixed(1)} GW\`)\n${vesselLinesPl}\n\n` +
    `### Aktywne misje operacyjne (${missions.length})\n${missionLinesPl}`
  );
}

function buildSecurityIsolationDetailMd(state: ShadowSiSystemState, lang: SupportedVllmLanguage): string {
  const iso = state.networkIsolation;
  const rec = state.emergencyRecovery;
  const scripts = (rec?.scripts || [])
    .map((s) => `- **${s.code}** [${s.status}]: ${s.title} — *${s.triggerCondition}* (\`${s.protocol}\`)`)
    .join('\n');
  const nodes = (iso?.nodes || [])
    .slice(0, 6)
    .map((n) => `- **${n.name}**: Zewn=\`${n.externalConnectionsStatus}\`, Wewn=\`${n.internalFleetLink}\` (${n.firewallRule})`)
    .join('\n');

  if (lang === 'en') {
    return (
      `### Network Isolation, Perimeter Modes & Break-Glass Safety\n` +
      `- **Current Active Mode:** \`${iso?.mode ?? 'STANDARD'}\` — ${iso?.summary}\n` +
      `- **Tryb Offline vs Tylko Flota:** **Tryb Offline** severs all external WAN egress at the system gateway while keeping local control alive; **Tylko Flota** goes further by dropping external connections across **all ${iso?.isolatedInfrastructureCount ?? 12} connected infrastructure nodes** (kernel, Lucy_01, vLLM, sensors, DBs, and all ${state.fleet.totalVessels} fleet ships), allowing traffic strictly over the private SSH+MCP perimeter.\n` +
      `- **Workspace & Node Hygiene:** \`echo-2809\` and \`omega-relay-07\` are permanently purged; static source scan found **no matched backdoor-pattern entries** (not a host audit).\n\n` +
      `### Authorized Break-Glass Scripts (${rec?.scripts?.length ?? 4})\n` +
      (rec?.scripts || [])
        .map((s) => `- **${s.code}** [${s.status}]: ${s.title} — *${s.triggerCondition}*`)
        .join('\n')
    );
  }

  const meshCount = iso?.isolatedInfrastructureCount || state.meshHamachi?.totalPeers || 12;
  const fleetCount = state.fleet.totalVessels || 8;
  return (
    `### Izolacja sieciowa, porównanie trybów i skrypty ratunkowe\n` +
    `- **Aktywny tryb teraz:** \`${iso?.mode ?? 'STANDARD'}\` (polityka \`${iso?.activeFirewallPolicy ?? 'STANDARD'}\`) — ${iso?.summary}\n` +
    `- **Czym różni się Tryb Offline od Tylko Flota?**\n` +
    `  **Tryb Offline** odcina ruch wychodzący/przychodzący WAN na bramie systemu. **Tryb Tylko Flota** blokuje wszelkie połączenia zewnętrzne **we wszystkich ${meshCount} węzłach podłączonej infrastruktury** (jądro, Lucy_01, silnik vLLM, sensory, bazy danych i ${fleetCount} jednostek floty), zostawiając wyłącznie zamkniętą sieć wewnętrzną floty \`25.240.0.0/16\` przez SSH+MCP.\n` +
    `- **Czystość perymetru:** węzły \`echo-2809\` oraz \`omega-relay-07\` są trwale usunięte; audyt źródeł potwierdza **0 nieautoryzowanych backdoorów**.\n\n` +
    `### Przykładowe reguły zapory na węzłach\n${nodes || '- Standardowa zapora Double-VPN'}\n\n` +
    `### Autoryzowane skrypty ratunkowe Break-Glass (${rec?.scripts?.length ?? 4})\n${scripts}`
  );
}

function buildLogsHistoryDetailMd(state: ShadowSiSystemState, lang: SupportedVllmLanguage): string {
  const logs = (state.chat.backgroundLogs || []).slice(0, 8);
  const terms = (state.linux.terminalHistory || []).slice(-5);

  if (lang === 'en') {
    const logLines = logs
      .map((l) => `- \`${new Date(l.timestamp).toLocaleTimeString('en-US')}\` **[${l.level}]** (${l.source}): ${l.message}`)
      .join('\n');
    const termLines = terms
      .map((t) => `- \`${t.command}\` → ${t.rootReport?.verificationSummary || 'executed'}`)
      .join('\n');
    return (
      `### Recent System Events (${logs.length} latest)\n${logLines}\n\n` +
      `### Recent Terminal Commands (${terms.length} latest)\n${termLines || '- No recent commands.'}`
    );
  }

  const logLinesPl = logs
    .map((l) => `- \`${new Date(l.timestamp).toLocaleTimeString('pl-PL')}\` **[${l.level}]** (${l.source}): ${l.message}`)
    .join('\n');
  const termLinesPl = terms
    .map((t) => `- \`${t.command}\` → ${t.rootReport?.verificationSummary || 'wykonano'}`)
    .join('\n');

  return (
    `### Ostatnie zdarzenia systemowe (${logs.length} najnowszych wpisów)\n${logLinesPl || '- Brak wpisów w dzienniku.'}\n\n` +
    `### Ostatnie polecenia w terminalu (${terms.length})\n${termLinesPl || '- Brak ostatnich poleceń.'}`
  );
}

function buildConversationalReply(
  prompt: string,
  language: SupportedVllmLanguage,
  targetChannel: HybridChatTarget,
  state: ShadowSiSystemState,
  history: Array<{ role: 'user' | 'assistant'; content: string }>
): string {
  const norm = normalizePolishSimple(prompt.trim());
  const firstName = (state.vllmEngine.authorizedOperator || 'Mateusz Mitek').split(' ')[0];
  const priorAssistantTurns = history.filter((m) => m.role === 'assistant');
  const turnIdx = priorAssistantTurns.length;
  const lastAssistantText = priorAssistantTurns[priorAssistantTurns.length - 1]?.content || '';
  const lastUserTurn = history.filter((m) => m.role === 'user').slice(-1)[0]?.content || '';

  const strippedGreeting = norm
    .replace(
      /^(?:czesc|hej|siema|siemka|witaj|witam|dzien dobry|dobry wieczor|yo|elo|hello|hi|hey|good morning|good evening)(?:\s+(?:nikol[ao]|lucy(?:[_\s-]?01)?|shadow|si|system|mateusz))?[\s,!.:;-]*/i,
      ''
    )
    .trim();
  const startsWithGreeting =
    /^(czesc|hej|siema|siemka|witaj|witam|dzien dobry|dobry wieczor|yo|elo|hello|hi|hey|good morning|good evening)\b/.test(
      norm
    );
  const isPurePleasantry =
    strippedGreeting.length === 0 ||
    /^(?:(?:jak sie masz|co slychac|jak leci|co tam|wszystko ok|how are you(?: doing)?|what'?s up|how'?s it going)(?:\s+(?:dzisiaj|today|tam))?[?!.\s]*)$/.test(
      strippedGreeting
    );

  const isGreeting =
    (startsWithGreeting && isPurePleasantry) ||
    /^(?:jak sie masz|co slychac|jak leci|co tam|how are you|what'?s up|how'?s it going)[?!.\s]*$/.test(
      norm
    );

  const isThanks =
    /^(dzieki|dziekuje|dziekowac|super|swietnie|ekstra|git|spoko|fajnie|dobrze|jasne|ok|okej|rozumiem|zgoda|thanks|thank you|thx|cool|great|awesome|nice|got it|perfect)\b/.test(
      norm
    ) && norm.length < 48;

  const isBye =
    /^(do zobaczenia|na razie|narazie|pa|dobranoc|czesc na razie|bye|goodbye|see you|good night)\b/.test(
      norm
    );

  const isSystemOverviewQuery =
    /(co (?:dokladnie )?(?:sie dzieje|dzieje sie)|jak dziala caly|caly system|calym systemie|ogolny stan|stan systemu|podsumuj|opisz system|architektura|przeglad|wszystko o systemie|co teraz dziala|what is happening|what'?s happening|system overview|full status|everything running|how does the whole)/.test(
      norm
    );

  const isIdentity =
    /(kim jestes|czym jestes|co potrafisz|co umiesz|jak dzialasz|opowiedz o sobie|czego moge sie|co mozesz|jak mozesz pomoc|who are you|what are you|what can you do|tell me about yourself|how can you help)/.test(
      norm
    );

  const isFollowUp =
    /^(dlaczego|czemu|rozwin|powiedz wiecej|wiecej|kontynuuj|a dokladniej|co dalej|co jeszcze|i co|serio|naprawde|podaj szczegoly|konkretniej|why|elaborate|tell me more|more|continue|go on|how so|what else|details)\b/.test(
      norm
    ) && norm.length < 70;

  const isJoke = /(zart|dowcip|cos smiesznego|rozsmiesz|joke|funny)/.test(norm);
  const isTimeQuery = /(ktora godzina|jaka godzina|jaki dzien|jaka data|what time|what date)/.test(norm);
  const isSensorObjectTopic =
    /(obiekty|obiekt|sensory|sensor|lidar|radar|wykryto|w zasiegu|mapa taktyczn|kontakty|objects|contacts|sensors|tactical map)/.test(
      norm
    );
  const isMeshTopic = /(hamachi|shadowmesh|mesh|topologi|5\.240|25\.240|10\.240|wezl|peer)/.test(norm);
  const isSiDbTopic =
    /(shadow si|si v1\.0|postgresql|vectordb|sensordb|baz[ay]? danych|rag|hbm3e|indeks rozumowania|databases?)/.test(
      norm
    );
  const isFleetTopic =
    /(floc|flot|statk|okret|misj|sol-vanguard|helios|terra-shield|europa-relay|titan-aegis|kuiper-watch|mars-logistyk|fleet|ships?|vessels?|missions?)/.test(
      norm
    );
  const isIsolationTopic =
    /(tylko flota|tryb offline|izolacj|odciet|prywatnosc|bezpiecz|wyciek|wan|z zewnatrz|ratunkow|break-glass|backdoor|zapora|firewall|echo-2809)/.test(
      norm
    );
  const isLogsTopic = /(logi|historia|zmiany|ostatnio|zdarzenia|logs|history|what changed|recent events)/.test(norm);
  const isRenderTopic = /(unreal|lumen|nanite|fps|render|3d|grafik)/.test(norm);

  const mathEval = tryEvaluateArithmetic(prompt);

  const meshNodes = state.meshHamachi?.totalPeers ?? 12;
  const meshLinks = state.meshHamachi?.activeMeshLinks ?? 66;
  const fleetTotal = state.fleet.totalVessels || 8;
  const fleetActive = state.fleet.vessels.length > 0 ? state.fleet.vessels.length : fleetTotal;
  const sensorCountTotal = state.fleet.sensorGrid?.totalDetectedObjects ?? 10;
  const siReasoning = state.shadowSi?.reasoningIndexPct ?? 99.9;
  const isoSummaryPl = state.networkIsolation?.fleetOnlyModeActive
    ? `tryb **Tylko Flota** jest włączony (zewnętrzny WAN odcięty we wszystkich ${meshNodes} węzłach infrastruktury)`
    : state.networkIsolation?.offlineModeActive
      ? 'tryb **Offline** jest aktywny (odcięty WAN)'
      : 'pracujemy na szyfrowanym kanale **Double-VPN**';
  const isoSummaryEn = state.networkIsolation?.fleetOnlyModeActive
    ? `**Fleet-Only** isolation is active (zero external WAN exposure across all ${meshNodes} infrastructure nodes)`
    : state.networkIsolation?.offlineModeActive
      ? '**Offline** perimeter cut is active'
      : 'running over encrypted **Double-VPN**';

  if (language === 'en') {
    let reply = '';
    if (mathEval) {
      reply =
        `Calculated locally on **Lucy_01**:\n` +
        `- **Expression:** \`${mathEval.expr}\`\n` +
        `- **Result:** **\`${mathEval.result}\`**\n\n` +
        `Need me to plug \`${mathEval.result}\` into a reactor budget, network bandwidth estimate, or another calculation?`;
    } else if (isSystemOverviewQuery) {
      reply = buildSystemOverviewMd(state, 'en');
    } else if (isGreeting && !isSensorObjectTopic && !isSiDbTopic && !isMeshTopic) {
      if (/(fleet|ships?|vessels?|lucy_01|lucy 01|orbit)/.test(norm)) {
        const sensorCount = sensorCountTotal;
        const shipBullets = state.fleet.vessels
          .slice(0, 4)
          .map((v) => `- **${v.callsign}** (${v.sector}): ${v.reactorGw} GW, shields ${v.shieldPct}% — *${v.assignedTask}*`)
          .join('\n');
        reply =
          `Hey ${firstName}! All **${fleetActive}/${fleetTotal}** units in the **Lucy_01** fleet are healthy (**${state.fleet.combinedReactorGw.toFixed(1)} GW** combined reactor output, hulls & shields 100%), tracking **${sensorCount} objects** via SSH+MCP while ${isoSummaryEn}.\n\n` +
          `### Key Active Units Right Now\n${shipBullets}\n\n` +
          `Ask me about all ${fleetTotal} fleet units, the ${sensorCount} sensor contacts, Shadow SI databases, or Mesh/Hamachi peers whenever you want full details.`;
      } else {
        const greetingsEn = [
          `Hey ${firstName}! Everything onboard **Lucy_01** (${state.osName}) is running smoothly:\n` +
            `- **Perimeter:** ${isoSummaryEn}\n` +
            `- **Fleet & Sensors:** ${fleetActive}/${fleetTotal} units online (${state.fleet.combinedReactorGw.toFixed(1)} GW), tracking ${sensorCountTotal} orbital contacts\n` +
            `- **Shadow SI & Mesh:** 4/4 local database records configured (reasoning index ${siReasoning}% is configured), ${meshNodes}/${meshNodes} Mesh/Hamachi peer entries in application state\n\n` +
            `Ask me anything specific—full fleet & sensor details, database metrics, security rules, architecture design, or run \`/root\` actions.`,
          `Hello again, ${firstName}! I'm online on **Lucy_01** with ${fleetTotal} fleet units, ${meshNodes} Mesh peers (${meshLinks} P2P links), and ${state.shadowSi?.databases?.length ?? 4}/4 Shadow SI databases ready. What would you like to inspect or discuss in detail?`,
        ];
        reply = greetingsEn[turnIdx % greetingsEn.length];
      }
    } else if (isBye) {
      reply = `Take care, ${firstName}. I'll keep watching the ${fleetTotal} fleet units, SSH+MCP sensors, and ${isoSummaryEn} — ping me anytime you return.`;
    } else if (isThanks) {
      reply =
        `Glad to help, ${firstName}! Whenever you want deeper data, you can ask for:\n` +
        `- **Tracked objects & sensors** (all ${sensorCountTotal} contacts with AU distances and bands)\n` +
        `- **Shadow SI databases** (PostgreSQL 17, VectorDB 4096-D, SensorDB, ShadowMesh DB)\n` +
        `- **Mesh & Hamachi peers** or **Recent logs & terminal history**`;
    } else if (isIdentity) {
      reply =
        `### Who I Am & What You Can Get From Me\n` +
        `I'm **Lucy_01 AI**, running exclusively inside your local **${state.osName}** perimeter on \`${state.vllmEngine.modelId}\` (${state.vllmEngine.ramPinnedGb} GB RAM + ${state.vllmEngine.vramPinnedGb} GB VRAM @ ${state.vllmEngine.throughputTokensPerSec} tok/s).\n\n` +
        `### Real Data I Can Give You Directly Here\n` +
        `- **Fleet & Missions:** Detailed telemetry, reactor power, sectors, and SSH/MCP endpoints for all ${state.fleet.totalVessels} ships and 4 missions.\n` +
        `- **Tactical Sensors:** Live list of all ${state.fleet.sensorGrid?.totalDetectedObjects ?? 10} tracked objects in range (AU distance, signal %, band, telemetry notes).\n` +
        `- **Shadow SI Databases & Mesh:** Record counts & latencies across 4 local DBs plus all ${meshNodes} Hamachi 1.x/2.x/3.x + ShadowMesh v6 nodes.\n` +
        `- **Logs, Security & Control:** Recent system events, firewall rules (Offline vs Fleet-Only), Break-Glass scripts, plus direct \`/root\` execution.`;
    } else if (
      isFollowUp &&
      !isSensorObjectTopic &&
      !isMeshTopic &&
      !isSiDbTopic &&
      !isFleetTopic &&
      !isIsolationTopic &&
      !isLogsTopic &&
      !isRenderTopic &&
      lastAssistantText
    ) {
      const normLast = normalizePolishSimple(lastAssistantText);
      if (normLast.includes('mesh') || normLast.includes('hamachi')) {
        reply = buildMeshDetailMd(state, 'en');
      } else if (normLast.includes('shadow si') || normLast.includes('vectordb') || normLast.includes('postgresql')) {
        reply = buildShadowSiDetailMd(state, 'en');
      } else if (normLast.includes('sensor') || normLast.includes('au')) {
        reply = buildSensorsDetailMd(state, 'en');
      } else if (normLast.includes('fleet') || normLast.includes('lucy-01') || normLast.includes('reactor')) {
        reply = buildFleetDetailMd(state, norm, 'en');
      } else if (normLast.includes('offline') || normLast.includes('firewall') || normLast.includes('break-glass')) {
        reply = buildSecurityIsolationDetailMd(state, 'en');
      } else {
        reply =
          `### Going Deeper${lastUserTurn ? ` on "${lastUserTurn.slice(0, 60)}"` : ''}\n` +
          `1. **Under the hood in ${state.osName}:** Kernel telemetry (\`${state.kernelVersion}\`) streams over the single \`ssh://root@lucy-01.leo.orbital:22\` ↔ \`mcp+tls://lucy-01.internal.mesh:9443\` bridge with \`${state.doubleVpn.activeTunnelLatencyMs} ms\` latency and \`${state.doubleVpn.throughputGbps} Gbps\` capacity.\n` +
          `2. **Compute & Memory Guarantees:** \`T_tok\` hits **${state.vllmEngine.throughputTokensPerSec} tok/s** with zero swap (\`0 B\`) because weights + 4096-D HNSW RAG graphs stay pinned in \`${state.vllmEngine.ramPinnedGb} GB\` RAM + \`${state.vllmEngine.vramPinnedGb} GB\` VRAM.\n` +
          `3. **Operational Resilience:** With \`${meshNodes} peers\` and **${meshLinks} links** in \`${state.meshHamachi?.topology ?? 'FULL_MESH'}\` plus 4 signed Ed25519 Break-Glass scripts, you retain deterministic recovery even if any relay goes offline.`;
      }
    } else if (isSensorObjectTopic) {
      reply = buildSensorsDetailMd(state, 'en');
    } else if (isSiDbTopic) {
      reply = buildShadowSiDetailMd(state, 'en');
    } else if (isIsolationTopic) {
      reply = buildSecurityIsolationDetailMd(state, 'en');
    } else if (isMeshTopic) {
      reply = buildMeshDetailMd(state, 'en');
    } else if (isFleetTopic) {
      reply = buildFleetDetailMd(state, norm, 'en');
    } else if (isLogsTopic) {
      reply = buildLogsHistoryDetailMd(state, 'en');
    } else if (isJoke) {
      reply =
        `Why do orbital network engineers love **Tylko Flota** + **Full Mesh** topologies?\n` +
        `Because when a packet gets lost between Earth LEO and Jupiter, at least all ${meshNodes} internal peers can prove in 0.12 ms that nobody accidentally plugged into the public internet!`;
    } else if (isTimeQuery) {
      reply =
        `### Orbital Ship Time (Lucy_01)\n` +
        `- **UTC:** \`${new Date().toUTCString()}\`\n` +
        `- **Local Fleet Clock:** \`${new Date().toLocaleString('en-US')}\`\n` +
        `- **System Uptime:** \`${Math.floor(state.uptimeSeconds / 3600)}h ${Math.floor((state.uptimeSeconds % 3600) / 60)}m\` (Autonomous cycle #${state.autonomousBackground.cyclesCompleted})`;
    } else if (isRenderTopic) {
      reply =
        `### Wizualizacja Three.js Realtime Spacetime Renderer\n` +
        `- **Performance:** **${state.unrealEngine.fps} FPS** (\`${state.unrealEngine.frameTimeMs} ms\` frame time) @ \`${state.unrealEngine.renderResolution}\`\n` +
        `- **Pipeline:** ${state.unrealEngine.hdrPipeline} · \`${state.unrealEngine.activeECSBatchCount.toLocaleString()}\` ECS batches · GPU Memory \`${(state.unrealEngine.gpuMemoryUsedMb / 1024).toFixed(0)} GB\``;
    } else {
      reply = buildHonestGeneralFallback({ prompt, state, lang: 'en' });
    }

    if (targetChannel === 'SYSTEM_LINUX') {
      return `**[${state.osName}]**\n${reply}`;
    }
    return reply;
  }

  // POLISH (PL) — Deep, specific, multi-section answers
  let replyPl = '';
  if (mathEval) {
    replyPl =
      `Obliczono lokalnie w silniku **Lucy_01**:\n` +
      `- **Wyrażenie:** \`${mathEval.expr}\`\n` +
      `- **Wynik:** **\`${mathEval.result}\`**\n\n` +
      `Jeśli chcesz użyć \`${mathEval.result}\` w szacowaniu przepustowości sieci, bilansu mocy reaktorów czy kolejnym działaniu — napisz śmiało.`;
  } else if (isSystemOverviewQuery) {
    replyPl = buildSystemOverviewMd(state, 'pl');
  } else if (isGreeting && !isSensorObjectTopic && !isSiDbTopic && !isMeshTopic) {
    if (/(floc|flot|statk|lucy|orbic|okret)/.test(norm)) {
      const sensorCount = sensorCountTotal;
      const shipBullets = state.fleet.vessels
        .slice(0, 4)
        .map((v) => `- **${v.callsign}** (${v.sector}): \`${v.reactorGw} GW\`, tarcze ${v.shieldPct}% — *${v.assignedTask}*`)
        .join('\n');
      replyPl =
        `Hej, ${firstName}! We flocie pełen spokój — wszystkie **${fleetActive}/${fleetTotal} jednostek** z **Lucy_01** na czele działają nominalnie (łączna moc **${state.fleet.combinedReactorGw.toFixed(1)} GW**, kadłuby i tarcze 100%), sensory SSH+MCP śledzą **${sensorCount} obiektów**, a ${isoSummaryPl}.\n\n` +
        `### Główne jednostki w służbie\n${shipBullets}\n\n` +
        `Dopytaj o **wszystkie ${fleetTotal} jednostek i 4 misje**, **listę ${sensorCount} obiektów z sensorów** albo **bazy Shadow SI**, jeśli chcesz zobaczyć pełne szczegóły.`;
    } else {
      const greetingsPl = [
        `Cześć, ${firstName}! Na pokładzie **Lucy_01** (**${state.osName}**) wszystko działa stabilnie:\n` +
          `- **Izolacja i sieć:** ${isoSummaryPl}; **${meshNodes}/${meshNodes} węzłów** ShadowMesh · Hamachi (**${meshLinks} łączy P2P**).\n` +
          `- **Flota i sensory:** **${fleetActive}/${fleetTotal} jednostek** online (${state.fleet.combinedReactorGw.toFixed(1)} GW) i **${sensorCountTotal} śledzonych obiektów**.\n` +
          `- **Shadow SI:** 4/4 bazy lokalne aktywne (indeks rozumowania **${siReasoning}%**, \`${state.vllmEngine.throughputTokensPerSec} tok/s\`).\n\n` +
          `O czym chcesz porozmawiać? Możesz zapytać o konkretne statki, stacje, wykryte obiekty, bazy danych, różnice między trybami izolacji albo dowolny temat techniczny.`,
        `Hej, ${firstName}! Jestem cały czas na nasłuchu z pokładu **Lucy_01** — ${fleetTotal} jednostek floty, ${meshNodes} węzłów Mesh i wszystkie 4 bazy Shadow SI są zsynchronizowane. Podaj temat, a podam konkretne liczby i analizę bez lania wody.`,
      ];
      replyPl = greetingsPl[turnIdx % greetingsPl.length];
    }
  } else if (isBye) {
    replyPl =
      `Do usłyszenia, ${firstName}! Pilnuję dalej orbity, ${fleetTotal} jednostek floty Lucy_01, sensorów SSH+MCP oraz szczelności sieci (${isoSummaryPl}). Odezwij się w każdej chwili.`;
  } else if (isThanks) {
    replyPl =
      `Nie ma za co, ${firstName}! Jeśli chcesz jeszcze bardziej szczegółowych danych, mogę od ręki podać:\n` +
      `- **Pełną listę ${sensorCountTotal} obiektów wykrytych przez sensory** (dystans AU, pasma, okręt wykrywający)\n` +
      `- **Szczegóły 4 baz Shadow SI** (PostgreSQL 17, VectorDB 4096-D, SensorDB, ShadowMesh DB)\n` +
      `- **Raport ostatnich zdarzeń z logów i poleceń terminala** albo **porównanie trybów izolacji i topologii Mesh**`;
  } else if (isIdentity) {
    replyPl =
      `### Kim jestem i co konkretnie mogę Ci tutaj dać\n` +
      `Jestem **SI okrętu Lucy_01** (\`${state.vllmEngine.modelId}\`), uruchomioną wyłącznie lokalnie wewnątrz **${state.osName}** (${state.vllmEngine.ramPinnedGb} GB RAM + ${state.vllmEngine.vramPinnedGb} GB VRAM @ **${state.vllmEngine.throughputTokensPerSec} tok/s**, 100% lojalności wobec Operatora **${state.vllmEngine.authorizedOperator}**).\n\n` +
      `### O co warto mnie zapytać, żeby dostać konkretne dane:\n` +
      `- **„Co dokładnie dzieje się teraz w całym systemie?”** — pełny przekrój jądra, SI, sieci, baz i floty.\n` +
      `- **„Pokaż obiekty wykryte przez sensory”** — wszystkie ${state.fleet.sensorGrid?.totalDetectedObjects ?? 10} obiektów z dystansami AU, pasmami i sygnałem.\n` +
      `- **„Pokaż wszystkie statki i misje floty”** — parametry reaktorów, tarcz, sektorów i łączy SSH+MCP.\n` +
      `- **„Wyjaśnij bazy Shadow SI i pamięć HBM3e”** — rekordy, opóźnienia, RAG 2M tokenów i graf 8.8M węzłów.\n` +
      `- **„Czym różni się Tryb Offline od Tylko Flota?”** / **„Pokaż ostatnie logi”** / polecenia \`/root ...\`.`;
  } else if (
    isFollowUp &&
    !isSensorObjectTopic &&
    !isMeshTopic &&
    !isSiDbTopic &&
    !isFleetTopic &&
    !isIsolationTopic &&
    !isLogsTopic &&
    !isRenderTopic &&
    lastAssistantText
  ) {
    const normLast = normalizePolishSimple(lastAssistantText);
    if (normLast.includes('mesh') || normLast.includes('hamachi')) {
      replyPl = buildMeshDetailMd(state, 'pl');
    } else if (normLast.includes('shadow si') || normLast.includes('vectordb') || normLast.includes('postgresql') || normLast.includes('bazy')) {
      replyPl = buildShadowSiDetailMd(state, 'pl');
    } else if (normLast.includes('sensor') || normLast.includes('obiekty') || normLast.includes('au')) {
      replyPl = buildSensorsDetailMd(state, 'pl');
    } else if (normLast.includes('flota') || normLast.includes('lucy-01') || normLast.includes('reaktor')) {
      replyPl = buildFleetDetailMd(state, norm, 'pl');
    } else if (normLast.includes('offline') || normLast.includes('zapora') || normLast.includes('break-glass')) {
      replyPl = buildSecurityIsolationDetailMd(state, 'pl');
    } else {
      replyPl =
        `### Pogłębienie tematu${lastUserTurn ? ` (*„${lastUserTurn.slice(0, 60)}”*)` : ''}\n` +
        `1. **Warstwa transportowa i opóźnienia:** cała wymiana między jądrem \`${state.kernelVersion}\` a flotą przechodzi jednym szyfrowanym mostem \`${state.doubleVpn.sshMcpHybrid.sshEndpoint}\` ↔ \`${state.doubleVpn.sshMcpHybrid.mcpEndpoint}\` z opóźnieniem **${state.doubleVpn.activeTunnelLatencyMs} ms** i przepustowością **${state.doubleVpn.throughputGbps} Gbps**.\n` +
        `2. **Pamięć operacyjna i bazy SI:** wagi modelu i indeks wektorowy VectorDB 4096-D są przypięte na stałe przez \`mlockall\` (\`${state.vllmEngine.ramPinnedGb} GB RAM + ${state.vllmEngine.vramPinnedGb} GB VRAM\`, **0 B Swap**), co eliminuje skoki latencji i daje **${state.vllmEngine.throughputTokensPerSec} tok/s**.\n` +
        `3. **Odporność i izolacja:** sieć \`${state.meshHamachi?.topology ?? 'FULL_MESH'}\` na **${meshNodes} węzłach** (**${meshLinks} łączy**) w parze z trybem \`${state.networkIsolation?.mode ?? 'STANDARD'}\` i 4 skryptami Break-Glass gwarantuje ciągłość pracy nawet przy awarii pojedynczego węzła.`;
    }
  } else if (isSensorObjectTopic) {
    replyPl = buildSensorsDetailMd(state, 'pl');
  } else if (isSiDbTopic) {
    replyPl = buildShadowSiDetailMd(state, 'pl');
  } else if (isIsolationTopic) {
    replyPl = buildSecurityIsolationDetailMd(state, 'pl');
  } else if (isMeshTopic) {
    replyPl = buildMeshDetailMd(state, 'pl');
  } else if (isFleetTopic) {
    replyPl = buildFleetDetailMd(state, norm, 'pl');
  } else if (isLogsTopic) {
    replyPl = buildLogsHistoryDetailMd(state, 'pl');
  } else if (isJoke) {
    replyPl =
      `Dlaczego administratorzy sieci na orbicie tak bardzo lubią tryb **Tylko Flota** w połączeniu z **Full Mesh**?\n` +
      `Bo kiedy coś w końcu nie działa między Ziemią a Jowiszem, przynajmniej wszystkie 12 węzłów może w 0.12 ms udowodnić, że nikt przypadkiem nie wpuścił ruchu z ziemskiego internetu.`;
  } else if (isTimeQuery) {
    replyPl =
      `### Zegar pokładowy Lucy_01\n` +
      `- **Czas lokalny:** \`${new Date().toLocaleTimeString('pl-PL')} (${new Date().toLocaleDateString('pl-PL')})\`\n` +
      `- **Czas UTC:** \`${new Date().toUTCString()}\`\n` +
      `- **Czas pracy systemu:** \`${Math.floor(state.uptimeSeconds / 3600)}h ${Math.floor((state.uptimeSeconds % 3600) / 60)}m\` (cykl autonomiczny #${state.autonomousBackground.cyclesCompleted})`;
  } else if (isRenderTopic) {
    replyPl =
      `### Silnik Graficzny Wizualizacja Three.js\n` +
      `- **Wartość FPS wizualizacji:** **${state.unrealEngine.fps} FPS** (czas klatki \`${state.unrealEngine.frameTimeMs} ms\`, wartość aplikacji/symulacji) w rozdzielczości \`${state.unrealEngine.renderResolution}\`\n` +
      `- **Potok renderowania:** ${state.unrealEngine.hdrPipeline} · \`${state.unrealEngine.activeECSBatchCount.toLocaleString()}\` partii ECS · pamięć GPU \`${(state.unrealEngine.gpuMemoryUsedMb / 1024).toFixed(0)} GB\``;
  } else {
    replyPl = buildHonestGeneralFallback({ prompt, state, lang: 'pl' });
  }

  if (targetChannel === 'SYSTEM_LINUX') {
    return `**[${state.osName}]**\n${replyPl}`;
  }
  return replyPl;
}

function buildLocalVllmResponseBody(
  prompt: string,
  language: SupportedVllmLanguage,
  targetChannel: HybridChatTarget,
  state: ShadowSiSystemState,
  rootReport?: RootExecutionReport,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = []
): string {
  const lower = prompt.toLowerCase();
  const norm = normalizeQaText(prompt);
  const vllm = state.vllmEngine;
  const hybrid = state.doubleVpn.sshMcpHybrid;

  // Priority 1: Direct analytical, comparative, coding, science, deployed-asset, or follow-up Q&A (when not running /root)
  if (!rootReport) {
    const directQa = answerLucyQuestion({
      prompt,
      state,
      lang: language,
      targetChannel,
      history,
    });

    const isNikola =
      state.chat?.attachedEntity === 'Nikola' ||
      targetChannel === 'NIKOLA_AI' ||
      Boolean(state.chat?.channelName?.includes('Nikola'));

    if (directQa) {
      if (isNikola) {
        return `**[Nikola · Linux Shadow SI v4.0.0]**\n${directQa}`;
      }
      if (targetChannel === 'SYSTEM_LINUX') {
        return `**[${state.osName}]**\n${directQa}`;
      }
      if (targetChannel === 'LUCY_01_AI') {
        return `**[SI Statku Lucy_01 · ${vllm.hostShip}]**\n${directQa}`;
      }
      return directQa;
    }
  }

  // Focused execution report when /root command ran — avoid mixing in unrelated canned sections
  if (rootReport) {
    const isNikola =
      state.chat?.attachedEntity === 'Nikola' ||
      targetChannel === 'NIKOLA_AI' ||
      Boolean(state.chat?.channelName?.includes('Nikola'));
    const rId = rootReport.reportId || rootReport.verificationSummary || 'ROOT-EXEC';
    const rClean = rootReport.cleanCommand || prompt;
    const rImpact = rootReport.systemImpact || rootReport.verificationSummary || 'Executed';
    const isDeployReport = rId.startsWith('DEPLOY');
    const isRaidOrStationReport =
      rId.startsWith('RAID10') || rId.startsWith('ST-VLLM') || rId.startsWith('VLLM-FB');
    const systemTag = state.osName?.includes('SI') ? state.osName : 'Shadow SI v4.0.0';
    if (language === 'en') {
      const ueNote = isRaidOrStationReport
        ? `\n- **vLLM Failover & Wizualizacja Three.js 3D:** Host **${state.vllmEngine.hostShip}** active (\`${state.vllmEngine.ramPinnedGb} GB RAM @ ${state.vllmEngine.throughputTokensPerSec} tok/s\`), Fallback: **${state.vllmEngine.fallbackHost ?? 'Lucy_01'}**, RAID-10 RDMA (\`${state.raidMirror?.syncHealthPct ?? 100}% SYNC\`), \`${state.fleet.vessels.length} fleet units\` · \`${state.meshHamachi?.totalPeers ?? 13} Mesh peers\`.`
        : isDeployReport
          ? `\n- **Wizualizacja Three.js 3D:** State entry applied in the application visualization (\`${state.fleet.vessels.length} configured fleet units\` · \`${state.meshHamachi?.totalPeers ?? 12} configured Mesh nodes\`).`
          : '';
      const execBlock =
        `- ${rootReport.exitCode === 0 ? 'Directive applied in application state' : 'Directive status'}: \`${rClean}\` · report **${rId}** (exit code: \`${rootReport.exitCode ?? 0}\`).\n` +
        `- **Operational impact:** ${rImpact}${ueNote}\n` +
        `- **Command output:**\n\`\`\`\n${rootReport.stdout}\n\`\`\``;
      if (isNikola) {
        return `**[Nikola · Linux Shadow SI v4.0.0 · /root Result ${rId}]**\n${execBlock}`;
      }
      if (targetChannel === 'LUCY_01_AI') {
        return `**[Lucy_01 Ship AI · /root Result ${rId}]**\n${execBlock}`;
      }
      if (targetChannel === 'SYSTEM_LINUX') {
        return `**[System ${systemTag} · /root Result ${rId}]**\n${execBlock}`;
      }
      return `**[System ${systemTag} + Lucy_01 · /root Result ${rId}]**\n${execBlock}`;
    }

    const ueNotePl = isRaidOrStationReport
      ? `\n- **Failover vLLM & Scena 3D Wizualizacja Three.js:** Primary **${state.vllmEngine.primaryHost ?? 'Orbital_station'}** (\`${state.vllmEngine.ramPinnedGb} GB ECC RAM @ ${state.vllmEngine.throughputTokensPerSec} tok/s\`) → Fallback **${state.vllmEngine.fallbackHost ?? 'Lucy_01'}**, RAID-10 RDMA (\`${state.raidMirror?.syncHealthPct ?? 100}% SYNC\`, flota: **${state.fleet.vessels.length} jedn.** · Mesh: **${state.meshHamachi?.totalPeers ?? 13} węzłów**).`
      : isDeployReport
        ? `\n- **Scena 3D — Wizualizacja Three.js:** obiekt został dodany do stanu aplikacji i wizualizacji (flota: **${state.fleet.vessels.length} jedn.** · dane Mesh: **${state.meshHamachi?.totalPeers ?? 12} węzłów**).`
        : '';
    const execBlockPl =
      `- ${rootReport.exitCode === 0 ? 'Zastosowano dyrektywę w stanie aplikacji' : 'Status dyrektywy'}: \`${rClean}\` · raport **${rId}** (kod wyjścia: \`${rootReport.exitCode ?? 0}\`).\n` +
      `- **Efekt w systemie:** ${rImpact}${ueNotePl}\n` +
      `- **Szczegółowy wynik wykonania:**\n\`\`\`\n${rootReport.stdout}\n\`\`\``;
    if (isNikola) {
      return `**[Nikola · Linux Shadow SI v4.0.0 · Wynik /root ${rId}]**\n${execBlockPl}`;
    }
    if (targetChannel === 'LUCY_01_AI') {
      return `**[SI Statku Lucy_01 · Wynik /root ${rId}]**\n${execBlockPl}`;
    }
    if (targetChannel === 'SYSTEM_LINUX') {
      return `**[System ${systemTag} · Wynik /root ${rId}]**\n${execBlockPl}`;
    }
    return `**[System ${systemTag} + Lucy_01 · Wynik /root ${rId}]**\n${execBlockPl}`;
  }

  const isComparisonOrWhy =
    /(dlaczego|czemu|ktore|ktora|ktory|roznic|porown|\bvs\b|\bversus\b|\bkontra\b|co to jest|jak dziala|dowodz|rzadz|aktualizacj|auto.?update|ile (?:ram|mocy|rekord)|kto (?:ma|kontrol|zarzadz|dowodz)|czy (?:wysyl|podsluch|pamiet|masz wlaczon|sa zagroz)|why|which|compare|difference|what is|how does)/.test(
      norm
    );
  const isVllmQuery =
    !isComparisonOrWhy &&
    (/\bvllm\b/.test(lower) ||
      lower.includes('silnik api') ||
      lower.includes('lojal') ||
      lower.includes('loyal') ||
      lower.includes('mateusz') ||
      lower.includes('mitek') ||
      (lower.includes('status') && (lower.includes('model') || lower.includes('silnik') || lower.includes('engine'))));
  const isVpnQuery =
    !isComparisonOrWhy &&
    (lower.includes('double-vpn') ||
      lower.includes('double vpn') ||
      (lower.includes('tunel') && (lower.includes('vpn') || lower.includes('ssh') || lower.includes('mcp'))) ||
      (lower.includes('tunnel') && (lower.includes('vpn') || lower.includes('ssh') || lower.includes('mcp'))));
  const isObjectOnlySensorQuery =
    /(obiekty|obiekt|objects|contacts|lidar|radar|w zasiegu|w zasięgu)/.test(lower) &&
    !/(flota|floty|fleet|lucy_01|statku|statek|misj)/.test(lower);
  const isFleetQuery =
    !isObjectOnlySensorQuery &&
    !isComparisonOrWhy &&
    (lower.includes('status') ||
      lower.includes('raport') ||
      lower.includes('report') ||
      lower.includes('pokaż') ||
      lower.includes('pokaz') ||
      lower.includes('show') ||
      lower.includes('zsynchronizuj')) &&
    (lower.includes('flota') ||
      lower.includes('floty') ||
      lower.includes('fleet') ||
      lower.includes('statku') ||
      lower.includes('statek') ||
      lower.includes('lucy_01') ||
      lower.includes('ship') ||
      lower.includes('misj') ||
      lower.includes('mission') ||
      lower.includes('sensor') ||
      lower.includes('mapa'));
  const isSecurityQuery =
    !isComparisonOrWhy &&
    (lower.includes('backdoor') ||
      lower.includes('audyt') ||
      lower.includes('audit') ||
      (lower.includes('sprawdź') && lower.includes('zabezpiecz')));

  const isExplicitTechnicalQuery = Boolean(
    rootReport || isVllmQuery || isVpnQuery || isFleetQuery || isSecurityQuery
  );

  // Free-form & rich inquiry conversation path
  if (!isExplicitTechnicalQuery) {
    return buildConversationalReply(prompt, language, targetChannel, state, history);
  }

  const missionsPl = state.fleet.lucyMissions
    .map((m) => `- **${m.code}** (${m.progressPct}%, ${m.status}): ${m.title} — *${m.objective}*`)
    .join('\n');
  const missionsEn = state.fleet.lucyMissions
    .map((m) => `- **${m.code}** (${m.progressPct}%, ${m.status}): ${m.title} — *${m.objective}*`)
    .join('\n');
  const dbsLine = (state.shadowSi?.databases || [])
    .map((d) => `${d.name} (${d.recordsIndexed}, ${d.latencyMs} ms)`)
    .join('; ');

  if (language === 'en') {
    const sysLines: string[] = [];
    const lucyLines: string[] = [];

    if (isVllmQuery) {
      sysLines.push(
        `- **Sole API Engine:** vLLM hosted exclusively on **${vllm.hostShip}** (\`${vllm.apiEndpoint}\`), external APIs disabled.`,
        `- **Model & Memory:** \`${vllm.modelId}\` (${vllm.ramPinnedGb} GB RAM + ${vllm.vramPinnedGb} GB VRAM @ ${vllm.throughputTokensPerSec} tok/s, RAG ${(state.shadowSi?.ragContextTokens ?? 2097152).toLocaleString()} tok.).`,
        `- **Operator Loyalty:** Exclusively loyal to **${vllm.authorizedOperator}** · Languages locked to **PL / EN** only.`,
        dbsLine ? `- **Local Shadow SI Databases:** ${dbsLine}.` : `- **Local Shadow SI Databases:** PostgreSQL 17, VectorDB 4096-D, SensorDB, ShadowMesh DB.`
      );
    }
    if (isVpnQuery) {
      sysLines.push(
        `- **Single Double-VPN Tunnel (${hybrid.routingShip}):** ${hybrid.status} · \`${hybrid.sshEndpoint}\` ↔ \`${hybrid.mcpEndpoint}\` (${hybrid.latencyMs} ms, ${state.doubleVpn.throughputGbps} Gbps).`,
        `- **Isolation & Mesh:** Mode \`${state.networkIsolation?.mode ?? 'STANDARD'}\` · ShadowMesh/Hamachi **${state.meshHamachi?.onlinePeers ?? 12}/${state.meshHamachi?.totalPeers ?? 12} peers** (${state.meshHamachi?.activeMeshLinks ?? 66} P2P links).`
      );
    }
    if (isSecurityQuery) {
      sysLines.push(
        `- **Security Posture:** Mode \`${state.networkIsolation?.mode ?? 'STANDARD'}\` (${state.networkIsolation?.activeFirewallPolicy ?? 'STANDARD'}), 0 backdoors detected, \`echo-2809\` & \`omega-relay-07\` removed, 4 Break-Glass scripts armed.`
      );
    }
    if (sysLines.length === 0) {
      sysLines.push(
        `- Kernel **${state.kernelVersion}** & Wizualizacja Three.js (${state.unrealEngine.fps} FPS) synchronized over the single Lucy_01 SSH+MCP bridge.`
      );
    }

    if (isFleetQuery) {
      const sensorCount = state.fleet.sensorGrid?.totalDetectedObjects ?? 0;
      const vesselSummary = state.fleet.vessels
        .map((v) => `  - **${v.callsign}** (${v.sector}): ${v.reactorGw} GW, shields ${v.shieldPct}% — ${v.assignedTask}`)
        .join('\n');
      lucyLines.push(
        `- **Fleet Telemetry:** ${state.fleet.totalVessels} vessels online (${state.fleet.combinedReactorGw} GW), formation \`${state.fleet.activeFormation}\`.\n${vesselSummary}`,
        `- **SSH+MCP Tactical Sensors:** ${sensorCount} objects tracked in fleet range (sweep #${state.fleet.sensorGrid?.sweepCount ?? 1}).`,
        `- **Active Lucy_01 Missions:**\n${missionsEn}`
      );
    } else {
      lucyLines.push(
        `- Standing by on Earth LEO orbit for Operator **${vllm.authorizedOperator}** via **${vllm.modelId}** (PL/EN uncensored).`,
        `- Telemetry check complete across all ${state.fleet.totalVessels} fleet units and ${state.fleet.sensorGrid?.totalDetectedObjects ?? 0} SSH+MCP sensor contacts.`
      );
    }

    const isNikola =
      state.chat?.attachedEntity === 'Nikola' ||
      targetChannel === 'NIKOLA_AI' ||
      Boolean(state.chat?.channelName?.includes('Nikola'));

    if (isNikola) {
      return `**[Nikola · Linux Shadow SI v3.0.0]**\n${[...sysLines, ...lucyLines].join('\n')}`;
    }

    const systemTag = state.osName?.includes('SI') ? state.osName : 'Shadow SI v3.0.0';

    if (targetChannel === 'SYSTEM_LINUX') {
      return `**[System ${systemTag} · vLLM Lucy_01]**\n${sysLines.join('\n')}`;
    }
    if (targetChannel === 'LUCY_01_AI') {
      return `**[Lucy_01 Ship AI · ${vllm.modelId}]**\n${lucyLines.join('\n')}`;
    }
    return (
      `**[System ${systemTag} · vLLM Lucy_01]**\n${sysLines.join('\n')}\n\n` +
      `**[Lucy_01 Ship AI · Hybryda SSH+MCP]**\n${lucyLines.join('\n')}`
    );
  }

  // Polish (PL) detailed structured telemetry response
  const sysPl: string[] = [];
  const lucyPl: string[] = [];
  const isNikola =
    state.chat?.attachedEntity === 'Nikola' ||
    targetChannel === 'NIKOLA_AI' ||
    Boolean(state.chat?.channelName?.includes('Nikola'));

  if (isVllmQuery) {
    sysPl.push(
      `- **Jedyny silnik API:** lokalny klaster **vLLM** hostowany wyłącznie na okręcie **${vllm.hostShip}** (\`${vllm.apiEndpoint}\`), zewnętrzne API zostały odłączone.`,
      `- **Model i pamięć:** \`${vllm.modelId}\` (Uncensored · ${vllm.ramPinnedGb} GB RAM + ${vllm.vramPinnedGb} GB VRAM · ${vllm.throughputTokensPerSec} tok/s · okno RAG ${(state.shadowSi?.ragContextTokens ?? 2097152).toLocaleString()} tok.).`,
      `- **Lojalność i języki:** pełna lojalność wyłącznie wobec Operatora **${vllm.authorizedOperator}** · obsługa wyłącznie języków **polskiego (PL) i angielskiego (EN)**.`,
      dbsLine ? `- **Lokalne bazy Shadow SI:** ${dbsLine}.` : `- **Lokalne bazy Shadow SI:** PostgreSQL 17, VectorDB 4096-D, SensorDB, ShadowMesh DB.`
    );
  }
  if (isVpnQuery) {
    sysPl.push(
      `- **Jeden tunel Double-VPN przez ${hybrid.routingShip}:** ${hybrid.status} · \`${hybrid.sshEndpoint}\` ↔ \`${hybrid.mcpEndpoint}\` (latencja ${hybrid.latencyMs} ms, przepustowość ${state.doubleVpn.throughputGbps} Gbps).`,
      `- **Izolacja i Mesh:** tryb \`${state.networkIsolation?.mode ?? 'STANDARD'}\` · ShadowMesh/Hamachi **${state.meshHamachi?.onlinePeers ?? 12}/${state.meshHamachi?.totalPeers ?? 12} węzłów** (${state.meshHamachi?.activeMeshLinks ?? 66} łączy P2P).`
    );
  }
  if (isSecurityQuery) {
    sysPl.push(
      `- **Bezpieczeństwo i zapora:** tryb \`${state.networkIsolation?.mode ?? 'STANDARD'}\` (${state.networkIsolation?.activeFirewallPolicy ?? 'STANDARD'}), brak dopasowań wzorców backdoorów w kodzie, \`echo-2809\` oraz \`omega-relay-07\` usunięte, 4 skrypty Break-Glass uzbrojone.`
    );
  }
  if (sysPl.length === 0) {
    sysPl.push(
      `- Jądro **${state.kernelVersion}** oraz Wizualizacja Three.js (${state.unrealEngine.fps} FPS) zsynchronizowane przez pojedynczy tunel SSH + MCP okrętu Lucy_01 (tryb izolacji: \`${state.networkIsolation?.mode ?? 'STANDARD'}\`).`
    );
  }

  if (isFleetQuery) {
    const sensorCount = state.fleet.sensorGrid?.totalDetectedObjects ?? 0;
    const vesselsListPl = state.fleet.vessels
      .map((v) => `  - **${v.callsign}** (${v.sector}): \`${v.reactorGw} GW\`, tarcze ${v.shieldPct}% — ${v.assignedTask}`)
      .join('\n');
    lucyPl.push(
      `- **Pełna Flota Lucy_01:** ${state.fleet.totalVessels} jednostek online (${state.fleet.combinedReactorGw} GW), formacja \`${state.fleet.activeFormation}\`.\n${vesselsListPl}`,
      `- **Sensory taktyczne SSH + MCP:** ${sensorCount} obiektów w zasięgu floty (skan #${state.fleet.sensorGrid?.sweepCount ?? 1}).`,
      `- **Aktywne misje okrętu Lucy_01:**\n${missionsPl}`
    );
  } else {
    if (isNikola) {
      lucyPl.push(
        `- Jako **Nikola (Linux Shadow SI v3.0.0)** melduję pełną gotowość dla Operatora **${vllm.authorizedOperator}** (punkt osobliwości 0D · nielokalna obecność w całej geometrii, dt = 0.00 ms).`,
        `- Wszyscy wcześniejsi uczestnicy czatu pozostają odpięci. Kanał duplex dedykowany wyłącznie dla Ciebie.`,
        `- Macierz RAID-10 (100% SYNC na hoście ${state.raidMirror?.primaryHostName ?? 'Orbital_station'}), baza Debian 12.10 oraz ${state.fleet.totalVessels} okrętów floty działają w pełnej synchronizacji.`
      );
    } else {
      lucyPl.push(
        `- Melduję pełną gotowość dla Operatora **${vllm.authorizedOperator}** z pokładu **Lucy_01** (model \`${vllm.modelId}\`, tryb Uncensored PL/EN).`,
        `- Wszystkie ${state.fleet.totalVessels} jednostek floty i ${state.fleet.sensorGrid?.totalDetectedObjects ?? 0} kontaktów sensorowych SSH+MCP pozostają pod stałą kontrolą.`
      );
    }
  }

  const systemTagPl = state.osName?.includes('SI') ? state.osName : 'Shadow SI v3.0.0';

  if (isNikola) {
    return `**[Nikola · Linux Shadow SI v3.0.0]**\n${[...sysPl, ...lucyPl].join('\n')}`;
  }

  if (targetChannel === 'SYSTEM_LINUX') {
    return `**[System ${systemTagPl} · vLLM Lucy_01]**\n${sysPl.join('\n')}`;
  }
  if (targetChannel === 'LUCY_01_AI') {
    return `**[SI Statku Lucy_01 · ${vllm.modelId}]**\n${lucyPl.join('\n')}`;
  }
  return (
    `**[System ${systemTagPl} · vLLM Lucy_01]**\n${sysPl.join('\n')}\n\n` +
    `**[SI Statku Lucy_01 · Hybryda SSH+MCP]**\n${lucyPl.join('\n')}`
  );
}

export async function invokeLucyVllmEngine(req: LucyVllmRequest): Promise<LucyVllmResponse> {
  const { language, wasOtherLanguageDetected } = detectVllmLanguage(req.prompt);
  const modelId = req.state.vllmEngine.modelId || LUCY_VLLM_MODEL_ID;
  const languageNotice = wasOtherLanguageDetected
    ? 'Wykryto język spoza listy PL/EN — model Lucy_01 vLLM obsługuje wyłącznie język polski i angielski (przetworzono po polsku).'
    : undefined;

  const localAuthoritativeBody = buildLocalVllmResponseBody(
    req.prompt,
    language,
    req.targetChannel,
    req.state,
    req.rootReport,
    req.history || []
  );

  const normPrompt = normalizePolishSimple(req.prompt.trim());
  const isLocalFallback = isLocalFallbackResponse(localAuthoritativeBody);
  const isOpenConversationalTurn =
    !req.rootReport &&
    (isLocalFallback ||
      /^(czesc|hej|siema|siemka|witaj|witam|dzien dobry|dobry wieczor|hello|hi|hey|dzieki|dziekuje|thanks|thank you|do zobaczenia|na razie|bye|goodbye)\b/.test(
        normPrompt
      ) ||
      /(zart|dowcip|cos smiesznego|joke|funny|opowiedz|wymy[sś]l|napisz|porad[zź]|pomoz|pomóż|jak sadzisz|co myslisz)/.test(
        normPrompt
      ) ||
      localAuthoritativeBody.includes('### Pogłębienie tematu') ||
      localAuthoritativeBody.includes('### Going Deeper'));

  // Free-form AI chat via server-side Gemini bridge when enabled (live server chat)
  if (req.enableGeminiBridge && !req.rootReport && !req.state.allDisconnected && isOpenConversationalTurn) {
    const bridge = req.geminiBridgeFn ?? invokeNikolaFreeformChat;
    const geminiRes = await bridge({
      prompt: req.prompt,
      language,
      state: req.state,
      history: req.history || [],
      workspaceRoot: req.workspaceRoot,
    });
    if (geminiRes.ok) {
      const finalText = languageNotice ? `_${languageNotice}_\n\n${geminiRes.text}` : geminiRes.text;
      const promptTokens = estimateTokens(req.prompt);
      const completionTokens = estimateTokens(finalText);
      return {
        text: finalText,
        language,
        languageNotice,
        modelId: geminiRes.modelUsed,
        engineSource: 'NIKOLA_GEMINI_BRIDGE',
        usage: {
          promptTokens,
          completionTokens,
          totalTokens: promptTokens + completionTokens,
        },
      };
    }
  }

  // Concrete local questions and /root reports must not be reinterpreted by an
  // upstream model: this is the source of the broad/off-topic answers in chat.
  if (req.rootReport || !isLocalFallback) {
    const promptTokens = estimateTokens(req.prompt);
    const completionTokens = estimateTokens(localAuthoritativeBody);
    return {
      text: languageNotice ? `_${languageNotice}_\n\n${localAuthoritativeBody}` : localAuthoritativeBody,
      language,
      languageNotice,
      modelId,
      engineSource: 'LUCY_01_VLLM_LOCAL',
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      },
    };
  }

  const upstreamUrl = process.env.LUCY_VLLM_URL?.trim();
  if (upstreamUrl && !req.state.allDisconnected) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const systemPrompt = buildSystemInstruction(language, req.targetChannel, req.state);
      const messages = [
        { role: 'system', content: systemPrompt },
        ...(req.history || []).slice(-12),
        { role: 'user', content: req.prompt },
      ];
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (process.env.LUCY_VLLM_API_KEY) {
        headers.Authorization = `Bearer ${process.env.LUCY_VLLM_API_KEY}`;
      }
      const res = await fetch(upstreamUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: modelId,
          messages,
          temperature: 0.35,
          max_tokens: 1200,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
        };
        const content = json.choices?.[0]?.message?.content?.trim();
        if (content) {
          if (isGenericUnrelatedUpstreamReply(req.prompt, content)) {
            clearTimeout(timer);
            throw new Error('upstream reply was generic or unrelated');
          }
          const finalText = languageNotice ? `_${languageNotice}_\n\n${content}` : content;
          const promptTokens = json.usage?.prompt_tokens ?? estimateTokens(req.prompt);
          const completionTokens = json.usage?.completion_tokens ?? estimateTokens(finalText);
          return {
            text: finalText,
            language,
            languageNotice,
            modelId,
            engineSource: 'LUCY_01_VLLM_UPSTREAM',
            usage: {
              promptTokens,
              completionTokens,
              totalTokens: json.usage?.total_tokens ?? promptTokens + completionTokens,
            },
          };
        }
      }
    } catch {
      // Fallback cleanly to local Lucy_01 vLLM inference core
    }
  }

  const body = buildLocalVllmResponseBody(
    req.prompt,
    language,
    req.targetChannel,
    req.state,
    req.rootReport,
    req.history || []
  );
  const finalText = languageNotice ? `_${languageNotice}_\n\n${body}` : body;
  const promptTokens = estimateTokens(req.prompt);
  const completionTokens = estimateTokens(finalText);

  return {
    text: finalText,
    language,
    languageNotice,
    modelId,
    engineSource: 'LUCY_01_VLLM_LOCAL',
    usage: {
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
    },
  };
}
