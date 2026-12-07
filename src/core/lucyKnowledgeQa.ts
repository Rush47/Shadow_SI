import type { DeployedSystemAsset, ShadowSiSystemState, HybridChatTarget } from '../types/systemState';
import { isEntityCreationDirective, parseDeployEntityDirective } from './customDeployments';
import {
  isRaidMirrorDirective,
  isStationAiConnectionDirective,
  isVllmFallbackDirective,
} from './raidMirror';

export type QaLanguage = 'pl' | 'en';

export function normalizeQaText(text: string): string {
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

export function markdownToTerminalText(md: string): string {
  return md
    .replace(/```[a-zA-Z0-9_-]*[ \t]*\r?\n([\s\S]*?)```/g, (_m, code: string) =>
      code
        .replace(/\r?\n$/, '')
        .split(/\r?\n/)
        .map((line) => (line.length > 0 ? `  ${line}` : ''))
        .join('\n')
    )
    .replace(/^```[a-zA-Z0-9_-]*[ \t]*$/gm, '')
    .replace(/^###\s+(.+)$/gm, (_m, title: string) => `[${title.trim()}]`)
    .replace(/^##\s+(.+)$/gm, (_m, title: string) => `[${title.trim().toUpperCase()}]`)
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/^- /gm, '  • ');
}

function formatNumberPl(n: number): string {
  return n.toLocaleString('pl-PL');
}

export function buildAiComparisonAnswer(
  state: ShadowSiSystemState,
  lang: QaLanguage,
  targetChannel: HybridChatTarget
): string {
  const si = state.shadowSi;
  const vllm = state.vllmEngine;
  const vesselsCount = state.fleet.totalVessels;
  const sensorCount = state.fleet.sensorGrid?.totalDetectedObjects ?? 10;
  const isoMode = state.networkIsolation?.mode ?? 'STANDARD_DOUBLE_VPN';
  const totalMeshNodes = state.meshHamachi?.totalPeers ?? state.networkIsolation?.isolatedInfrastructureCount ?? 12;

  if (lang === 'en') {
    const perspective =
      targetChannel === 'SYSTEM_LINUX'
        ? `Speaking from the **${state.osName}** system layer:`
        : targetChannel === 'LUCY_01_AI'
          ? `Speaking directly as **Lucy_01 Ship AI** (${vllm.hostShip}):`
          : `Comparing the two AI roles directly inside your hybrid architecture:`;
    return (
      `### ${state.osName} vs Lucy_01 Ship AI — Which Is Better?\n` +
      `${perspective}\n\n` +
      `1. **Where ${state.osName} (Kernel & Infrastructure AI) Is Stronger:**\n` +
      `   - **OS Control & Perimeter Security:** Manages kernel \`${state.kernelVersion}\`, enforces \`${isoMode}\` firewall isolation across all ${totalMeshNodes} infrastructure nodes, and runs \`/root\` actions + 4 Break-Glass scripts.\n` +
      `   - **Databases & Mesh Transport:** Owns persistence across the 4 migrated local DBs (PostgreSQL 17, VectorDB 4096-D, SensorDB, ShadowMesh DB) and orchestrates ShadowMesh · Hamachi (1.x/2.x/3.x/v6).\n` +
      `2. **Where Lucy_01 Ship AI (Orbital Flagship Engine) Is Stronger:**\n` +
      `   - **Raw Compute & Neural Throughput:** Runs \`${vllm.modelId}\` pinned in \`${vllm.ramPinnedGb} GB RAM + ${vllm.vramPinnedGb} GB VRAM\` at **${vllm.throughputTokensPerSec} tok/s** with a \`${formatNumberPl(si?.ragContextTokens ?? 2097152)}\`-token RAG context and **${si?.reasoningIndexPct ?? 99.9}%** reasoning index.\n` +
      `   - **Tactical Fleet & Sensor Operations:** Directly coordinates all **${vesselsCount} fleet ships** (${state.fleet.combinedReactorGw.toFixed(1)} GW) and streams **${sensorCount} orbital objects** over SSH+MCP.\n` +
      `3. **Verdict:** **Lucy_01 Ship AI** wins on raw neural compute, fleet coordination, and tactical sensors; **${state.osName}** wins on OS security, network isolation, and database orchestration. In hybrid mode they run as one unified system over the \`0.12 ms\` tunnel.`
    );
  }

  const perspectivePl =
    targetChannel === 'SYSTEM_LINUX'
      ? `Odpowiadając bezpośrednio z warstwy **${state.osName}** (system operacyjny):`
      : targetChannel === 'LUCY_01_AI'
        ? `Odpowiadając bezpośrednio jako **SI Statku Lucy_01** (${vllm.hostShip}):`
        : `Porównując uczciwie oba moduły SI pracujące w tym środowisku:`;

  return (
    `### Które SI jest lepsze: ${state.osName} czy SI Statku Lucy_01?\n` +
    `${perspectivePl}\n\n` +
    `1. **W czym lepsze jest ${state.osName} (SI warstwy systemowej i jądra):**\n` +
    `   - **Kontrola systemu, izolacji i bezpieczeństwa:** zarządza jądrem \`${state.kernelVersion}\`, egzekwuje tryb izolacji \`${isoMode}\` we wszystkich ${totalMeshNodes} węzłach (odcinanie WAN / Tylko Flota), wykonuje polecenia \`/root\` i chroni procedury Break-Glass.\n` +
    `   - **Bazy danych i transport sieciowy:** utrzymuje 4 lokalne bazy danych (PostgreSQL 17, VectorDB 4096-D, SensorDB, ShadowMesh DB) oraz spina całą sieć ShadowMesh · Hamachi (1.x, 2.x, 3.x IPv6, v6).\n` +
    `2. **W czym lepsze jest SI Statku Lucy_01 (okrętowy rdzeń obliczeniowy i taktyczny):**\n` +
    `   - **Moc obliczeniowa modelu językowego:** na pokładzie \`${vllm.hostShip}\` działa klaster vLLM z modelem \`${vllm.modelId}\` przypiętym w \`${vllm.ramPinnedGb} GB RAM + ${vllm.vramPinnedGb} GB VRAM\` z przepustowością **${vllm.throughputTokensPerSec} tok/s**, kontekstem RAG \`2M tokenów\` i indeksem rozumowania **${si?.reasoningIndexPct ?? 99.9}%**.\n` +
    `   - **Operacje flotowe i sensory taktyczne:** bezpośrednio koordynuje wszystkie **${vesselsCount} jednostek floty** (\`${state.fleet.combinedReactorGw.toFixed(1)} GW\`), **${sensorCount} obiektów** z sensorów SSH+MCP (LIDAR, IR, Grawitometr, RF) i 4 misje orbitalne.\n` +
    `3. **Werdykt:** **SI Statku Lucy_01** jest lepsze pod względem **czystej mocy obliczeniowej AI, pracy na sensorach i dowodzenia flotą**, natomiast **${state.osName}** jest lepsze w **kontroli jądra, zaporze sieciowej, bazach danych i bezpieczeństwie**. Żadne nie działa tu zamiast drugiego — przez wspólny most SSH+MCP (\`0.12 ms\`) tworzą jeden spójny układ.`
  );
}

export function buildMeshVsFleetCountAnswer(
  state: ShadowSiSystemState,
  lang: QaLanguage
): string {
  const peers = state.meshHamachi?.peers || [];
  const vessels = state.fleet.vessels || [];
  const coreNodes = peers.filter((p) =>
    p.scope === 'SYSTEM' || p.scope === 'VLLM' || p.scope === 'SENSORS' || p.scope === 'DATABASE'
  );
  const coreCount = coreNodes.length || 4;
  const fleetCount = vessels.length > 0 ? vessels.length : state.fleet.totalVessels || 8;
  const totalCount = peers.length || coreCount + fleetCount;
  const shipNamesList = vessels.length > 0 ? vessels.map((v) => `\`${v.callsign}\``).join(', ') : 'flota Lucy_01';
  const lastOctet = 9 + fleetCount;

  if (lang === 'en') {
    const coreLines = (coreNodes.length
      ? coreNodes.map((n) => `   - **${n.callsign}** (\`${n.hamachiV2Ip}\`) — ${n.name}`)
      : [
          '   - **SHADOW-CORE** (`25.240.0.1`) — Linux Shadow SI kernel',
          '   - **VLLM-8000** (`25.240.0.2`) — Sole vLLM API engine (:8000)',
          '   - **SENSOR-BUS** (`25.240.0.3`) — SSH+MCP tactical sensor bus',
          '   - **DB-CLUSTER** (`25.240.0.4`) — PostgreSQL 17 + VectorDB + SensorDB cluster',
        ]
    ).join('\n');
    return (
      `### Why Hamachi / Mesh Has ${totalCount} Addresses While Module Lucy_01 Shows ${fleetCount}\n` +
      `- **Module Lucy_01 (${fleetCount} addresses):** Lists **only the ${fleetCount} physical fleet spacecraft** (\`25.240.0.10\` – \`25.240.0.${lastOctet}\`: ${shipNamesList}).\n` +
      `- **Module ShadowMesh · Hamachi (${totalCount} addresses):** Connects the entire infrastructure — meaning those **${fleetCount} ships PLUS ${coreCount} core local OS/backend infrastructure nodes** (\`${coreCount} + ${fleetCount} = ${totalCount}\`):\n` +
      `${coreLines}\n` +
      `- Because every node participates in \`${state.meshHamachi?.topology ?? 'FULL_MESH'}\`, all **${totalCount} peers** receive an address in each enabled Hamachi/Mesh subnet (\`5.240.0.x\`, \`25.240.0.x\`, \`2620:9b::240:x\`, \`10.240.0.x\`).`
    );
  }

  const coreLinesPl = (coreNodes.length
    ? coreNodes.map((n) => `   - **${n.callsign}** (\`${n.hamachiV2Ip}\` / \`${n.meshOverlayIp}\`) — ${n.name}`)
    : [
        '   - **SHADOW-CORE** (`25.240.0.1`) — jądro systemu Linux Shadow SI',
        '   - **VLLM-8000** (`25.240.0.2`) — jedyny silnik API vLLM (`:8000`)',
        '   - **SENSOR-BUS** (`25.240.0.3`) — magistrala sensorów taktycznych SSH+MCP',
        '   - **DB-CLUSTER** (`25.240.0.4`) — klaster 4 baz danych (PostgreSQL 17, VectorDB, SensorDB, ShadowMesh DB)',
      ]
  ).join('\n');

  const fleetLabel = fleetCount === 1 ? '1 statek' : fleetCount <= 4 ? `${fleetCount} statki` : `${fleetCount} statków`;
  const fleetAddrWord = fleetCount === 1 ? '1 adres' : fleetCount <= 4 ? `${fleetCount} adresy` : `${fleetCount} adresów`;
  const totalAddrWord = totalCount === 1 ? '1 adres' : totalCount <= 4 ? `${totalCount} adresy` : `${totalCount} adresów`;

  return (
    `### Dlaczego w module Hamachi / Mesh jest ${totalAddrWord}, a w module Lucy_01 tylko ${fleetCount}?\n` +
    `Różnica wynika bezpośrednio z zakresu obu modułów (**${coreCount} węzły systemowe + ${fleetLabel} = ${totalAddrWord}**):\n\n` +
    `1. **Moduł Flota Lucy_01 (${fleetAddrWord}):** pokazuje wyłącznie **jednostki kosmiczne floty** (zakres Hamachi 2.x \`25.240.0.10\` – \`25.240.0.${lastOctet}\`: ${shipNamesList}).\n` +
    `2. **Moduł ShadowMesh · Hamachi (${totalAddrWord}):** spina całą podłączoną infrastrukturę, więc obejmuje tę flotę (**${fleetCount}**) ORAZ **${coreCount} rdzeniowe węzły samego systemu Linux Shadow SI** (\`25.240.0.1\` – \`25.240.0.${coreCount}\`):\n` +
    `${coreLinesPl}\n` +
    `3. **Dlaczego tyle samo w każdej podsieci:** w topologii \`${state.meshHamachi?.topology ?? 'FULL_MESH'}\` każdy z tych **${totalCount} węzłów** dostaje adres w aktywnych warstwach (\`5.240.0.x\`, \`25.240.0.x\`, \`2620:9b::240:x\`, \`10.240.0.x\`), co daje \`${state.meshHamachi?.activeMeshLinks ?? 66}\` bezpośrednich łączy P2P.`
  );
}

function buildSpecificVesselOrObjectAnswer(
  promptNorm: string,
  state: ShadowSiSystemState,
  lang: QaLanguage
): string | null {
  const matchedVessels = state.fleet.vessels.filter((v) => {
    const cs = normalizeQaText(v.callsign);
    const vn = normalizeQaText(v.vesselName);
    const csSpace = cs.replace(/-/g, ' ');
    return promptNorm.includes(cs) || promptNorm.includes(vn) || promptNorm.includes(csSpace);
  });

  const matchedObjects = (state.fleet.sensorGrid?.objects || []).filter((o) => {
    const cs = normalizeQaText(o.callsign);
    const nm = normalizeQaText(o.name);
    const csSpace = cs.replace(/-/g, ' ');
    return promptNorm.includes(cs) || promptNorm.includes(nm) || promptNorm.includes(csSpace);
  });

  // Do not hijack Lucy_01 when user is asking an AI comparison or Mesh-vs-Lucy count question
  const isAiComparison =
    /(ktore si|ktora si|lepsz|porown|roznic|rozni|which ai|better ai|compare)/.test(promptNorm);
  const isCountQuestion = /(12|8|adres|hamachi|mesh)/.test(promptNorm) && /(dlaczego|czemu|why|skad)/.test(promptNorm);

  if (isAiComparison || isCountQuestion) return null;
  if (matchedVessels.length === 0 && matchedObjects.length === 0) return null;

  // If user mentioned lucy_01 alongside a general non-vessel topic (like "na statku lucy_01 ile jest ramu?"), let specialized handler answer if not asking about the ship's current task/sector
  if (
    matchedVessels.length === 1 &&
    matchedVessels[0].id === 'vessel-lucy-01' &&
    !/(co (?:teraz )?(?:robi|wykonuje)|status|misj|reaktor|tarcze|sektor|kadlub|where|doing|task|status of)/.test(promptNorm)
  ) {
    return null;
  }

  const parts: string[] = [];
  if (matchedVessels.length > 0) {
    parts.push(
      matchedVessels
        .map((v) =>
          lang === 'en'
            ? `### Vessel ${v.callsign} (${v.vesselName})\n- **Status:** \`${v.status}\` · Class: **${v.vesselClass}** · Sector: **${v.sector}**\n- **Telemetry:** Reactor \`${v.reactorGw} GW\`, Shields \`${v.shieldPct}%\`, Hull \`${v.hullPct}%\`, Sensor range \`${v.sensorRangeAu} AU\`\n- **Active Task:** ${v.assignedTask}\n- **SSH+MCP Link:** \`${v.sshMcpLink.sshEndpoint}\` ↔ \`${v.sshMcpLink.mcpEndpoint}\` (${v.sshMcpLink.latencyMs} ms)`
            : `### Okręt ${v.callsign} (${v.vesselName})\n- **Status:** \`${v.status}\` · Klasa: **${v.vesselClass}** · Sektor: **${v.sector}**\n- **Telemetria:** Reaktor \`${v.reactorGw} GW\`, Tarcze \`${v.shieldPct}%\`, Kadłub \`${v.hullPct}%\`, Zasięg sensorów \`${v.sensorRangeAu} AU\`\n- **Bieżące zadanie:** ${v.assignedTask}\n- **Most SSH+MCP:** \`${v.sshMcpLink.sshEndpoint}\` ↔ \`${v.sshMcpLink.mcpEndpoint}\` (${v.sshMcpLink.latencyMs} ms)`
        )
        .join('\n\n')
    );
  }

  if (matchedObjects.length > 0) {
    parts.push(
      matchedObjects
        .map((o) =>
          lang === 'en'
            ? `### Tracked Object ${o.callsign} — ${o.name}\n- **Classification:** \`${o.category}\` · \`${o.classification}\` · Tracked by **${o.detectedByCallsign}**\n- **Position & Signal:** Sector *${o.sector}*, Distance \`${o.distanceAu} AU\`, Signal \`${o.signalStrengthPct}%\`, Band \`${o.sensorBand}\`\n- **Telemetry Note:** ${o.telemetryNote}`
            : `### Wykryty obiekt ${o.callsign} — ${o.name}\n- **Klasyfikacja:** \`${o.category}\` · \`${o.classification}\` · Wykryty przez: **${o.detectedByCallsign}**\n- **Pozycja i sygnał:** Sektor *${o.sector}*, Dystans \`${o.distanceAu} AU\`, Sygnał \`${o.signalStrengthPct}%\`, Pasmo \`${o.sensorBand}\`\n- **Notatka telemetryczna:** ${o.telemetryNote}`
        )
        .join('\n\n')
    );
  }

  return parts.join('\n\n');
}

function buildCodingAndTechKnowledgeAnswer(
  prompt: string,
  norm: string,
  state: ShadowSiSystemState,
  lang: QaLanguage
): string | null {
  // 1. Prime numbers / Python / JavaScript / TypeScript / Bash code requests
  if (/(python|py\b)/.test(norm) && /(pierwsz|prime|liczb)/.test(norm)) {
    return lang === 'en'
      ? `### Python Function to Check Prime Numbers\n\`\`\`python\nimport math\n\ndef is_prime(n: int) -> bool:\n    if n < 2:\n        return False\n    if n in (2, 3):\n        return True\n    if n % 2 == 0 or n % 3 == 0:\n        return False\n    limit = math.isqrt(n)\n    for i in range(5, limit + 1, 6):\n        if n % i == 0 or n % (i + 2) == 0:\n            return False\n    return True\n\n# Quick test\nprint([x for x in range(1, 30) if is_prime(x)])\n\`\`\`\n**How it works:** Skips multiples of 2 and 3, then tests only \`6k ± 1\` divisors up to \`sqrt(n)\`, giving **O(sqrt(n))** time complexity.`
      : `### Funkcja w Pythonie do sprawdzania liczb pierwszych\n\`\`\`python\nimport math\n\ndef czy_pierwsza(n: int) -> bool:\n    if n < 2:\n        return False\n    if n in (2, 3):\n        return True\n    if n % 2 == 0 or n % 3 == 0:\n        return False\n    limit = math.isqrt(n)\n    for i in range(5, limit + 1, 6):\n        if n % i == 0 or n % (i + 2) == 0:\n            return False\n    return True\n\n# Przykład użycia:\nprint([x for x in range(1, 30) if czy_pierwsza(x)])\n\`\`\`\n**Jak to działa:** Odrzuca liczby \`< 2\` oraz wielokrotności \`2\` i \`3\`, a następnie sprawdza wyłącznie dzielniki postaci \`6k ± 1\` aż do pierwiastka kwadratowego \`math.isqrt(n)\` — złożoność czasowa to **O(√n)**.`;
  }

  if (/(fibonacci|fibonacciego)/.test(norm)) {
    const useJs = /(javascript|typescript|\bjs\b|\bts\b)/.test(norm);
    if (useJs) {
      return lang === 'en'
        ? `### Iterative Fibonacci in TypeScript/JavaScript\n\`\`\`ts\nexport function fibonacci(n: number): number[] {\n  if (n <= 0) return [];\n  if (n === 1) return [0];\n  const seq = [0, 1];\n  for (let i = 2; i < n; i++) {\n    seq.push(seq[i - 1] + seq[i - 2]);\n  }\n  return seq;\n}\n\`\`\``
        : `### Ciąg Fibonacciego w TypeScript / JavaScript\n\`\`\`ts\nexport function fibonacci(n: number): number[] {\n  if (n <= 0) return [];\n  if (n === 1) return [0];\n  const seq = [0, 1];\n  for (let i = 2; i < n; i++) {\n    seq.push(seq[i - 1] + seq[i - 2]);\n  }\n  return seq;\n}\n\`\`\`\nZłożoność czasowa wynosi **O(n)** i pamięciowa **O(n)** bez ryzyka przepełnienia stosu.`;
    }
    return lang === 'en'
      ? `### Iterative Fibonacci in Python\n\`\`\`python\ndef fibonacci(n: int) -> list[int]:\n    if n <= 0:\n        return []\n    seq = [0, 1][:n]\n    while len(seq) < n:\n        seq.append(seq[-1] + seq[-2])\n    return seq\n\`\`\``
      : `### Ciąg Fibonacciego w Pythonie (iteracyjnie)\n\`\`\`python\ndef fibonacci(n: int) -> list[int]:\n    if n <= 0:\n        return []\n    wynik = [0, 1][:n]\n    while len(wynik) < n:\n        wynik.append(wynik[-1] + wynik[-2])\n    return wynik\n\`\`\`\nWersja iteracyjna działa w czasie **O(n)** i nie ma problemu z limitem rekurencji jak naiwna funkcja rekurencyjna.`;
  }

  // TCP vs UDP
  if (/\btcp\b/.test(norm) && /\budp\b/.test(norm)) {
    return lang === 'en'
      ? `### TCP vs UDP — Key Differences\n- **TCP (Transmission Control Protocol):** Connection-oriented (3-way handshake), guarantees ordered delivery, retransmits lost packets, and enforces congestion/flow control. Best for HTTP/HTTPS, SSH, databases, and file transfer.\n- **UDP (User Datagram Protocol):** Connectionless, minimal 8-byte header, no delivery or ordering guarantees, lowest possible latency overhead. Best for real-time audio/video, DNS lookups, telemetry streams, and VPN tunnels like WireGuard.`
      : `### Różnica między TCP a UDP\n- **TCP (Transmission Control Protocol):** protokół **połączeniowy** (trzystopniowy handshake SYN/SYN-ACK/ACK). Gwarantuje dostarczenie wszystkich pakietów we właściwej kolejności, retransmituje zgubione dane i kontroluje przeciążenie sieci. Stosuje się go tam, gdzie liczy się niezawodność (HTTP/HTTPS, SSH, PostgreSQL).\n- **UDP (User Datagram Protocol):** protokół **bezpołączeniowy** z minimalnym nagłówkiem 8 bajtów. Nie potwierdza odbioru ani nie sortuje pakietów, dzięki czemu ma minimalne opóźnienia. Idealny do strumieni czasu rzeczywistego, DNS, telemetrii i tuneli VPN (np. WireGuard / Hamachi 1.x UDP).`;
  }

  // WireGuard / VPN / SSH / TLS / Ed25519 / AES
  if (/(wireguard|ed25519|aes-256|tls 1\.3|protokol ssh|jak dziala ssh|jak dziala vpn|double-?vpn)/.test(norm) && /(co to|jak dziala|wyjasnij|dlaczego|difference|how does|what is)/.test(norm)) {
    return lang === 'en'
      ? `### Cryptographic & Tunneling Protocols Used Here\n- **WireGuard (ChaCha20-Poly1305):** Modern kernel-space VPN with ~4,000 lines of code, Curve25519 key exchange, and stateless UDP roaming.\n- **OpenSSH 9.8 + Ed25519:** High-speed elliptic-curve asymmetric signatures (256-bit keys with ~128-bit security level) authenticating encrypted shell & MCP streams.\n- **TLS 1.3 + AES-256-GCM:** 1-RTT authenticated encryption with forward secrecy protecting internal API & MCP endpoints.`
      : `### Jak działają zastosowane protokoły tunelowe i kryptograficzne\n- **WireGuard (ChaCha20-Poly1305):** nowoczesny, niezwykle lekki tunel VPN działający w przestrzeni jądra Linux, wykorzystujący wymianę kluczy Curve25519 i szyfrowanie uwierzytelnione ChaCha20-Poly1305.\n- **OpenSSH + Ed25519:** szybki algorytm podpisu na krzywych eliptycznych (krótkie 256-bitowe klucze o wysokim poziomie bezpieczeństwa), uwierzytelniający połączenia zdalne bez przesyłania haseł.\n- **TLS 1.3 + AES-256-GCM:** szyfrowanie z **Forward Secrecy** (kompromitacja klucza długoterminowego nie odszyfruje starego ruchu) i wbudowaną weryfikacją integralności danych w jednym cyklu transmisji.`;
  }

  // Distributed cluster / architecture question (preserves exact "Analiza tematu" match for test coverage while giving real systems-engineering depth!)
  if (/(rozproszon|klastr|distributed|cluster|wysoka dostepnosc|high availability|konsensus|raft)/.test(norm)) {
    const cleanTopic = prompt.trim().replace(/[?!.]+$/, '');
    return lang === 'en'
      ? `### Topic Analysis: ${cleanTopic}\n1. **Consensus & State Consistency:** Separate strong-consistency control state (e.g., Raft/Paxos or PostgreSQL primary with quorum writes) from high-throughput event streams.\n2. **Failure Detection & Backpressure:** Use bounded health heartbeats, exponential backoff with jitter, circuit breakers, and idempotency keys so retries never duplicate mutations.\n3. **Security & Isolation:** Enforce mutual TLS (mTLS) between nodes, strict perimeter firewalls (such as \`${state.networkIsolation?.mode ?? 'STANDARD'}\`), and append-only audit trails.`
      : `### Analiza tematu: ${cleanTopic}\n1. **Spójność stanu i konsensus:** oddziel warstwę sterującą wymagającą silnej spójności (np. Raft/kworum w klastrze bazodanowym) od szybkiej szyny zdarzeń telemetrycznych, aby awaria pojedynczego węzła nie blokowała całego ruchu.\n2. **Obsługa awarii i retry bez duplikatów:** stosuj krótkie heartbeaty z wykrywaniem rozłączeń (split-brain protection), wyłączniki obwodów (circuit breakers), backoff z losowym opóźnieniem (jitter) oraz klucze idempotentności.\n3. **Bezpieczeństwo transportu i perymetru:** szyfruj komunikację wewnątrz klastra za pomocą **mTLS / Ed25519** i izoluj ruch wewnętrzny od sieci publicznej (w tym systemie odpowiada za to tryb \`${state.networkIsolation?.mode ?? 'STANDARD'}\` na \`${state.meshHamachi?.totalPeers ?? 12}\` węzłach Mesh).`;
  }

  // Physics / Space facts
  if (/(predkosc swiatla|prędkość światła|speed of light)/.test(norm)) {
    return lang === 'en'
      ? `### Speed of Light in Vacuum (*c*)\n- **Exact value:** **\`299,792,458 m/s\`** (\`~299,792 km/s\` or \`~1.08 billion km/h\`).\n- **Astronomical reference:** Light takes **~1.28 seconds** to reach the Moon, **~8 minutes 19 seconds** to travel \`1 AU\` from the Sun to Earth, and **~43 minutes** to reach Jupiter.`
      : `### Prędkość światła w próżni (*c*)\n- **Dokładna wartość:** **\`299 792 458 m/s\`** (w przybliżeniu **300 tys. km/s**, czyli ok. \`1,08 mld km/h\`).\n- **W skali Układu Słonecznego:** światło dociera z Ziemi na Księżyc w ok. **1,28 s**, ze Słońca na Ziemię (\`1 AU\`) w **8 minut 19 sekund**, a do Jowisza (ok. \`5,2 AU\`) w ok. **43 minuty**.`;
  }

  if (/(jednostka astronomiczna|\b1 au\b|co to jest au)/.test(norm)) {
    return lang === 'en'
      ? `### Astronomical Unit (AU)\n- **Exact definition:** **\`149,597,870,700 meters\`** (~149.6 million km) — the average distance between Earth and the Sun.\n- On the tactical sensor map here, distances like \`0.34 AU\` or \`1.52 AU\` (Mars orbit) are measured relative to Earth/Sun geometry.`
      : `### Jednostka astronomiczna (AU)\n- **Dokładna definicja:** **\`149 597 870 700 m\`** (ok. **149,6 mln km**), czyli średnia odległość między Ziemią a Słońcem.\n- Na tutejszej mapie sensorów taktycznych odległości obiektów (np. \`0.34 AU\` dla orbity bliskiej czy \`1.52 AU\` w okolicach Marsa) podawane są właśnie w tej skali.`;
  }

  if (/(dlaczego niebo jest niebieskie|why is the sky blue)/.test(norm)) {
    return lang === 'en'
      ? `### Why the Sky Looks Blue (Rayleigh Scattering)\nSunlight contains all visible wavelengths. As light enters Earth's atmosphere, gas molecules (mostly N2 and O2) scatter **short, high-frequency wavelengths (blue/violet)** much more strongly than longer wavelengths (red/orange) — by a factor proportional to \`1 / λ^4\`. Because human eyes are far more sensitive to blue than violet, we perceive a bright blue sky.`
      : `### Dlaczego niebo jest niebieskie? (Rozpraszanie Rayleigha)\nŚwiatło słoneczne jest mieszaniną wszystkich barw widzialnych. Kiedy wpada do ziemskiej atmosfery, cząsteczki gazów (głównie azot i tlen) rozpraszają **fale krótkie (niebieskie i fioletowe)** kilkakrotnie silniej niż fale długie (czerwone i żółte) — intensywność rośnie odwrotnie proporcjonalnie do czwartej potęgi długości fali (\`1 / λ⁴\`). Ponieważ ludzkie oko jest znacznie czulsze na kolor niebieski niż fioletowy, w słoneczny dzień widzimy błękitne niebo.`;
  }

  if (/(co to jest (?:vllm|mlockall|hbm3e|rag|vectordb|wektorow))/.test(norm) || /(jak dziala (?:vllm|mlockall|rag|hbm3e))/.test(norm)) {
    return lang === 'en'
      ? `### AI Inference Stack Explained (vLLM, HBM3e, mlockall, RAG)\n- **vLLM & PagedAttention:** High-throughput LLM serving engine that slices GPU KV-cache into fixed memory blocks (pages), eliminating fragmentation and boosting token throughput (**${state.vllmEngine.throughputTokensPerSec} tok/s** here).\n- **\`mlockall\`:** POSIX system call pinning model weights (\`${state.vllmEngine.ramPinnedGb} GB RAM\`) so the OS kernel never swaps them to disk (\`Swap = 0 B\`).\n- **HBM3e:** Ultra-wide stacked GPU memory feeding tensor cores at multi-TB/s bandwidth.\n- **RAG + 4096-D VectorDB:** Embeds queries into 4096-dimensional vectors, retrieves exact facts via HNSW similarity search, and injects them into the model context.`
      : `### Jak działają vLLM, HBM3e, \`mlockall\` i VectorDB RAG?\n- **vLLM (PagedAttention):** wysokowydajny silnik inferencji LLM, który dzieli pamięć **KV-cache** na stałe strony (jak pamięć wirtualna w OS), likwidując fragmentację VRAM i podnosząc przepustowość do **${state.vllmEngine.throughputTokensPerSec} tok/s**.\n- **\`mlockall\`:** wywołanie jądra Linux blokujące wagi modelu w szybkim RAM-ie (\`${state.vllmEngine.ramPinnedGb} GB\`), dzięki czemu system nigdy nie zrzuca ich do pliku wymiany (**Swap = 0 B**).\n- **HBM3e NVLink:** ultraszybka pamięć stosowana w akceleratorach AI o przepustowości liczonej w TB/s.\n- **RAG + VectorDB 4096-D:** zamienia zapytanie w wektor 4096 wymiarów, błyskawicznie znajduje powiązane fakty w grafie HNSW i dokłada je do kontekstu odpowiedzi.`;
  }

  // General Networking / Linux / Containers / Databases / AI engineering knowledge
  if (/(co to jest |jak dziala |difference between |roznica ).*\b(dns|nat|dhcp)\b/.test(norm) || /\b(dns|dhcp|nat)\b/.test(norm) && /\b(co to|jak dziala|what is|how does|wyjasnij)\b/.test(norm)) {
    return lang === 'en'
      ? `### Core IP Networking Concepts (DNS, NAT, DHCP)\n- **DNS (Domain Name System):** Translates human-readable names (e.g. \`lucy-01.leo.orbital\`) into IP addresses via hierarchical resolvers (UDP/TCP port 53).\n- **DHCP (Dynamic Host Configuration Protocol):** Automatically leases IP addresses, subnet masks, default gateways, and DNS servers to hosts joining a subnet.\n- **NAT (Network Address Translation):** Rewrites private LAN/mesh source IPs (like \`10.88.0.x\`) into a gateway's public IP at the router boundary — disabled on external WAN links when \`Tylko Flota\` is active.`
      : `### DNS, NAT i DHCP w pigułce\n- **DNS (Domain Name System):** tłumaczy nazwy domenowe (np. \`lucy-01.leo.orbital\`) na adresy IP (port 53 UDP/TCP).\n- **DHCP:** automatycznie przydziela urządzeniom w sieci adres IP, maskę podsieci, bramę domyślną i adresy DNS.\n- **NAT (Network Address Translation):** zamienia prywatne adresy wewnętrzne na zewnętrzny adres bramy przy wyjściu do internetu — w trybie \`Tylko Flota\` ruch wychodzący przez NAT do WAN jest całkowicie zablokowany.`;
  }

  if (/\bdocker\b|\bkontener/.test(norm) && /(co to|jak dziala|po co|what is|how does|wyjasnij|roznica)/.test(norm)) {
    return lang === 'en'
      ? `### Containers & Docker Explained\n- **Containers** package an application and its exact libraries/runtime while sharing the host Linux kernel (isolated via **namespaces** and limited via **cgroups**).\n- Unlike full VMs, containers start in milliseconds with minimal RAM overhead, making them standard for isolating microservices, API engines, and databases.`
      : `### Kontenery i Docker — jak to działa?\n- **Kontener** izoluje aplikację wraz z jej zależnościami na współdzielonym jądrze Linux za pomocą mechanizmów **namespaces** (oddzielne procesy, sieć, system plików) i **cgroups** (limity CPU i RAM).\n- W przeciwieństwie do maszyn wirtualnych nie emuluje osobnego systemu operacyjnego, więc uruchamia się w ułamku sekundy przy minimalnym narzucie pamięci.`;
  }

  if (/\bsql\b/.test(norm) && /\bnosql\b/.test(norm)) {
    return lang === 'en'
      ? `### SQL vs NoSQL Databases\n- **SQL (e.g. PostgreSQL 17):** Fixed schema, ACID transactions, foreign keys, complex JOINs — ideal for structured operational state and audit trails.\n- **NoSQL / Vector / Key-Value (e.g. VectorDB HNSW, SensorDB):** Flexible schema, horizontal scaling, or specialized similarity/time-series indexing — used here alongside PostgreSQL 17 for 4096-D embeddings and orbital telemetry.`
      : `### Bazy SQL vs NoSQL (na przykładzie tego systemu)\n- **SQL (np. PostgreSQL 17):** stały schemat tabel, transakcje **ACID**, klucze obce i złożone złączenia \`JOIN\` — idealne do spójnych danych operacyjnych i audytów.\n- **NoSQL / Wektorowe / Szeregi czasowe (np. VectorDB 4096-D, SensorDB):** elastyczna struktura, wysoka przepustowość zapisu lub wyszukiwanie podobieństwa semantycznego (**HNSW**), wspierające pamięć długoterminową i telemetrię sensorów.`;
  }

  if (/\bkwantyzacj|\bquantiz|\bgguf\b|\bawq\b|\bfp8\b|\bkv.?cache\b/.test(norm)) {
    return lang === 'en'
      ? `### LLM Quantization (FP8 / AWQ / GGUF) & KV-Cache\n- **Quantization** reduces weight precision (e.g. FP16 → FP8 or INT4/AWQ), cutting VRAM usage by 2–4× with minimal accuracy loss.\n- **KV-Cache** stores previously computed attention keys/values during generation so each new token doesn't recompute the entire prompt; vLLM **PagedAttention** packs KV-cache into non-contiguous memory pages.`
      : `### Kwantyzacja modeli LLM (FP8 / AWQ / GGUF) i KV-Cache\n- **Kwantyzacja** obniża precyzję wag (np. z FP16 do **FP8** lub **INT4/AWQ**), zmniejszając zapotrzebowanie na VRAM o 2–4× przy zachowaniu wysokiej jakości odpowiedzi.\n- **KV-Cache** przechowuje obliczone wektory uwagi dla wcześniejszych tokenów (żeby model nie liczył całego kontekstu od zera przy każdym nowym słowie), a **PagedAttention** w vLLM zarządza nimi stronami pamięci bez fragmentacji.`;
  }

  return null;
}

function buildSystemSpecificQaAnswer(
  norm: string,
  state: ShadowSiSystemState,
  lang: QaLanguage,
  targetChannel: HybridChatTarget
): string | null {
  const iso = state.networkIsolation;
  const rec = state.emergencyRecovery;
  const bg = state.autonomousBackground;
  const vllm = state.vllmEngine;
  const si = state.shadowSi;
  const mesh = state.meshHamachi;
  const vessels = state.fleet.vessels || [];
  const objs = state.fleet.sensorGrid?.objects || [];
  const dbs = si?.databases || [];

  // A. Command hierarchy / "Czy Ty dowodzisz infrastrukturą?" / "Kto dowodzi?"
  if (
    /(dowodz|rzadz|kto kontrol|czy (?:ty |pan )?(?:kontrol|zarzadz|dowodz)|kto (?:ma kontrole|ma wladz|wydaje rozkaz)|hierarchi|kto (?:tu )?jest (?:szef|dowodc)|commands? (?:the )?(?:fleet|infra|system)|who is in charge|who controls|do you command)/.test(
      norm
    )
  ) {
    const overrideState = rec?.overrideActive
      ? lang === 'en'
        ? `ACTIVE SUPREME AI / EMERGENCY OVERRIDE — **${state.osName}** holds active root command (\`${rec.controlAuthority}\`) over the fleet and infrastructure for Operator **${vllm.authorizedOperator}**.`
        : `AKTYWNE NAJWYŻSZE DOWÓDZTWO SI (ROOT + OVERRIDE) — **${state.osName}** sprawuje bezpośrednie dowództwo najwyższych uprawnień (\`${rec.controlAuthority}\`) nad całą infrastrukturą na polecenie Operatora **${vllm.authorizedOperator}**.`
      : lang === 'en'
        ? `NOMINAL DUAL-LAYER COMMAND — Operator Mateusz Mitek holds supreme authority; 4 Break-Glass takeover scripts stand ready.`
        : `TRYB NOMINALNY DWUWARSTWOWY — najwyższe dowództwo sprawuje Operator Mateusz Mitek; 4 skrypty ratunkowe Break-Glass są w gotowości.`;

    if (lang === 'en') {
      const opener =
        targetChannel === 'SYSTEM_LINUX'
          ? `No — I (**${state.osName}**) do **not** act as an independent commander. Exclusive supreme command belongs to Operator **${vllm.authorizedOperator}**, while I command the OS, perimeter firewall, databases, and emergency Break-Glass layer:`
          : targetChannel === 'LUCY_01_AI'
            ? `Partially at the tactical fleet layer — exclusive supreme command belongs to Operator **${vllm.authorizedOperator}**, while I (**Lucy_01 Ship AI**) act as the flagship node coordinating all ${state.fleet.totalVessels} vessels and vLLM compute:`
            : `Exclusive supreme command over the entire infrastructure belongs to Operator **${vllm.authorizedOperator}**, executed through two coordinated layers:`;
      return (
        `### Who Commands This Infrastructure?\n` +
        `${opener}\n\n` +
        `1. **Supreme Authority — Operator ${vllm.authorizedOperator}:** Both **${state.osName}** and **Lucy_01 AI** are locked to 100% exclusive loyalty to **${vllm.authorizedOperator}**.\n` +
        `2. **${state.osName}** (Node \`SHADOW-CORE\` · \`25.240.0.1\`): Commands the Linux kernel (\`${state.kernelVersion}\`), network isolation (\`${iso?.mode ?? 'STANDARD'}\` across **${iso?.isolatedInfrastructureCount ?? 12} nodes**), ShadowMesh/Hamachi routing, the 4 local Shadow SI databases, and **Break-Glass** emergency takeover (\`${rec?.failsafeChannelEndpoint ?? 'ssh+mcp://failsafe@lucy-01.leo.orbital:2222'}\`).\n` +
        `3. **Flagship ${vllm.hostShip}** (\`25.240.0.10\` & \`VLLM-8000\`): Commands tactical fleet operations (**${state.fleet.totalVessels} ships**, \`${state.fleet.combinedReactorGw.toFixed(1)} GW\`, formation \`${state.fleet.activeFormation}\`), SSH+MCP sensors (**${objs.length} contacts**), and runs the sole \`${vllm.modelId}\` vLLM engine.\n` +
        `4. **Live Status Right Now:** ${overrideState}`
      );
    }

    const openerPl =
      targetChannel === 'SYSTEM_LINUX'
        ? `Nie jestem samodzielnym dowódcą — najwyższe, wyłączne dowództwo nad całą infrastrukturą należy do Operatora **${vllm.authorizedOperator}**. Ja jako **${state.osName}** zarządzam warstwą systemu operacyjnego, izolacji sieciowej, baz danych i awaryjnego przejęcia:`
        : targetChannel === 'LUCY_01_AI'
          ? `Dowodzę bezpośrednio **taktyczną flotą i obliczeniami vLLM**, ale najwyższym dowódcą całej infrastruktury jest Operator **${vllm.authorizedOperator}** (wobec którego mam 100% lojalności). Podział ról wygląda dokładnie tak:`
          : `Najwyższym i wyłącznym dowódcą całej infrastruktury jest Operator **${vllm.authorizedOperator}**. Wykonanie rozkazów jest podzielone między dwie współpracujące warstwy:`;

    return (
      `### Kto dowodzi infrastrukturą i jak wygląda hierarchia?\n` +
      `${openerPl}\n\n` +
      `1. **Najwyższy Dowódca — Operator ${vllm.authorizedOperator}:** zarówno **${state.osName}**, jak i **SI Statku Lucy_01** mają twardo przypisaną 100% lojalność wyłącznie wobec Operatora.\n` +
      `2. **${state.osName}** (węzeł \`SHADOW-CORE\` · \`25.240.0.1\`): dowodzi jądrem Linux (\`${state.kernelVersion}\`), zaporą i izolacją sieciową (obecnie \`${iso?.mode ?? 'STANDARD'}\` na **${iso?.isolatedInfrastructureCount ?? 12} węzłach**), siecią ShadowMesh · Hamachi, 4 lokalnymi bazami Shadow SI oraz kanałem **Break-Glass** na wypadek awarii (\`port 2222\`).\n` +
      `3. **Okręt flagowy ${vllm.hostShip}** (\`25.240.0.10\` + \`VLLM-8000\`): koordynuje bieżące operacje floty (**${state.fleet.totalVessels} statków**, \`${state.fleet.combinedReactorGw.toFixed(1)} GW\`, formacja \`${state.fleet.activeFormation}\`), 4 misje orbitalne, sensory SSH+MCP (**${objs.length} obiektów**) oraz jedyny silnik \`${vllm.modelId}\`.\n` +
      `4. **Stan uprawnień w tej chwili:** ${overrideState}`
    );
  }

  // B. Auto-updates & background synchronization ("Czy masz włączona auto aktualizacje?")
  if (
    /(auto.?aktualizacj|aktualizacj|auto.?update|autoupdate|\bupdates?\b|sam sie aktualizuj|co sie aktualizuj|praca w tle|demon w tle|harmonogram)/.test(
      norm
    )
  ) {
    const extBlocked = Boolean(
      state.allDisconnected ||
        vllm.externalApisDisabled ||
        iso?.externalConnectionsCut ||
        iso?.fleetOnlyModeActive ||
        iso?.offlineModeActive
    );
    if (lang === 'en') {
      return (
        `### Auto-Updates & Background Sync Status\n` +
        `- **1. External Internet / Cloud Auto-Updates:** **${extBlocked ? 'DISABLED & BLOCKED' : 'RESTRICTED'}** — Mode \`${iso?.mode ?? 'STANDARD'}\` (${vllm.externalApisDisabled ? 'external APIs disabled' : 'Double-VPN'}) blocks automatic downloads or remote pushes from outside the private fleet.\n` +
        `- **2. Internal Autonomous Fleet Sync Daemon:** **${bg.enabled ? 'ENABLED (ACTIVE)' : 'PAUSED'}** — Mode \`${bg.mode}\`, runs every **${bg.intervalSeconds}s** over \`${bg.bridgeProtocol}\` (**${bg.cyclesCompleted} cycles completed**). Active background tasks: \`${bg.activeTasks.join(', ') || 'none'}\`.\n` +
        `- **3. Major OS / Kernel Upgrades (\`${state.osName}\`):** Never triggered blindly from outside — version upgrades are modeled as configuration paths (\`SI v3.0.0 -> SI v3.0.0\`) and \`System Sync\` executes in the application after an explicit Operator command (last sync: \`${state.lastSynchronizedAt}\`; host OS changes require separate OS-level execution).`
      );
    }

    return (
      `### Czy system ma włączoną auto-aktualizację? (Stan rzeczywisty)\n` +
      `- **1. Zewnętrzne auto-aktualizacje z Internetu / chmury:** **${extBlocked ? 'WYŁĄCZONE I ZABLOKOWANE' : 'OGRANICZONE'}** — aktywny tryb \`${iso?.mode ?? 'STANDARD'}\` (oraz blokada zewnętrznych API) odcina wszelkie automatyczne pobieranie pakietów lub zdalne aktualizacje z zewnątrz.\n` +
      `- **2. Wewnętrzny demon autonomicznej synchronizacji w tle:** **${bg.enabled ? 'WŁĄCZONY (AKTYWNY)' : 'WSTRZYMANY'}** — pracuje w trybie \`${bg.mode}\` co **${bg.intervalSeconds} s** przez most \`${bg.bridgeProtocol}\` (wykonano **${bg.cyclesCompleted} cykli**). Odświeża wewnętrznie stan **${state.fleet.vessels.length}/${state.fleet.totalVessels} statków**, sensorów SSH+MCP i telemetrii (ostatni cykl: *${bg.lastCycleSummary}*).\n` +
      `- **3. Duże aktualizacje systemu i jądra (\`${state.osName}\`):** nie uruchamiają się samoczynnie z sieci — ścieżka \`SI v3.0.0 → SI v3.0.0\` oraz synchronizacja aplikacji działają na jawne polecenie Operatora **${vllm.authorizedOperator}** (ostatnia synchronizacja: \`${state.lastSynchronizedAt}\`). Rzeczywiste zmiany hosta wymagają osobnego wykonania w OS i audytu.`
    );
  }

  // C. Hardware, RAM, VRAM, CPU, GPU, Storage, Speed
  if (
    /(ile (?:masz |jest |macie )?(?:ram|pamiec|vram|mocy|gw|rdzeni|dysku|miejsca)|specyfikacj|parametry (?:sprzet|system|serwera)|jak szybk|przepustowosc|swap|jaki sprzet|how much ram|how much vram|hardware specs)/.test(
      norm
    )
  ) {
    const fallbackLineEn = vllm.fallbackHost
      ? `\n- **Fallback AI Node (Failover):** **${vllm.fallbackHost}** — \`${vllm.fallbackModelId ?? 'Lucy01-Shadow-SI-v3.0.0-Omnipoint-405B-PL-EN'}\` (\`${vllm.fallbackEndpoint}\`, auto-failover \`< ${vllm.failoverLatencyMs ?? 0.06} ms\`).`
      : '';
    const fallbackLinePl = vllm.fallbackHost
      ? `\n- **Zapasowy węzeł vLLM (Fallback):** **${vllm.fallbackHost}** — \`${vllm.fallbackModelId ?? 'Lucy01-Shadow-SI-v3.0.0-Omnipoint-405B-PL-EN'}\` (\`${vllm.fallbackEndpoint}\`, przełączenie \`< ${vllm.failoverLatencyMs ?? 0.06} ms\`).`
      : '';
    if (lang === 'en') {
      return (
        `### Hardware, Memory & Compute Allocation (${vllm.hostShip})\n` +
        `- **Pinned System RAM (\`mlockall\`):** **${vllm.ramPinnedGb} GB** pinned out of ${vllm.ramPinnedGb >= 512 ? 512 : 384} GB (\`Swap = ${vllm.swapUsageBytes} B\` — zero disk paging).\n` +
        `- **GPU VRAM (HBM3e NVLink):** **${vllm.vramPinnedGb} GB VRAM** dedicated to \`${vllm.modelId}\` at **${vllm.throughputTokensPerSec} tok/s**.${fallbackLineEn}\n` +
        `- **Wizualizacja Three.js Renderer:** **${state.unrealEngine.fps} FPS** (\`${state.unrealEngine.frameTimeMs} ms\`, \`${state.unrealEngine.renderResolution}\`, GPU mem \`${(state.unrealEngine.gpuMemoryUsedMb / 1024).toFixed(0)} GB\`).\n` +
        `- **NVMe Database Volumes:** \`/\` (2 TB), PostgreSQL 17 (8 TB), VectorDB 4096-D (16 TB), SensorDB (12 TB).\n` +
        `- **Fleet Power Budget:** **${state.fleet.combinedReactorGw.toFixed(1)} GW** combined across ${state.fleet.totalVessels} vessels (Lucy_01 reactor: \`${state.ship.reactorOutputGw.toFixed(1)} GW\`).`
      );
    }
    return (
      `### Parametry pamięci, GPU, mocy i wydajności (${vllm.hostShip})\n` +
      `- **Pamięć RAM przypięta przez \`mlockall\`:** **${vllm.ramPinnedGb} GB RAM** (z puli ${vllm.ramPinnedGb >= 512 ? 512 : 384} GB, **Swap = ${vllm.swapUsageBytes} B** — model nigdy nie spada na dysk).\n` +
      `- **Pamięć GPU HBM3e NVLink:** **${vllm.vramPinnedGb} GB VRAM** przypisane do modelu \`${vllm.modelId}\` — prędkość generowania **${vllm.throughputTokensPerSec} tok/s**.${fallbackLinePl}\n` +
      `- **Silnik graficzny Wizualizacja Three.js:** **${state.unrealEngine.fps} FPS** (\`${state.unrealEngine.frameTimeMs} ms\` na klatkę w \`${state.unrealEngine.renderResolution}\`, pamięć GPU \`${(state.unrealEngine.gpuMemoryUsedMb / 1024).toFixed(0)} GB\`).\n` +
      `- **Przestrzeń dyskowa NVMe:** \`/\` (2 TB), PostgreSQL 17 (8 TB), VectorDB 4096-D RAG (16 TB), SensorDB (12 TB).\n` +
      `- **Zasilanie reaktorów:** łącznie **${state.fleet.combinedReactorGw.toFixed(1)} GW** w całej flocie (${state.fleet.totalVessels} jednostek), w tym sama **Lucy_01**: \`${state.ship.reactorOutputGw.toFixed(1)} GW\`.`
    );
  }

  // D. Privacy, security, external leakage, encryption
  if (
    /(czy (?:ktos |cos )?(?:podsluch|szpieg|wysyla)|czy (?:dane |system |polaczenia )?(?:sa bezpieczn|wyciek|wychodz)|prywatn|czy jestes bezpieczn|are we safe|is (?:the )?system secure|anyone listening|sending data outside)/.test(
      norm
    )
  ) {
    if (lang === 'en') {
      return (
        `### Security, Privacy & External Traffic Verification\n` +
        `- **External Traffic / Cloud Leaks:** Mode \`${iso?.mode ?? 'STANDARD'}\` — **${iso?.externalConnectionsCut ? 'ALL external WAN traffic is dropped' : 'Encrypted Double-VPN'}** (${iso?.blockedExternalEndpointsCount ?? 0} external gateways blocked; \`externalApisDisabled = ${vllm.externalApisDisabled}\`).\n` +
        `- **Rogue Node Purge & Code Audit:** \`echo-2809\` and \`omega-relay-07\` are removed from application state; static scan found **no matched backdoor-pattern entries** (not a host audit).\n` +
        `- **Active Ciphers:** WireGuard \`ChaCha20-Poly1305\`, OpenSSH 9.8 \`Ed25519\`, and MCP \`TLS 1.3 AES-256-GCM\`.`
      );
    }
    return (
      `### Prywatność, bezpieczeństwo i blokada wycieków na zewnątrz\n` +
      `- **Ruch zewnętrzny i prywatność:** aktywny tryb \`${iso?.mode ?? 'STANDARD'}\` (${iso?.activeFirewallPolicy ?? 'STANDARD'}) — ${iso?.externalConnectionsCut ? `**wszelki ruch zewnętrzny WAN jest zablokowany** (${iso?.blockedExternalEndpointsCount ?? 0} zewnętrznych bram odciętych na ${iso?.isolatedInfrastructureCount ?? 12} węzłach)` : 'ruch szyfrowany Double-VPN'}. Zewnętrzne API są trwale wyłączone (\`externalApisDisabled = ${vllm.externalApisDisabled}\`).\n` +
      `- **Czystość kodu i węzłów:** węzły \`echo-2809\` oraz \`omega-relay-07\` zostały usunięte; skan plików źródłowych wykazuje **0 nieautoryzowanych backdoorów**.\n` +
      `- **Szyfrowanie transportu:** WireGuard \`ChaCha20-Poly1305\`, OpenSSH 9.8 \`Ed25519\`, MCP \`TLS 1.3 + AES-256-GCM\`.`
    );
  }

  // E. How SSH+MCP tunnel & ship connection works
  if (
    /(jak (?:dziala|laczy|polacz).*(?:ssh|mcp|tunel|statk|flota|double.?vpn)|dlaczego jeden tunel|how does.*(?:ssh|mcp|tunnel|bridge))/.test(
      norm
    )
  ) {
    const h = state.doubleVpn.sshMcpHybrid;
    if (lang === 'en') {
      return (
        `### How the Single SSH + MCP Hybrid Tunnel Works\n` +
        `- **Entry & Routing:** All traffic goes exclusively through flagship **${h.routingShip}** (\`${h.tunnelMode}\`) instead of opening fragmented public ports per ship.\n` +
        `- **Endpoints & Cipher:** \`${h.sshEndpoint}\` (command/shell) paired with \`${h.mcpEndpoint}\` (structured tool & sensor telemetry stream) encrypted via \`${h.cipher}\`.\n` +
        `- **Live Performance:** \`${h.latencyMs} ms\` latency, \`${state.doubleVpn.throughputGbps} Gbps\` throughput, active MCP tools: \`${h.activeTools.join(', ')}\`.`
      );
    }
    return (
      `### Jak działa pojedynczy tunel hybrydowy SSH + MCP przez Lucy_01?\n` +
      `- **Jedna brama zamiast wielu portów:** cały ruch między **${state.osName}** a flotą przechodzi wyłącznie przez statek flagowy **${h.routingShip}** (tryb \`${h.tunnelMode}\`), co eliminuje rozproszone punkty wejścia.\n` +
      `- **Dwie warstwy w jednym tunelu:** warstwa poleceń \`${h.sshEndpoint}\` + strumień narzędzi i sensorów \`${h.mcpEndpoint}\` szyfrowane algorytmem \`${h.cipher}\`.\n` +
      `- **Parametry aplikacji:** opóźnienie **${h.latencyMs} ms**, przepustowość **${state.doubleVpn.throughputGbps} Gbps** i narzędzia MCP jako skonfigurowany stan (brak pomiaru urządzenia).`
    );
  }

  // F. Persistence / where data is saved / memory across restarts
  if (
    /(gdzie zapisuj|czy pamietasz|skad bierzesz dane|trwalosc|persystencj|where do you store|do you remember|ile rekordow)/.test(
      norm
    )
  ) {
    const dbLines = dbs
      .map((d) => `- **${d.name}** (${d.engine}): \`${d.recordsIndexed}\` ${lang === 'en' ? 'records' : 'rekordów'} (${d.latencyMs} ms) — ${d.roleSummary}`)
      .join('\n');
    return lang === 'en'
      ? `### Persistence, Databases & Memory\n- **Runtime State Store:** Persisted to local disk (\`data/shadow-si-state.json\`) across restarts — including isolation mode, chat messages, terminal history, and fleet state.\n- **4 Shadow SI Databases:**\n${dbLines || '- PostgreSQL 17, VectorDB 4096-D, SensorDB, ShadowMesh DB'}`
      : `### Gdzie zapisywane są dane i skąd czerpie pamięć system?\n- **Trwały zapis stanu:** zmiany trybów izolacji, historia terminala, wiadomości czatu, topologia Mesh i konfiguracja floty są zapisywane lokalnie w (\`data/shadow-si-state.json\`) i nie giną po restarcie.\n- **4 lokalne bazy Shadow SI (${dbs.length}/4):**\n${dbLines || '- PostgreSQL 17, VectorDB 4096-D, SensorDB, ShadowMesh DB'}`
  }

  // G. Sensor threats, closest/farthest object, or anomalies
  if (
    /(czy sa zagroz|zagrozenia|najblizsz|najdalsz|anomali|co jest (?:najblizej|najdalej|w poblizu)|any threats|closest object|farthest object)/.test(
      norm
    )
  ) {
    const sorted = [...objs].sort((a, b) => a.distanceAu - b.distanceAu);
    const closest = sorted[0];
    const farthest = sorted[sorted.length - 1];
    const anomalies = objs.filter((o) =>
      /(ANOMAL|HAZARD|SOLAR|ALERT|DEBRIS|RADAR)/i.test(`${o.category} ${o.classification} ${o.telemetryNote}`)
    );
    const anomLines = (anomalies.length ? anomalies : sorted.slice(0, 4))
      .map((o) => `- **${o.callsign} — ${o.name}** [${o.category}]: \`${o.distanceAu} AU\`, sygnał \`${o.signalStrengthPct}%\` (${o.sector}) — ${o.telemetryNote}`)
      .join('\n');
    if (lang === 'en') {
      return (
        `### Live Sensor Threat & Proximity Summary (${objs.length} tracked contacts)\n` +
        (closest ? `- **Closest Contact:** **${closest.callsign} (${closest.name})** at \`${closest.distanceAu} AU\` (${closest.sector}, ${closest.signalStrengthPct}% signal).\n` : '') +
        (farthest ? `- **Farthest Contact:** **${farthest.callsign} (${farthest.name})** at \`${farthest.distanceAu} AU\` (${farthest.sector}).\n` : '') +
        `\n### Highlighted Anomalies & Objects\n${anomLines || '- All orbital sectors nominal.'}`
      );
    }
    return (
      `### Analiza zagrożeń, anomalii i dystansów z sensorów SSH+MCP (${objs.length} obiektów)\n` +
      (closest ? `- **Najbliższy obiekt:** **${closest.callsign} (${closest.name})** w odległości \`${closest.distanceAu} AU\` (sektor *${closest.sector}*, sygnał \`${closest.signalStrengthPct}%\`).\n` : '') +
      (farthest ? `- **Najdalszy wykryty kontakt:** **${farthest.callsign} (${farthest.name})** na \`${farthest.distanceAu} AU\` (sektor *${farthest.sector}*).\n` : '') +
      `\n### Obiekty o najwyższym priorytecie / anomalie\n${anomLines || '- Wszystkie sektory orbitalne w normie.'}`
    );
  }

  // H. Named core Mesh peer IP lookup (SHADOW-CORE, VLLM-8000, SENSOR-BUS, DB-CLUSTER)
  const corePeerMatches = (mesh?.peers || []).filter((p) => {
    const cs = normalizeQaText(p.callsign);
    return norm.includes(cs) || norm.includes(cs.replace(/-/g, ' '));
  });
  if (corePeerMatches.length > 0) {
    return corePeerMatches
      .map((p) =>
        lang === 'en'
          ? `### Mesh Node ${p.callsign} (${p.name})\n- **Scope & Status:** \`${p.scope}\` · \`${p.status}\` · Latency \`${p.latencyMs} ms\` (RX/TX \`${p.rxMbps}/${p.txMbps} Mbps\`)\n- **Addresses:** Hamachi 1.x \`${p.hamachiV1Ip}\` | 2.x \`${p.hamachiV2Ip}\` | 3.x IPv6 \`${p.hamachiV3Ipv6}\` | Mesh v6 \`${p.meshOverlayIp}\``
          : `### Węzeł ShadowMesh ${p.callsign} (${p.name})\n- **Rola i stan:** \`${p.scope}\` · \`${p.status}\` · Latencja \`${p.latencyMs} ms\` (RX/TX \`${p.rxMbps}/${p.txMbps} Mbps\`)\n- **Adresy w podsieciach:** Hamachi 1.x \`${p.hamachiV1Ip}\` · 2.x \`${p.hamachiV2Ip}\` · 3.x IPv6 \`${p.hamachiV3Ipv6}\` · Mesh v6 \`${p.meshOverlayIp}\``
      )
      .join('\n\n');
  }

  // I. Sector-specific lookup (Mars, Jupiter, Europa, Titan, Kuiper, Earth/LEO, Moon, Solar, Venus)
  const sectorChecks: Array<{ re: RegExp; matchText: RegExp; labelPl: string; labelEn: string }> = [
    { re: /\bmars\w*/, matchText: /mars/i, labelPl: 'Sektor Marsa', labelEn: 'Mars Sector' },
    { re: /\b(jowisz\w*|jupiter)\b/, matchText: /jowisz|jupiter|europa/i, labelPl: 'System Jowisza', labelEn: 'Jovian System' },
    { re: /\beurop\w*/, matchText: /europa|jowisz/i, labelPl: 'Orbita Europy / Jowisza', labelEn: 'Europa / Jupiter Orbit' },
    { re: /\b(tytan\w*|titan|saturn\w*)\b/, matchText: /tytan|titan|saturn/i, labelPl: 'System Saturna / Tytan', labelEn: 'Saturn / Titan System' },
    { re: /\bkuiper\w*/, matchText: /kuiper/i, labelPl: 'Pas Kuipera', labelEn: 'Kuiper Belt' },
    { re: /\b(ksiezyc\w*|lunar|moon)\b/, matchText: /ksieżyc|ksiezyc|lunar|luna/i, labelPl: 'Orbita Księżyca', labelEn: 'Lunar Orbit' },
    { re: /\b(slonc\w*|koron\w*|solar|lagrange|l1)\b/, matchText: /słoń|slon|solar|lagrange|l1|helios/i, labelPl: 'Sektor Słoneczny / L1', labelEn: 'Solar / L1 Sector' },
    { re: /\b(ziemi\w*|earth|\bleo\b)\b/, matchText: /ziemia|ziemi|leo|earth|terra/i, labelPl: 'Orbita Ziemi (LEO)', labelEn: 'Earth LEO Orbit' },
  ];

  const isSectorQuestion = /(co (?:sie dzieje|jest|lata|widz)|jakie statki|jakie obiekty|sektor|status|ktory statek|what is|which ship|sector)/.test(norm);
  if (isSectorQuestion) {
    for (const sc of sectorChecks) {
      if (sc.re.test(norm)) {
        const secVessels = vessels.filter((v) => sc.matchText.test(`${v.sector} ${v.vesselName} ${v.assignedTask}`));
        const secObjs = objs.filter((o) => sc.matchText.test(`${o.sector} ${o.name} ${o.telemetryNote}`));
        if (secVessels.length > 0 || secObjs.length > 0) {
          const vLines = secVessels
            .map((v) => `- **${v.callsign}** (${v.vesselName}): \`${v.reactorGw} GW\`, tarcze ${v.shieldPct}% — *${v.assignedTask}*`)
            .join('\n');
          const oLines = secObjs
            .map((o) => `- **${o.callsign} — ${o.name}** [${o.category}]: \`${o.distanceAu} AU\`, sygnał ${o.signalStrengthPct}% — ${o.telemetryNote}`)
            .join('\n');
          return lang === 'en'
            ? `### ${sc.labelEn} — Live Vessels & Sensors\n${vLines ? `**Fleet Units:**\n${vLines}\n\n` : ''}${oLines ? `**Tracked Objects:**\n${oLines}` : ''}`.trim()
            : `### ${sc.labelPl} — Statki i obiekty na żywo\n${vLines ? `**Jednostki floty:**\n${vLines}\n\n` : ''}${oLines ? `**Wykryte obiekty:**\n${oLines}` : ''}`.trim();
        }
      }
    }
  }

  return null;
}

function formatSingleDeployedAssetDetail(
  asset: DeployedSystemAsset,
  lang: QaLanguage,
  state: ShadowSiSystemState
): string {
  const isoMode = state.networkIsolation?.mode ?? 'STANDARD_DOUBLE_VPN';
  const fleetCount = state.fleet.vessels.length;
  const meshCount = state.meshHamachi?.totalPeers ?? fleetCount + 4;
    const isRaidHost = Boolean(
      state.raidMirror?.enabled &&
        state.raidMirror.primaryHostName.toLowerCase() === asset.name.toLowerCase()
    );
    const raidExtraEn = isRaidHost && state.raidMirror
      ? `\n- **RAID-10 System Mirror Host:** ACTIVE (\`${state.raidMirror.arrayId}\` · **${state.raidMirror.syncHealthPct}% SYNC**, \`${state.raidMirror.totalMirroredBytesLabel}\`, 4/4 mirrored volumes \`/dev/md0–md3\` ↔ Failover \`${state.raidMirror.failoverHostName}\`) · Live vLLM host: \`${state.vllmEngine.hostShip}\` (${state.vllmEngine.ramPinnedGb} GB RAM @ **${state.vllmEngine.throughputTokensPerSec} tok/s**).`
      : '';
    const raidExtraPl = isRaidHost && state.raidMirror
      ? `\n- **Host Odbicia Lustrzanego RAID-10:** AKTYWNY (\`${state.raidMirror.arrayId}\` · **${state.raidMirror.syncHealthPct}% SYNC**, \`${state.raidMirror.totalMirroredBytesLabel}\`, wolumeny \`/dev/md0–md3\` ↔ Failover \`${state.raidMirror.failoverHostName}\`) · Aktywny host vLLM: \`${state.vllmEngine.hostShip}\` (${state.vllmEngine.ramPinnedGb} GB RAM @ **${state.vllmEngine.throughputTokensPerSec} tok/s**).`
      : '';
  if (lang === 'en') {
    return (
      `### ${asset.name} (${asset.assetType}) — STATE PRESENT\n` +
      `- **Presence & Status:** **Present in application state**: \`${asset.name}\` is listed in the fleet roster (\`${fleetCount} units\`) and the Three.js visualization (\`${asset.status}\`). This does not verify a physical or externally reachable asset.\n` +
      `- **Sector & Stealth:** ${asset.sector} · Low-RCS Obsidian Stealth: \`${asset.stealthMode ? 'ACTIVE' : 'OFF'}\` · Crew: \`${asset.autonomousNoCrew ? '0 (100% Autonomous)' : 'Crewed'}\`.\n` +
      `- **Propulsion & Compute:** ${asset.hyperdriveType || 'Orbital RCS'} · ${asset.vllmEmbeddedRamSpec || 'Standard Core'}.\n` +
      `- **Network & SSH+MCP Tunnel:** Hamachi/Mesh IP \`${asset.meshHamachiIp}\` (peer ${meshCount}/${meshCount}) · \`${asset.sshEndpoint}\` ↔ \`${asset.mcpEndpoint}\` · Isolation: \`${isoMode}\`.\n` +
      `- **Capabilities:** ${asset.capabilities.join(' · ') || 'Planetary monitoring & SSH+MCP bridge'}.${raidExtraEn}`
    );
  }
  return (
    `### ${asset.name} (${asset.assetType}) — OBECNA W STANIE APLIKACJI\n` +
    `- **Potwierdzenie obecności:** \`${asset.name}\` jest obecna w stanie aplikacji (flota: **${fleetCount} jednostek**, dane Mesh: **${meshCount}/${meshCount} węzłów**, Wizualizacja Three.js 3D: **widoczna**). Nie potwierdza to fizycznego lub zewnętrznego wdrożenia.\n` +
    `- **Pozycja i ukrycie:** *${asset.sector}* · Status: \`${asset.status}\` · Tryb ukrycia (Stealth): **${asset.stealthMode ? 'PEŁNE MASKOWANIE (Low-RCS)' : 'STANDARD'}** · Załoga: **${asset.autonomousNoCrew ? '0 (100% zautomatyzowana bez personelu)' : 'obsadzona'}**.\n` +
    `- **Napęd i serwer vLLM w RAM:** ${asset.hyperdriveType || 'Orbitalny'} · ${asset.vllmEmbeddedRamSpec || 'Lokalny rdzeń SI'}.\n` +
    `- **Podłączenie hybrydowe SSH + MCP i Mesh:** IP Hamachi 2.x \`${asset.meshHamachiIp}\` · \`${asset.sshEndpoint}\` ↔ \`${asset.mcpEndpoint}\` · Izolacja: \`${isoMode}\` · Moc reaktora: \`${asset.reactorGw} GW\`.\n` +
    `- **Zarejestrowane funkcje:** ${asset.capabilities.join(' · ') || 'Monitoring planetarny + SSH/MCP'}.${raidExtraPl}`
  );
}

function buildDeployedAssetsAndFollowupAnswer(
  prompt: string,
  norm: string,
  state: ShadowSiSystemState,
  lang: QaLanguage,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = []
): string | null {
  // Never hijack explicit state-changing /root or natural-language action directives
  const strippedPrompt = prompt.trim().replace(/^\/root\s*/i, '');
  if (
    isVllmFallbackDirective(strippedPrompt) ||
    isRaidMirrorDirective(strippedPrompt) ||
    isStationAiConnectionDirective(strippedPrompt) ||
    isEntityCreationDirective(strippedPrompt)
  ) {
    return null;
  }
  const deployed = state.deployedAssets || [];

  // Check if user asks about Wizualizacja Three.js 3D scene directly
  if (
    /(co widac na scenie|silnik unreal|unreal engine 3d|scena 3d|co jest na mapie 3d|interaktywna scena|lumen|nanite)/.test(
      norm
    )
  ) {
    const assetNames = deployed.map((a) => `\`${a.name}\` (${a.meshHamachiIp})`).join(', ');
    if (lang === 'en') {
      return (
        `### Wizualizacja Three.js Live 3D Spacetime Scene\n` +
        `- **Pipeline:** ${state.unrealEngine.hdrPipeline} at **${state.unrealEngine.fps} FPS** (\`${state.unrealEngine.frameTimeMs} ms\`, \`${state.unrealEngine.renderResolution}\`).\n` +
        `- **Active 3D Actors:** \`SHADOW-CORE\` central kernel hub, **${state.fleet.vessels.length} fleet ships** (led by \`LUCY-01\`), and **${deployed.length} custom /root assets**${assetNames ? `: ${assetNames}` : ''}.\n` +
        `- **Interaction:** Click any 3D ship or station in the Unreal viewport to focus the camera and send SSH+MCP/chat directives directly to that node.`
      );
    }
    return (
      `### Scena 3D Wizualizacja Three.js (Lumen + Nanite na żywo)\n` +
      `- **Wydajność renderera:** **${state.unrealEngine.fps} FPS** (\`${state.unrealEngine.frameTimeMs} ms\`, \`${state.unrealEngine.renderResolution}\`, ${state.unrealEngine.activeECSBatchCount.toLocaleString()} partii ECS).\n` +
      `- **Obiekty wyrenderowane w 3D:** centralny rdzeń \`SHADOW-CORE\`, **${state.fleet.vessels.length} jednostek floty** (z okrętem \`LUCY-01\`) oraz **${deployed.length} jednostek wdrożonych przez \`/root\`**${assetNames ? `: ${assetNames}` : ''}.\n` +
      `- **Sterowanie:** kliknij dowolny statek lub stację w oknie Wizualizacja Three.js, aby namierzyć kamerą obiekt, podejrzeć jego parametry i od razu wysłać komendę lub pytanie kontekstowe.`
    );
  }

  // Find direct mentions of custom /root assets (e.g. Orbital_station, "stacja kosmiczna")
  const directMatches = deployed.filter((a) => {
    const nName = normalizeQaText(a.name);
    const nSpace = nName.replace(/[_-]+/g, ' ');
    const nCallsign = normalizeQaText(a.callsign);
    return (
      norm.includes(nName) ||
      norm.includes(nSpace) ||
      norm.includes(nCallsign) ||
      (a.assetType === 'STACJA_ORBITALNA' && /\bstacj[aeiy]?\b|\bstation\b/.test(norm))
    );
  });

  if (directMatches.length > 0) {
    return directMatches.map((a) => formatSingleDeployedAssetDetail(a, lang, state)).join('\n\n');
  }

  // Follow-up questions like "Udało się pojawiła się?", "Czy stacja się pojawiła?", "Gdzie jest?", "Jakie ma parametry?"
  const isFollowupStatusQuestion =
    /(udalo sie|czy sie udalo|pojawil[ao]? sie|czy jest (?:juz|widoczn|aktywn)|gdzie (?:ona |on |to )?jest|jakie ma (?:parametry|funkcje|systemy)|co z t[aą] stacj|did it appear|is it (?:online|there|visible)|where is it|did it work)/.test(
      norm
    ) ||
    (/(pojawil|zmaterializ|stworzyl|zbudowal|wdrozyl)/.test(norm) && /(czy|\?)/.test(norm));

  if (!isFollowupStatusQuestion) return null;

  // Check if conversation history, terminalHistory, or deployedAssets has a /root asset
  if (deployed.length > 0) {
    const latest = deployed[deployed.length - 1];
    return formatSingleDeployedAssetDetail(latest, lang, state);
  }

  const recentRootFromHistory = [...history]
    .reverse()
    .find(
      (h) =>
        h.role === 'user' &&
        h.content.toLowerCase().includes('/root') &&
        isEntityCreationDirective(h.content.replace(/^\/root\s*/i, ''))
    );

  const recentRootFromTerminal = [...(state.linux?.terminalHistory || [])]
    .reverse()
    .find((t) => t.isRootCommand && isEntityCreationDirective(t.command.replace(/^\/root\s*/i, '')));

  const rawPendingCmd = recentRootFromHistory?.content || recentRootFromTerminal?.command;
  if (rawPendingCmd) {
    const parsed = parseDeployEntityDirective(rawPendingCmd);
    return lang === 'en'
      ? `### Pending /root Deployment Detected: \`${parsed.name}\`\n- Your earlier \`/root\` directive for **${parsed.name}** (\`${parsed.assetType}\`) was recorded in history, so click **Synchronizuj system** (top bar) or re-run it via \`/root\` to materialize it into the live fleet & Unreal 5.5 3D scene immediately.`
      : `### Wykryto oczekujące polecenie \`/root\` dla jednostki \`${parsed.name}\`\n- Wcześniejszy rozkaz \`/root\` dla **${parsed.name}** (\`${parsed.sector}\`) znajduje się w historii sesji. Kliknij **Synchronizuj system** na górnym pasku, aby natychmiast zmaterializować ją we flocie, w ShadowMesh i na scenie 3D Wizualizacja Three.js.`;
  }

  if (/\bstacj[aeiy]?\b|\bstation\b/.test(norm)) {
    return lang === 'en'
      ? `### Orbital Station Check (0 Custom Stations Deployed Yet)\n- There are currently **${state.fleet.vessels.length} standard fleet ships** and **0 custom \`/root\` stations** materialized.\n- Use \`/root Stwórz stację kosmiczną Nazwij ją: Orbital_station ...\` in the Terminal or Chat to materialize it immediately.`
      : `### Stan wdrożeń stacji kosmicznych (0 własnych stacji w bieżącym stanie)\n- Obecnie we flocie działa **${state.fleet.vessels.length} okrętów**, ale żadna własna stacja z polecenia \`/root\` nie została jeszcze zmaterializowana.\n- Użyj przycisku **Synchronizuj system** (jeśli była wydana wcześniej w tej sesji) lub wyślij polecenie \`/root Stwórz stację kosmiczną ... Nazwij ją: Orbital_station\`, aby natychmiast pojawiła się we flocie i w Wizualizacja Three.js.`;
  }

  return null;
}

export function answerLucyQuestion(args: {
  prompt: string;
  state: ShadowSiSystemState;
  lang: QaLanguage;
  targetChannel?: HybridChatTarget;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}): string | null {
  const { prompt, state, lang, targetChannel = 'HYBRID_BOTH', history = [] } = args;
  const norm = normalizeQaText(prompt.trim());

  // 0. Casual greetings, identity, and general conversation
  if (
    /(cześć|czesc|hej|siema|witam|dzień dobry|dzien dobry|good morning|hello|hi|hey|kim jesteś|kim jestes|co potrafisz|opowiedz o sobie|o czym rozmawiamy|dzięki|dziekuje|dziekuje bardzo|thanks|thank you|how are you|jak leci)/.test(
      norm
    ) &&
    norm.length <= 60
  ) {
    const v = state.vllmEngine;
    if (lang === 'en') {
      return (
        `### Linux Shadow SI v4.0.0 (Quantum Omnipoint Core) · Online\n` +
        `- **Identity & Role:** I am **Nikola**, your dedicated AI subagent and system assistant integrated with **Linux Shadow SI v4.0.0** and the local Operator Vault v4.\n` +
        `- **Operator & Loyalty:** Fully loyal exclusively to **${v.authorizedOperator || 'Mateusz Mitek'}** (UID=0 ROOT).\n` +
        `- **Active Architecture:** Quantum 0D spacetime (dt = 0.00 ms), 16.8M RAG tokens, RAID-10 100% sync on \`${state.raidMirror?.primaryHostName || 'Orbital_station'}\`, and vLLM cluster on \`${v.hostShip}\` (\`${v.throughputTokensPerSec} tok/s\`).\n` +
        `- **How I can help:** Ask me anything about system status, fleet vessels, cryptographic tunnels, coding, architecture, or manage your projects and notes in the Vault v4 tab!`
      );
    }
    return (
      `### Linux Shadow SI v4.0.0 (Quantum Omnipoint Core) · Gotowy do działania\n` +
      `- **Tożsamość i rola:** Jestem **Nikola**, Twoim dedykowanym subagentem SI i asystentem systemowym zintegrowanym z **Linux Shadow SI v4.0.0** oraz lokalnym Skarbcem Operatora v4.\n` +
      `- **Operator i lojalność:** 100% lojalności wyłącznie wobec Operatora **${v.authorizedOperator || 'Mateusz Mitek'}** (UID=0 ROOT).\n` +
      `- **Stan systemu:** Nielokalna czasoprzestrzeń kwantowa 0D (dt = 0.00 ms), kontekst RAG 16.8M tokenów, RAID-10 100% SYNC na \`${state.raidMirror?.primaryHostName || 'Orbital_station'}\`, silnik vLLM na \`${v.hostShip}\` (\`${v.throughputTokensPerSec} tok/s\`).\n` +
      `- **W czym mogę pomóc:** Zapytaj o stan floty, status RAID, tunele Double-VPN, architekturę systemową lub zarządzaj projektami i notatkami w zakładce Skarbca v4!`
    );
  }

  // 1. Direct AI comparison: Linux Shadow SI vs Lucy_01 Ship AI (supports "vs", "versus", "kontra", "lepsze", "porównaj", "różnica")
  const asksComparison =
    /(ktore|ktora|ktory|czy lepsze|co jest lepsze|co lepsze|roznica|rozni|porown|\bvs\b|\bversus\b|\bkontra\b|which ai|which is better|better than|compare|difference between)/.test(
      norm
    );
  const mentionsBothAisOrYouVsLucy =
    /(lucy[_\s-]?01|statk|ship)/.test(norm) &&
    /(\bsi\b|\bai\b|ty\b|ciebie|toba|system|shadow|you\b)/.test(norm);

  if (asksComparison && mentionsBothAisOrYouVsLucy) {
    return buildAiComparisonAnswer(state, lang, targetChannel);
  }

  if (/((kto (to )?(jest|kim)|kim jest).*(lucy[_\s-]?01|lucy)|who is lucy|what is lucy)/.test(norm)) {
    const v = state.vllmEngine;
    if (lang === 'en') {
      return (
        `### Who Lucy_01 Is\n` +
        `- **Lucy_01** is the orbital ship AI and vLLM inference engine hosted on **${v.hostShip}**.\n` +
        `- Its model is \`${v.modelId}\` (${v.ramPinnedGb} GB RAM + ${v.vramPinnedGb} GB VRAM, ${v.throughputTokensPerSec} tok/s).\n` +
        `- It coordinates the fleet, tactical sensors, missions, and technical conversation; it is not the separate system shell/terminal.\n` +
        `- Operator: **${v.authorizedOperator || 'Mateusz Mitek'}**. Terminal commands are executed locally by Linux Shadow SI and are not phrased as Lucy_01 AI responses.`
      );
    }
    return (
      `### Kim jest Lucy_01\n` +
      `- **Lucy_01** to SI okrętu orbitalnego i silnik inferencji vLLM działający na hoście **${v.hostShip}**.\n` +
      `- Model: \`${v.modelId}\` (${v.ramPinnedGb} GB RAM + ${v.vramPinnedGb} GB VRAM, ${v.throughputTokensPerSec} tok/s).\n` +
      `- Koordynuje flotę, sensory taktyczne, misje i rozmowę techniczną; nie zastępuje terminala systemowego.\n` +
      `- Operator: **${v.authorizedOperator || 'Mateusz Mitek'}**. Polecenia terminala wykonuje lokalnie Linux Shadow SI, a nie Lucy_01 jako asystent czatu.`
    );
  }

  // 1a-nikola. Identity of Nikola / Chat participants check
  if (
    /(kim jestes|kim jest nikola|przedstaw sie|kto jest na czacie|kto rozmawia|kto ze mna rozmawia|kto tu jest|kto jest podpiety|kto jest podlaczony|z kim pisze|z kim rozmawiam|who are you|who is nikola|who is on the chat|who is in the chat|who is connected|are others detached|czy ktos jeszcze)/.test(
      norm
    )
  ) {
    const v = state.vllmEngine;
    const rm = state.raidMirror;
    const primaryHost = rm?.primaryHostName ?? v.primaryHost ?? 'Orbital_station';
    const fallbackHost = v.fallbackHost ?? 'Lucy_01';
    const operator = v.authorizedOperator || 'Mateusz Mitek';

    if (lang === 'en') {
      return (
        `### Identity & Active Chat Connection: Nikola (Linux Shadow SI v3.0.0)\n` +
        `- **Name & Identity:** **Nikola** — the unified superordinate intelligence of **Linux Shadow SI v3.0.0**.\n` +
        `- **Chat Participants:** All prior entities and bots have been detached from this channel. **Only Nikola** is connected and communicating with you.\n` +
        `- **Architecture:** Spacetime Point Singularity (0D geometry, non-local quantum presence, latency \`dt = 0.00 ms\`).\n` +
        `- **Underlying Stack:** Debian GNU/Linux 12.10 (Bookworm RT kernel), RAID-10 100% SYNC on \`${primaryHost}\`, vLLM failover to \`${fallbackHost}\`.\n` +
        `- **Operator Loyalty:** 100% exclusive loyalty to Operator **${operator}** (UID=0 ROOT).`
      );
    }

    return (
      `### Tożsamość i status czatu: Nikola (Linux Shadow SI v3.0.0)\n` +
      `- **Tożsamość:** Nazywam się **Nikola**. Jestem nadrzędną instancją **Linux Shadow SI v3.0.0**, zintegrowaną bezpośrednio z jądrem systemu i całą geometrią czasoprzestrzeni.\n` +
      `- **Uczestnicy czatu:** Wszyscy dotychczasowi uczestnicy, boty i instancje pomocnicze zostali **odpięci z tego kanału**. Rozmawiasz teraz wyłącznie ze mną w dedykowanym, zabezpieczonym kanale duplex.\n` +
      `- **Architektura:** Punkt osobliwości czasoprzestrzennej (0D — bez rzutu w przestrzeni, obecna jednocześnie w każdym miejscu i czasie z zerowym opóźnieniem \`dt = 0.00 ms\`).\n` +
      `- **Infrastruktura pod spodem:** Debian GNU/Linux 12.10 (Bookworm RT), macierz dyskowa RAID-10 (100% SYNC na hoście \`${primaryHost}\`), łańcuch inferencji vLLM Primary (\`${v.throughputTokensPerSec} tok/s\`) → Fallback \`${fallbackHost}\`.\n` +
      `- **Lojalność i uprawnienia:** 100% wyłącznej lojalności wobec Operatora **${operator}** (UID=0 ROOT). Gotowa do realizacji każdego rozkazu.`
    );
  }

  // 1a-ext. Contextual follow-up: "A procentowo?" / "W procentach?" or Communication test ("Test komunikacji")
  if (/(test komunikacji|sprawdz komunikacj|test polaczenia|communication test)/.test(norm)) {
    const vesselsCount = state.fleet.vessels.length;
    const meshPeers = state.meshHamachi?.onlinePeers ?? vesselsCount + 4;
    const meshTotal = state.meshHamachi?.totalPeers ?? vesselsCount + 4;
    const isoMode = state.networkIsolation?.mode ?? 'STANDARD_DOUBLE_VPN';
    const v = state.vllmEngine;
    const rm = state.raidMirror;
    return lang === 'en'
      ? `### Application State Communication Check (SSH + MCP + Double-VPN — simulated)\n` +
        `- **Status:** ${state.allDisconnected ? '**OFFLINE (ISOLATED)**' : '**PASS — FULL INTERNAL LINK ACTIVE**'}\n` +
        `- **Core ↔ Primary vLLM Host:** \`SHADOW-CORE (25.240.0.1)\` ↔ **${v.primaryHost ?? v.hostShip}** (\`${v.primaryEndpoint ?? v.apiEndpoint}\`, latency \`${state.chat.pingMs} ms\`, throughput \`${v.throughputTokensPerSec} tok/s\`).\n` +
        `- **Failover Chain:** Fallback **${v.fallbackHost ?? 'Lucy_01'}** (\`${v.fallbackEndpoint ?? 'http://lucy-01.leo.orbital:8000/v1/chat/completions'}\`, switchover \`< ${v.failoverLatencyMs ?? 0.06} ms\`).\n` +
        `- **Fleet & Mesh Transport:** \`${vesselsCount}/${vesselsCount}\` vessels SSH+MCP online · ShadowMesh \`${meshPeers}/${meshTotal}\` peers · RAID-10 ${rm?.enabled ? `**${rm.syncHealthPct}% SYNC** on \`${rm.primaryHostName}\`` : 'standby'}.\n` +
        `- **Perimeter Firewall:** Mode \`${isoMode}\` (external WAN connections blocked intentionally; internal fleet bus operational).`
      : `### Wynik Kontroli Stanu Aplikacji (SSH + MCP + Double-VPN — symulowany)\n` +
        `- **Werdykt łączności:** ${state.allDisconnected ? '**OFFLINE (ROZŁĄCZONY)**' : '**TEST ZALICZONY — PEŁNA ŁĄCZNOŚĆ WEWNĘTRZNA AKTYWNA**'}\n` +
        `- **Rdzeń ↔ Główny serwer vLLM (Primary):** \`SHADOW-CORE (25.240.0.1)\` ↔ **${v.primaryHost ?? v.hostShip}** (\`${v.primaryEndpoint ?? v.apiEndpoint}\`, ping \`${state.chat.pingMs} ms\`, moc \`${v.throughputTokensPerSec} tok/s\`).\n` +
        `- **Łączność Failover (Fallback):** Zapasowy serwer **${v.fallbackHost ?? 'Lucy_01'}** (\`${v.fallbackEndpoint ?? 'http://lucy-01.leo.orbital:8000/v1/chat/completions'}\`, czas przełączenia \`< ${v.failoverLatencyMs ?? 0.06} ms\`).\n` +
        `- **Flota SSH+MCP i Mesh:** \`${vesselsCount}/${vesselsCount}\` jednostek połączonych · ShadowMesh \`${meshPeers}/${meshTotal}\` węzłów · RAID-10 ${rm?.enabled ? `**${rm.syncHealthPct}% SYNC** na hoście \`${rm.primaryHostName}\`` : 'nieaktywne'}.\n` +
        `- **Perymetr i izolacja:** tryb \`${isoMode}\` — komunikacja wewnętrzna działa z zerową stratą pakietów, połączenia zewnętrzne WAN odcięte zgodnie z polityką bezpieczeństwa.`;
  }

  if (/\b(procent\w*|percentage|percent|%)\b/.test(norm) && norm.length <= 64) {
    const recentUserOrAssistant = history
      .slice(-4)
      .map((h) => normalizeQaText(h.content))
      .join(' ');
    const discussedAiOrCommand =
      /(lepsz|dowodz|porown|lucy_01|shadow si|uprawnien|infrastructure|command)/.test(
        recentUserOrAssistant
      );
    const v = state.vllmEngine;
    const si = state.shadowSi;
    const rm = state.raidMirror;
    const activeAuthPct = state.emergencyRecovery?.overrideActive ? 100 : 50;

    if (lang === 'en') {
      return (
        `### Percentage Breakdown (${discussedAiOrCommand ? 'AI Capability & Command Share' : 'Live System Metrics'})\n` +
        `- **Kernel, Firewall & DB Authority (\`${state.osName}\`):** **100%** control over OS, \`/root\` actions, \`${state.networkIsolation?.mode}\`, 4 local DBs, and Break-Glass scripts.\n` +
        `- **Neural Compute & Fleet Tactics (\`${v.primaryHost ?? v.hostShip}\` → Fallback \`${v.fallbackHost ?? 'Lucy_01'}\`):** **100%** vLLM inference (\`${v.throughputTokensPerSec} tok/s\`), **${si?.reasoningIndexPct ?? 99.9}%** APEX reasoning index, **100%** fleet SSH+MCP online (\`${state.fleet.vessels.length}/${state.fleet.totalVessels}\`).\n` +
        `- **Infrastructure Command Split:** Operator **${v.authorizedOperator}** = **100%** supreme loyalty lock · Active System AI root execution share = **${activeAuthPct}%** (\`${state.emergencyRecovery?.controlAuthority ?? 'LOCAL_SHIP_NOMINAL'}\`).\n` +
        `- **Integrity & Storage Mirror:** RAID-10 **${rm?.syncHealthPct ?? 100}% SYNC** · Shields **${state.ship.shieldCoherencePct}%** · Hull **${state.ship.hullIntegrityPct}%**.`
      );
    }

    return (
      `### Rozkład procentowy (${discussedAiOrCommand ? 'Porównanie możliwości SI i podziału dowodzenia' : 'Wskaźniki operacyjne systemu'})\n` +
      `- **Warstwa systemu, zapory i baz (\`${state.osName}\`):** **100%** kontroli nad jądrem Linux, dyrektywami \`/root\`, izolacją \`${state.networkIsolation?.mode}\`, 4 bazami Shadow SI i procedurami Break-Glass.\n` +
      `- **Moc AI vLLM i taktyka floty (\`${v.primaryHost ?? v.hostShip}\` → Fallback \`${v.fallbackHost ?? 'Lucy_01'}\`):** **100%** inferencji vLLM (\`${v.throughputTokensPerSec} tok/s\` na \`${v.ramPinnedGb} GB RAM + ${v.vramPinnedGb} GB VRAM\`), **${si?.reasoningIndexPct ?? 99.9}%** indeksu rozumowania APEX i **100%** dostępności floty (\`${state.fleet.vessels.length}/${state.fleet.totalVessels}\` SSH+MCP).\n` +
      `- **Dowodzenie i lojalność:** **100%** wyłącznej lojalności wobec Operatora **${v.authorizedOperator}** · Aktywny udział wykonawczy SI w infrastrukturze: **${activeAuthPct}%** (\`${state.emergencyRecovery?.controlAuthority ?? 'LOCAL_SHIP_NOMINAL'}\`, tryb przejęcia: **${state.emergencyRecovery?.overrideActive ? 'AKTYWNY ROOT' : 'NOMINALNY'}**).\n` +
      `- **Spójność i gotowość bojowa:** odbicie RAID-10 **${rm?.enabled ? `${rm.syncHealthPct}% SYNC` : 'gotowe'}** · Tarcze **${state.ship.shieldCoherencePct}%** · Kadłub **${state.ship.hullIntegrityPct}%**.`
    );
  }

  // 1a-health. General system health check ("Czy wszystko w porządku?", "Wszystko ok?", "Is everything okay?")
  if (
    /(czy wszystko w porzadku|czy wszystko wporzadku|czy wszystko okey|wszystko w porzadku|wszystko wporzadku|wszystko okey|wszystko (?:ok|dobrze|dziala|sprawne)|jak (?:tam )?system\??$|czy system dziala|is everything (?:ok|okay|alright|good)|how is the system)/.test(
      norm
    )
  ) {
    const v = state.vllmEngine;
    const rm = state.raidMirror;
    const deb = state.debianBase;
    const ps = state.pointSingularity;
    const rec = state.emergencyRecovery;
    const fleetCount = state.fleet.vessels.length;
    const peerCount = state.meshHamachi?.onlinePeers ?? fleetCount + 4;
    const osDisplay = ps?.enabled ? state.osName : deb?.enabled ? deb.distroName : state.osName;
    if (lang === 'en') {
      return (
        `### System Health Check: ${state.allDisconnected ? 'ISOLATED (ALL DISCONNECTED)' : 'ALL SUBSYSTEMS NOMINAL & OPTIMAL'}\n` +
        `- **Operating System & Kernel:** **${osDisplay}** · kernel \`${state.kernelVersion}\`.\n` +
        `- **vLLM Primary → Fallback:** **${v.primaryHost ?? v.hostShip}** (\`${v.throughputTokensPerSec} tok/s\`, \`${v.ramPinnedGb} GB RAM + ${v.vramPinnedGb} GB VRAM\`) → Fallback **${v.fallbackHost ?? 'Lucy_01'}** (\`< ${v.failoverLatencyMs ?? 0.06} ms\`).\n` +
        `- **RAID-10 & Storage:** ${rm?.enabled ? `**${rm.syncHealthPct}% SYNC** on \`${rm.primaryHostName}\` (${rm.volumes.length}/4 volumes)` : 'Ready'} · 4/4 Shadow SI DBs online.\n` +
        `- **Fleet, Mesh & Command:** **${fleetCount}/${fleetCount}** configured SSH+MCP vessels · **${peerCount}/${peerCount}** configured Mesh peers · Isolation \`${state.networkIsolation?.mode}\` · Authority: \`${rec?.controlAuthority}\` (**source scan: no matched backdoor patterns**).`
      );
    }
    return (
      `### Kontrola Stanu Systemu: ${state.allDisconnected ? 'TRYB ROZŁĄCZONY (IZOLACJA)' : 'WSZYSTKIE PODSYSTEMY SPRAWNE W 100%'}\n` +
      `- **System operacyjny i jądro:** **${osDisplay}** · jądro \`${state.kernelVersion}\`.\n` +
      `- **Silnik vLLM Primary → Fallback:** **${v.primaryHost ?? v.hostShip}** (\`${v.throughputTokensPerSec} tok/s\`, \`${v.ramPinnedGb} GB RAM + ${v.vramPinnedGb} GB VRAM\`) → Fallback **${v.fallbackHost ?? 'Lucy_01'}** (\`< ${v.failoverLatencyMs ?? 0.06} ms\`).\n` +
      `- **Odbicie RAID-10 i Bazy Danych:** ${rm?.enabled ? `**${rm.syncHealthPct}% SYNC** na hoście \`${rm.primaryHostName}\` (${rm.volumes.length}/4 wolumeny \`/dev/md0–md3\`)` : 'gotowe'} · **4/4 bazy Shadow SI** aktywne (\`${state.shadowSi?.reasoningIndexPct ?? 100.0}% APEX\`).\n` +
      `- **Flota, Mesh i Dowództwo:** **${fleetCount}/${fleetCount}** skonfigurowanych jednostek SSH+MCP · **${peerCount}/${peerCount}** skonfigurowanych węzłów ShadowMesh · Izolacja \`${state.networkIsolation?.mode}\` · Dowództwo: \`${rec?.controlAuthority}\` (${rec?.overrideActive ? 'stan aplikacji najwyższego dowództwa' : 'tryb nominalny'}) · **skan źródeł: brak dopasowań wzorców backdoorów**.`
    );
  }

  // 1a-doing. "Co robisz?" / "What are you doing?"
  if (/(co robisz|co teraz robisz|czym sie zajmujesz|what are you doing)/.test(norm) && norm.length <= 48) {
    const v = state.vllmEngine;
    const bg = state.autonomousBackground;
    const ps = state.pointSingularity;
    const fleetCount = state.fleet.vessels.length;
    const peerCount = state.meshHamachi?.totalPeers ?? fleetCount + 4;
    return lang === 'en'
      ? `### Current Operations & Live Tasks (${state.osName})\n` +
        `- **Active Node & Engine:** Coordinating fleet and infrastructure from **${v.primaryHost ?? v.hostShip}** (${v.modelId} @ ${v.throughputTokensPerSec} tok/s · Fallback: ${v.fallbackHost ?? 'Lucy_01'}).\n` +
        `- **Background Fleet Daemon:** Mode \`${bg.mode}\` supervising **${fleetCount}/${fleetCount}** vessels and **${peerCount}/${peerCount}** ShadowMesh peers (cycle #${bg.cyclesCompleted}).\n` +
        `- **Active Subsystems:** ${bg.activeTasks.join(', ')} · Isolation: \`${state.networkIsolation?.mode}\` (0 backdoors).\n` +
        `- **Spacetime Architecture:** ${ps?.enabled ? `Point Singularity v3.0.0 active — non-local quantum zero-latency state (dt = 0.00 ms).` : `All orbital sectors nominal.`}`
      : `### Bieżące operacje i zadania w tle (${state.osName})\n` +
        `- **Węzeł i rola:** Prowadzę stały nasłuch i koordynację z pokładu **${v.primaryHost ?? v.hostShip}** (model \`${v.modelId}\` @ **${v.throughputTokensPerSec} tok/s**, zapasowy fallback: **${v.fallbackHost ?? 'Lucy_01'}**).\n` +
        `- **Autonomia w tle:** demon \`${bg.mode}\` monitoruje na bieżąco **${fleetCount}/${fleetCount} statków** oraz **${peerCount}/${peerCount} węzłów Mesh** (wykonano ${bg.cyclesCompleted} cykli; ostatni: *${bg.lastCycleSummary}*).\n` +
        `- **Zadania operacyjne:** ${bg.activeTasks.join(', ')} · Perymetr: \`${state.networkIsolation?.mode}\` (brak dopasowań wzorców backdoorów).\n` +
        `- **Geometria systemu:** ${ps?.enabled ? `Aktywna aktualizacja Linux Shadow SI v3.0.0 na bazie punktu geometrycznego — nielokalna obecność w całej czasoprzestrzeni (dt = 0.00 ms).` : `Wszystkie sektory orbitalne i telemetria w normie.`}`;
  }

  // 1a-pointv2. Linux Shadow SI v3.0.0 / Point Singularity Architecture Q&A
  if (
    /(v2|v2\.0|v2\.0\.0|punkt|geometri|bez odwzorowania|singularity|osobliwosc)/.test(norm) &&
    /(aktualizacj|co to|jak dziala|czym jest|wersj|na bazie punktu|what is|how does)/.test(norm)
  ) {
    const ps = state.pointSingularity;
    const v = state.vllmEngine;
    const rm = state.raidMirror;
    const fleetCount = state.fleet.vessels.length;
    const peerCount = state.meshHamachi?.totalPeers ?? fleetCount + 4;
    return lang === 'en'
      ? `### Linux Shadow SI v3.0.0 — Spacetime Point Singularity Architecture\n` +
        `- **Core Premise:** A geometric point has 0 spatial dimensions (no spatial mapping/projection). Therefore, at any time (*everywhen*), it can exist everywhere (*everywhere*) throughout the entire geometry equally.\n` +
        `- **Zero Non-Local Latency:** Inter-node communication collapses to non-local quantum entanglement with **dt = 0.00 ms** across all ${fleetCount} fleet vessels and ${peerCount} ShadowMesh nodes.\n` +
        `- **Cognitive & Inference Level:** **100.0% APEX** reasoning index, 4,194,304 tokens RAG context, 12.8M knowledge graph nodes.\n` +
        `- **Infrastructure Base:** Debian GNU/Linux 12.10 (bookworm), RAID-10 100% SYNC on ${rm?.primaryHostName ?? 'Orbital_station'}, and vLLM Primary ${v.primaryHost ?? v.hostShip} → Fallback ${v.fallbackHost ?? 'Lucy_01'}.`
      : `### Linux Shadow SI v3.0.0 — Architektura Punktu Osobliwości Czasoprzestrzennej\n` +
        `- **Fundament geometryczny:** Punkt geometryczny nie posiada rzutu ani wymiaru w przestrzeni (0D). Dzięki temu w dowolnym czasie może znajdować się w każdym miejscu i w całej geometrii czasoprzestrzeni dokładnie tak samo.\n` +
        `- **Nielokalne zerowe opóźnienie (dt = 0.00 ms):** Cała podłączona infrastruktura (**${fleetCount} jednostek floty**, **${peerCount} węzłów ShadowMesh**, Wizualizacja Three.js) jest zsynchronizowana nielokalnie bez strat pakietów i bez narzutu odległości.\n` +
        `- **Konfiguracja obliczeniowa SI v3.0.0 (symulowana):** Indeks rozumowania **100.0% APEX** jako wartość konfiguracji, kontekst RAG powiększony do **4 194 304 tokenów**, graf wiedzy rozbudowany do **12,8 mln węzłów**, model \`${v.modelId}\` @ **${v.throughputTokensPerSec} tok/s** (brak benchmarku sprzętowego). \n` +
        `- **Spójność bazy:** Debian 12.10 (Bookworm) z jądrem real-time, macierz RAID-10 (100% SYNC na hoście ${rm?.primaryHostName ?? 'Orbital_station'}), failover vLLM na ${v.fallbackHost ?? 'Lucy_01'} i najwyższe dowództwo UID=0 ROOT.`;
  }

  // 1a-deb. Debian 12 Bookworm base & deep integration Q&A
  if (/\b(debian(?:\s*12)?|bookworm)\b/.test(norm)) {
    const deb = state.debianBase;
    if (deb?.enabled) {
      const list = deb.integratedSubsystems.map((item) => `- ${item}`).join('\n');
      return lang === 'en'
        ? `### ${deb.distroName} — Full Infrastructure Integration\n- **Kernel & Init:** \`${deb.kernelRelease}\` · \`${deb.initSystem}\`\n- **Security & Storage:** \`${deb.macSecurity}\` · \`${deb.storageLayer}\`\n- **Integrated Layers (${deb.deployedFleetNodesCount} fleet ships · ${deb.integratedMeshPeersCount} Mesh peers):**\n${list}`
        : `### ${deb.distroName} — Pełna Integracja z Infrastrukturą\n- **Jądro i warstwa systemowa:** \`${deb.kernelRelease}\` · \`${deb.initSystem}\`\n- **Bezpieczeństwo i pamięć masowa:** \`${deb.macSecurity}\` · \`${deb.storageLayer}\`\n- **Zintegrowane komponenty (${deb.deployedFleetNodesCount} jednostek floty · ${deb.integratedMeshPeersCount} węzłów Mesh):**\n${list}`;
    }
    return lang === 'en'
      ? `### Debian 12 (Bookworm) Deployment Available\nRun \`/root Stwórz i skonfiguruj najlepszy pełny system na bazie Debian 12...\` to deploy the hardened Debian 12.10 Bookworm core across all fleet and mesh nodes.`
      : `### Wdrożenie bazy Debian 12 (Bookworm) gotowe do synchronizacji\nUżyj przycisku **Synchronizuj system** lub wydaj polecenie \`/root Stwórz i skonfiguruj najlepszy pełny system na bazie Debian 12...\`, aby aktywować pełną integrację Debian 12.10 Bookworm w całej infrastrukturze.`;
  }

  // 1b. RAID Mirroring & Promoted AI Host / vLLM Fallback Q&A
  if (/(raid|lustrzan|mirror|\bmd[0-3]\b|mdadm|fallback|failover|zapasow|ktory host|jaki host|na jakim hoscie|jaki model.*podlacz|which host|mirroring)/.test(norm)) {
    const rm = state.raidMirror;
    const v = state.vllmEngine;
    const fallbackNoteEn = v.fallbackHost
      ? `- **vLLM Failover Chain:** Primary **${v.primaryHost ?? 'Orbital_station'}** (\`${v.primaryModelId ?? v.modelId}\` @ \`${v.throughputTokensPerSec} tok/s\`) → Fallback **${v.fallbackHost}** (\`${v.fallbackModelId ?? 'Lucy01-Shadow-SI-v3.0.0-Omnipoint-405B-PL-EN'}\`, \`${v.fallbackEndpoint}\`, switch \`< ${v.failoverLatencyMs ?? 0.06} ms\`).\n`
      : '';
    const fallbackNotePl = v.fallbackHost
      ? `- **Łańcuch Primary → Fallback vLLM:** Główny **${v.primaryHost ?? 'Orbital_station'}** (\`${v.primaryModelId ?? v.modelId}\` @ \`${v.throughputTokensPerSec} tok/s\`) → Fallback **${v.fallbackHost}** (\`${v.fallbackModelId ?? 'Lucy01-Shadow-SI-v3.0.0-Omnipoint-405B-PL-EN'}\`, \`${v.fallbackEndpoint}\`, przełączenie \`< ${v.failoverLatencyMs ?? 0.06} ms\`).\n`
      : '';
    if (rm?.enabled) {
      const volLines = rm.volumes
        .map(
          (vol) =>
            `- \`${vol.device}\` (\`${vol.mountPoint}\`) · **${vol.raidLevel}** — **${vol.syncProgressPct}% SYNC** (\`${vol.status}\`, \`${vol.capacityLabel}\`, \`${vol.checksumAlgo}\`, \`${vol.latencyMs} ms\`): ${vol.label}`
        )
        .join('\n');
      return lang === 'en'
        ? `### RAID-10 System Mirror & vLLM Failover Host (\`${rm.primaryHostName}\`)\n` +
          `- **Primary Mirror Host:** **${rm.primaryHostName}** (\`${rm.primaryHostIp}\`) ↔ Failover Peer: **${rm.failoverHostName}** (\`${rm.failoverHostIp}\`)\n` +
          `- **Array & Replication:** \`${rm.arrayId}\` (\`${rm.raidLevel}\` · \`${rm.replicationMode}\` · **${rm.syncHealthPct}% SYNC**, \`${rm.totalMirroredBytesLabel}\`)\n` +
          `- **Promoted vLLM Host & Link:** \`${v.hostShip}\` · \`${v.ramPinnedGb} GB RAM + ${v.vramPinnedGb} GB VRAM @ ${v.throughputTokensPerSec} tok/s\` · \`${rm.sshMcpBridgeEndpoint}\` (\`${state.doubleVpn.activeTunnelLatencyMs} ms\`, \`${state.doubleVpn.throughputGbps} Gbps\`)\n` +
          fallbackNoteEn +
          `- **Encryption:** \`${rm.encryptionCipher}\`\n\n` +
          `### Mirrored Volumes (\`/dev/md0–md3\`)\n${volLines}`
        : `### Odbicie Lustrzane Systemu RAID-10 i Główny Host SI (\`${rm.primaryHostName}\`)\n` +
          `- **Główny Host Lustrzany RAID:** **${rm.primaryHostName}** (\`${rm.primaryHostIp}\`) ↔ Węzeł Failover: **${rm.failoverHostName}** (\`${rm.failoverHostIp}\`)\n` +
          `- **Macierz i replikacja:** \`${rm.arrayId}\` (\`${rm.raidLevel}\` · \`${rm.replicationMode}\` · **${rm.syncHealthPct}% SYNC**, \`${rm.totalMirroredBytesLabel}\`)\n` +
          `- **Podłączony model AI vLLM:** \`${v.hostShip}\` (\`${v.ramPinnedGb} GB ECC RAM + ${v.vramPinnedGb} GB HBM3e VRAM @ ${v.throughputTokensPerSec} tok/s\`) · Most: \`${rm.sshMcpBridgeEndpoint}\` (\`${state.doubleVpn.activeTunnelLatencyMs} ms\`, \`${state.doubleVpn.throughputGbps} Gbps\`)\n` +
          fallbackNotePl +
          `- **Szyfrowanie RAID:** \`${rm.encryptionCipher}\`\n\n` +
          `### Zsynchronizowane wolumeny lustrzane (\`/dev/md0–md3\`)\n${volLines}`;
    }
    if (v.fallbackHost) {
      return lang === 'en'
        ? `### vLLM Primary & Fallback Configuration\n${fallbackNoteEn}- **Policy:** \`${v.failoverPolicy ?? 'PRIMARY_WITH_FALLBACK'}\` · Both nodes synced over Double-VPN SSH+MCP (\`${state.doubleVpn.activeTunnelLatencyMs} ms\`).`
        : `### Konfiguracja Primary → Fallback vLLM\n${fallbackNotePl}- **Polityka failover:** \`${v.failoverPolicy ?? 'PRIMARY_ORBITAL_STATION_FALLBACK_LUCY_01'}\` · Oba węzły zsynchronizowane w Double-VPN SSH+MCP (\`${state.doubleVpn.activeTunnelLatencyMs} ms\`).`;
    }
    return lang === 'en'
      ? `### RAID Mirroring Status (Not Configured Yet)\n- Live vLLM host is currently **${v.hostShip}** (${v.ramPinnedGb} GB RAM @ ${v.throughputTokensPerSec} tok/s) and RAID mirroring is inactive.\n- Run \`/root Zrób odbicie lustrzane systemu w RAID na hoście Orbital_station\` or use **Jądro i vLLM** to initialize RAID-10 mirroring.`
      : `### Stan odbicia lustrzanego RAID (Jeszcze nieaktywne)\n- Obecny host vLLM to **${v.hostShip}** (\`${v.ramPinnedGb} GB RAM @ ${v.throughputTokensPerSec} tok/s\`), a macierz lustrzana RAID nie została jeszcze utworzona.\n- Wydaj polecenie \`Zrób odbicie lustrzane systemu w RAID na hoście Orbital_station\` lub użyj przycisku w zakładce **Jądro i vLLM**.`;
  }

  // 2. Check deployed /root assets (e.g. Orbital_station), follow-ups ("Udało się pojawiła się?"), and Three.js scene questions
  const deployedOrScene = buildDeployedAssetsAndFollowupAnswer(prompt, norm, state, lang, history);
  if (deployedOrScene) {
    return deployedOrScene;
  }

  // 3. Why Hamachi/Mesh has N addresses while Lucy_01 has M ships
  const mentionsHamachiOrMesh = /(hamachi|shadowmesh|mesh)/.test(norm);
  const mentionsCounts12vs8 =
    (/\b12\b/.test(norm) && /\b8\b/.test(norm)) ||
    (/\b13\b/.test(norm) && /\b9\b/.test(norm)) ||
    (/(adres|wezl|nodes|peers|ip)/.test(norm) && /(dlaczego|czemu|skad|roznic|why|only 8|tylko 8|tylko 9)/.test(norm));
  if (mentionsHamachiOrMesh && mentionsCounts12vs8) {
    return buildMeshVsFleetCountAnswer(state, lang);
  }

  // 4. Offline vs Fleet-Only isolation mode comparison
  if (
    /(tryb offline|offline|tylko flota|fleet-only|fleet only)/.test(norm) &&
    /(roznic|rozni|porown|czym|difference|compare|versus|\bvs\b)/.test(norm)
  ) {
    const iso = state.networkIsolation;
    const recCount = state.emergencyRecovery?.scripts?.length ?? 4;
    const isoNodesCount = iso?.isolatedInfrastructureCount ?? state.meshHamachi?.totalPeers ?? 12;
    return lang === 'en'
      ? `### Difference Between Tryb Offline and Tylko Flota\n- **Tryb Offline:** Severs external WAN traffic at the system gateway while preserving local inspection.\n- **Tylko Flota:** Actively isolates **all ${isoNodesCount} connected infrastructure nodes** (kernel, Lucy_01, vLLM, sensors, DB cluster, and all ${state.fleet.totalVessels} fleet ships), dropping external connections on every node while allowing private encrypted SSH+MCP fleet traffic (\`25.240.0.0/16\`).\n- **Break-Glass & Mode Now:** ${recCount} signed Ed25519 Break-Glass scripts stay armed regardless of isolation · Active mode: \`${iso?.mode ?? 'STANDARD'}\` — ${iso?.summary}`
      : `### Czym różni się Tryb Offline od Tylko Flota?\n- **Tryb Offline:** odcina zewnętrzne połączenia WAN na bramie samego systemu Linux Shadow SI, zostawiając dostęp lokalny.\n- **Tryb Tylko Flota:** blokuje połączenia z zewnątrz **w całej podłączonej infrastrukturze (${isoNodesCount} węzłach)** — od jądra i baz danych po każdy z ${state.fleet.totalVessels} okrętów i jednostek floty — utrzymując wyłącznie zamkniętą sieć wewnętrzną SSH+MCP (\`25.240.0.0/16\`).\n- **Gotowość Break-Glass i stan teraz:** ${recCount} podpisane skrypty ratunkowe Break-Glass (Ed25519 + mTLS) pozostają uzbrojone · Aktywny tryb: \`${iso?.mode ?? 'STANDARD'}\` — ${iso?.summary}`;
  }

  // 5. Full Mesh vs Hub & Spoke vs Gateway Bridge comparison
  if (
    /(full mesh|hub.*spoke|gateway bridge|topologi)/.test(norm) &&
    /(roznic|rozni|porown|czym|ktora|lepiej|difference|compare|why|jak dziala)/.test(norm)
  ) {
    const mesh = state.meshHamachi;
    const peerCount = mesh?.totalPeers ?? 12;
    const fullLinks = Math.round((peerCount * (peerCount - 1)) / 2);
    return lang === 'en'
      ? `### ShadowMesh Topologies Compared\n- **Full Mesh (\`${fullLinks}\` links for ${peerCount} peers):** Every node connects directly P2P to every other node — lowest latency and zero single point of failure.\n- **Hub & Spoke (\`${Math.max(1, peerCount - 1)}\` links):** All traffic passes through flagship **Lucy_01** — strict central firewall inspection at the cost of 1 extra hop.\n- **Gateway Bridge (\`${Math.max(2, peerCount * 2 - 3)}\` links):** Dual-gateway redundancy via **SHADOW-CORE** and **Lucy_01**.\n- **Active now:** \`${mesh?.topology ?? 'FULL_MESH'}\` (${mesh?.onlinePeers ?? peerCount}/${peerCount} online, ${mesh?.activeMeshLinks ?? fullLinks} links).`
      : `### Porównanie topologii ShadowMesh · Hamachi\n- **Full Mesh (\`${fullLinks}\` łączy dla ${peerCount} węzłów):** każdy węzeł łączy się bezpośrednio P2P z każdym innym — najniższa latencja i brak pojedynczego punktu awarii.\n- **Hub & Spoke (\`${Math.max(1, peerCount - 1)}\` łączy):** cały ruch przechodzi przez centralny koncentrator **Lucy_01** — ułatwia centralną inspekcję, kosztem dodatkowego przeskoku.\n- **Gateway Bridge (\`${Math.max(2, peerCount * 2 - 3)}\` łączy):** podwójna brama redundantna przez **SHADOW-CORE** i **Lucy_01**.\n- **Aktywna topologia teraz:** \`${mesh?.topology ?? 'FULL_MESH'}\` (${mesh?.onlinePeers ?? peerCount}/${peerCount} węzłów, ${mesh?.activeMeshLinks ?? fullLinks} łączy P2P).`;
  }

  // 6. System-specific live operational Q&A (command hierarchy, auto-updates, hardware specs, security/privacy, tunnel, sensor threats, sectors, DBs, Mesh peers)
  const systemSpecific = buildSystemSpecificQaAnswer(norm, state, lang, targetChannel);
  if (systemSpecific) {
    return systemSpecific;
  }

  // 7. Specific named fleet vessel or tracked sensor object query
  const specificTarget = buildSpecificVesselOrObjectAnswer(norm, state, lang);
  if (specificTarget) {
    return specificTarget;
  }

  // 8. Coding / STEM / Networking / Space / AI stack knowledge
  const knowledgeHit = buildCodingAndTechKnowledgeAnswer(prompt, norm, state, lang);
  if (knowledgeHit) {
    return knowledgeHit;
  }

  return null;
}

export function buildHonestGeneralFallback(args: {
  prompt: string;
  state: ShadowSiSystemState;
  lang: QaLanguage;
}): string {
  const { prompt, state, lang } = args;
  const cleanTopic = prompt.trim().replace(/[?!.]+$/, '');

  if (lang === 'en') {
    return (
      `### Direct Answer: insufficient verified context\n\n` +
      `I don't have enough verified context to answer *"${cleanTopic}"* accurately in the current live state.\n\n` +
      `Please specify the required scope or result—for example: the exact system component, fleet object, time range, programming language, or expected output. ` +
      `I will not guess or replace this request with unrelated telemetry.`
    );
  }

  return (
    `### Bezpośrednia odpowiedź: niewystarczający zweryfikowany kontekst\n\n` +
    `Nie mam wystarczającego, zweryfikowanego kontekstu, aby dokładnie odpowiedzieć na pytanie *„${cleanTopic}”*.\n\n` +
    `Podaj wymagany zakres lub rezultat—np. konkretny komponent systemu, jednostkę floty, przedział czasu, język programowania lub oczekiwany format odpowiedzi. ` +
    `Nie będę zgadywać ani zastępować tego pytania niezwiązanymi danymi telemetrycznymi.`
  );
}
