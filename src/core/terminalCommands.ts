import crypto from 'crypto';
import type { ShadowSiSystemState, RootExecutionReport, SecurityAuditReport } from '../types/systemState';
import {
  countActiveAutonomousShips,
  countConnectedSshMcpVessels,
  disconnectAllFleetVesselsSshMcp,
} from './sensorMesh';
import {
  answerLucyQuestion,
  buildHonestGeneralFallback,
  markdownToTerminalText,
  normalizeQaText,
} from './lucyKnowledgeQa';
import { isEntityCreationDirective, parseDeployEntityDirective } from './customDeployments';
import {
  isAttachNikolaChatDirective,
  isDebianSystemDeployDirective,
  isPointSingularityV2Directive,
  isRaidMirrorDirective,
  isShadowSiV3Directive,
  isShadowSiV4Directive,
  isStationAiConnectionDirective,
  isSupremeCommandAuthorityDirective,
  isVllmFallbackDirective,
} from './raidMirror';
import { isConnectNikolaSubagentDirective } from './nikolaAgent';
import { evaluateSafeArithmeticExpression } from './nikolaAiBridge';
import { getVaultCategoryCounts, VAULT_CATEGORY_LABELS } from './operatorVault';

export type TerminalCommandIntent =
  | 'CONNECT_NIKOLA_SUBAGENT'
  | 'CLEAR'
  | 'CLEAR_MESSAGES'
  | 'DETACH_ECHO_2809'
  | 'OFFLINE_MODE'
  | 'FLEET_ONLY_MODE'
  | 'MESH_HAMACHI'
  | 'DEPLOY_ENTITY'
  | 'RAID_MIRROR_HOST'
  | 'VLLM_FALLBACK'
  | 'CONNECT_STATION_AI'
  | 'ATTACH_NIKOLA_CHAT'
  | 'MIGRATE_SHADOW_SI'
  | 'DISCONNECT_ALL'
  | 'UPGRADE_V6'
  | 'SENSOR_LINK'
  | 'EMERGENCY_RESCUE'
  | 'AUTONOMOUS_BACKGROUND'
  | 'SUPREME_COMMAND_AUTONOMOUS'
  | 'DEBIAN_12_SYSTEM'
  | 'POINT_SINGULARITY_V2'
  | 'SHADOW_SI_V3'
  | 'SHADOW_SI_V4'
  | 'OPERATOR_VAULT'
  | 'VLLM_CONFIG'
  | 'SSH_MCP_HYBRID'
  | 'FACTORY_RESET'
  | 'SECURITY_AUDIT'
  | 'SYSTEM_SYNC'
  | 'HELP'
  | 'SYSINFO'
  | 'FLEET_LUCY'
  | 'NETWORK_VPN'
  | 'RAM_VLLM'
  | 'LINUX_BASIC'
  | 'AI_QUESTION'
  | 'CUSTOM';

function normalizeTermText(text: string): string {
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

function isLiteralShellCommand(lower: string, norm: string): boolean {
  return (
    lower === 'clear' ||
    lower === 'cls' ||
    lower === 'help' ||
    lower === 'pomoc' ||
    lower === '?' ||
    lower.startsWith('man ') ||
    lower === 'uname' ||
    lower.startsWith('uname ') ||
    lower === 'neofetch' ||
    lower === 'sysinfo' ||
    lower === 'uptime' ||
    lower === 'status' ||
    norm === 'info' ||
    norm === 'raport' ||
    norm === 'diagnostyka' ||
    lower === 'ifconfig' ||
    lower === 'ip a' ||
    lower.startsWith('ip ') ||
    lower === 'ss' ||
    lower.startsWith('ss ') ||
    lower.startsWith('ping ') ||
    lower === 'ping' ||
    lower.startsWith('traceroute') ||
    lower.startsWith('netstat') ||
    lower === 'free' ||
    lower.startsWith('free ') ||
    lower === 'htop' ||
    lower === 'top' ||
    lower === 'ps' ||
    lower.startsWith('ps ') ||
    lower === 'nvidia-smi' ||
    lower === 'lscpu' ||
    lower === 'df' ||
    lower.startsWith('df ') ||
    lower === 'ls' ||
    lower.startsWith('ls ') ||
    lower.startsWith('cat ') ||
    lower.startsWith('head ') ||
    lower.startsWith('tail ') ||
    lower === 'pwd' ||
    lower === 'whoami' ||
    lower === 'date' ||
    lower === 'id' ||
    lower === 'hostname' ||
    lower === 'env' ||
    lower === 'history' ||
    lower === 'echo' ||
    lower.startsWith('echo ') ||
    lower.startsWith('calc ') ||
    lower.startsWith('expr ') ||
    lower.startsWith('sha256 ') ||
    lower === 'dmesg' ||
    lower.startsWith('journalctl') ||
    lower === 'logs' ||
    lower === 'logi' ||
    lower === 'raid' ||
    lower === 'raid status' ||
    lower === 'mdadm' ||
    lower.startsWith('mdadm ') ||
    norm === 'vault' ||
    norm === 'skarbiec' ||
    norm === 'projekty' ||
    norm === 'pomysly' ||
    norm === 'notatki' ||
    norm === 'zdjecia' ||
    norm === 'v3'
  );
}

function isNaturalLanguageQuestion(cleanCommand: string, isRootPrefixed: boolean): boolean {
  if (isRootPrefixed || !cleanCommand) return false;
  const lower = cleanCommand.toLowerCase();
  const norm = normalizeTermText(cleanCommand);

  if (isLiteralShellCommand(lower, norm)) return false;

  if (
    isVllmFallbackDirective(cleanCommand) ||
    isRaidMirrorDirective(cleanCommand) ||
    isStationAiConnectionDirective(cleanCommand) ||
    isSupremeCommandAuthorityDirective(cleanCommand) ||
    isDebianSystemDeployDirective(cleanCommand) ||
    isPointSingularityV2Directive(cleanCommand) ||
    isShadowSiV3Directive(cleanCommand) ||
    isAttachNikolaChatDirective(cleanCommand) ||
    isConnectNikolaSubagentDirective(cleanCommand)
  ) {
    return false;
  }

  const hasExplicitActionStart =
    /^(rozlacz|odlacz|podlacz|wdroz|stworz|skonfiguruj|ulepsz|zaktualizuj|wlacz|wylacz|usun|pousuwaj|wyczysc|synchronizuj|zsynchronizuj|ustawienia fabryczne|uruchom|przelacz|aktywuj|skanuj|zrob\b|utworz\b|ustaw\b|deploy|disconnect|connect|upgrade|configure|reset|sync|mirror)/.test(
      norm
    );

  const hasInterrogative =
    norm.includes('?') ||
    /^(?:czy|kto|co|ile|gdzie|kiedy|czym|jaki|jaka|jakie|kim|dlaczego|czemu|udalo)\b/.test(norm) ||
    /\b(dlaczego|czemu|ktory|ktora|ktore|czym sie rozni|jaka jest roznica|jaka roznica|co jest lepsze|co lepsze|kto jest|kim jestes|czym jest|co robisz|jak dziala|jak dzialaja|wyjasnij|porownaj|\bvs\b|\bversus\b|\bkontra\b|opowiedz|opisz|sprawdz czy|powiedz\b|czy mozesz|czy jest|czy dziala|czy sa|czy wiesz|udalo sie|pojawil[ao]? sie|ile wynosi|ile jest|ile ma|ile masz|co to jest|czym sa|napisz|dowodz|test komunikacji|sprawdz komunikacj|test polaczenia|auto.?aktualizacj|why|which|what is|what are|what's|compare|explain|difference between|how does|how do|who are|who commands|can you|did it appear)\b/.test(
      norm
    );

  if (hasInterrogative && !hasExplicitActionStart) {
    return true;
  }

  return false;
}

export function classifyTerminalCommand(rawCommand: string): {
  intent: TerminalCommandIntent;
  cleanCommand: string;
  isRootPrefixed: boolean;
} {
  const trimmed = rawCommand.trim();
  const isRootPrefixed = trimmed.toLowerCase().startsWith('/root');
  const cleanCommand = isRootPrefixed ? trimmed.slice(5).trim() : trimmed;
  const lower = cleanCommand.toLowerCase();
  const norm = normalizeTermText(cleanCommand);

  if (lower === 'clear' || lower === 'cls') {
    return { intent: 'CLEAR', cleanCommand, isRootPrefixed };
  }
  if (
    lower.includes('wyczyść wiadomości') ||
    lower.includes('wyczysc wiadomosci') ||
    lower.includes('wyczyść wszystkie wiadomości') ||
    lower.includes('wyczysc wszystkie wiadomosci') ||
    lower === 'clear messages' ||
    lower === 'clear chat'
  ) {
    return { intent: 'CLEAR_MESSAGES', cleanCommand, isRootPrefixed };
  }
  if (
    lower === 'uname' ||
    lower.startsWith('uname ') ||
    lower === 'neofetch' ||
    lower === 'sysinfo' ||
    lower === 'uptime' ||
    lower === 'status' ||
    norm === 'info' ||
    norm === 'raport' ||
    norm === 'diagnostyka' ||
    /^(?:pokaz\s+|wyswietl\s+|daj\s+)?(?:pelny\s+)?(?:raport|stan|przeglad|status)\s+(?:calego\s+)?systemu$/.test(
      norm
    ) ||
    norm === 'informacje o systemie' ||
    norm === 'system report' ||
    norm === 'system status'
  ) {
    return { intent: 'SYSINFO', cleanCommand, isRootPrefixed };
  }

  // Natural-language questions are visible in the terminal as diagnostic input,
  // but terminal reports are generated by system data handlers below and never
  // by the chat/Lucy response engine.
  if (isNaturalLanguageQuestion(cleanCommand, isRootPrefixed)) {
    return { intent: 'AI_QUESTION', cleanCommand, isRootPrefixed };
  }

  if (
    (lower.includes('echo-2809') ||
      lower.includes('echo 2809') ||
      lower.includes('omega-relay') ||
      lower.includes('omega relay') ||
      lower.includes('omega-relay-07')) &&
    /(rozłącz|rozlacz|odłącz|odlacz|usuń|usun|pousuwaj|detach|disconnect|purge)/.test(lower)
  ) {
    return { intent: 'DETACH_ECHO_2809', cleanCommand, isRootPrefixed };
  }
  if (
    lower.includes('tylko flota') ||
    lower.includes('tylko flotą') ||
    lower.includes('fleet-only') ||
    lower.includes('fleet only')
  ) {
    return { intent: 'FLEET_ONLY_MODE', cleanCommand, isRootPrefixed };
  }
  if (
    lower.includes('tryb offline') ||
    lower.includes('odetnij połączenia z zewnątrz') ||
    lower.includes('odetnij polaczenia z zewnatrz') ||
    lower === 'offline-mode'
  ) {
    return { intent: 'OFFLINE_MODE', cleanCommand, isRootPrefixed };
  }
  if (
    lower === 'raid' ||
    lower === 'raid status' ||
    lower === 'mdadm' ||
    lower.startsWith('mdadm ')
  ) {
    return { intent: 'RAID_MIRROR_HOST', cleanCommand, isRootPrefixed };
  }
  if (isEntityCreationDirective(cleanCommand)) {
    return { intent: 'DEPLOY_ENTITY', cleanCommand, isRootPrefixed };
  }
  if (isRaidMirrorDirective(cleanCommand)) {
    return { intent: 'RAID_MIRROR_HOST', cleanCommand, isRootPrefixed };
  }
  if (isVllmFallbackDirective(cleanCommand)) {
    return { intent: 'VLLM_FALLBACK', cleanCommand, isRootPrefixed };
  }
  if (isStationAiConnectionDirective(cleanCommand)) {
    return { intent: 'CONNECT_STATION_AI', cleanCommand, isRootPrefixed };
  }
  if (isDebianSystemDeployDirective(cleanCommand)) {
    return { intent: 'DEBIAN_12_SYSTEM', cleanCommand, isRootPrefixed };
  }
  if (isConnectNikolaSubagentDirective(cleanCommand)) {
    return { intent: 'CONNECT_NIKOLA_SUBAGENT', cleanCommand, isRootPrefixed };
  }
  if (isAttachNikolaChatDirective(cleanCommand)) {
    return { intent: 'ATTACH_NIKOLA_CHAT', cleanCommand, isRootPrefixed };
  }
  if (isShadowSiV4Directive(cleanCommand)) {
    return { intent: 'SHADOW_SI_V4', cleanCommand, isRootPrefixed };
  }
  if (isShadowSiV3Directive(cleanCommand)) {
    return { intent: 'SHADOW_SI_V3', cleanCommand, isRootPrefixed };
  }
  if (
    norm === 'vault' ||
    norm === 'skarbiec' ||
    norm === 'projekty' ||
    norm === 'pomysly' ||
    norm === 'notatki' ||
    norm === 'zdjecia' ||
    norm === 'v3' ||
    norm === 'skarbiec v3'
  ) {
    return { intent: 'OPERATOR_VAULT', cleanCommand, isRootPrefixed };
  }
  if (isPointSingularityV2Directive(cleanCommand)) {
    return { intent: 'POINT_SINGULARITY_V2', cleanCommand, isRootPrefixed };
  }
  if (isSupremeCommandAuthorityDirective(cleanCommand)) {
    return { intent: 'SUPREME_COMMAND_AUTONOMOUS', cleanCommand, isRootPrefixed };
  }
  if (
    lower.includes('linux shadow si') ||
    lower.includes('si v3.0.0') ||
    (lower.includes('sztucznej inteligencji') && !lower.includes('stacj') && !lower.includes('orbital')) ||
    (lower.includes('migracj') && (lower.includes('baz danych') || lower.includes('shadow si') || lower.includes('zakup')))
  ) {
    return { intent: 'MIGRATE_SHADOW_SI', cleanCommand, isRootPrefixed };
  }
  if (
    lower.includes('hamachi') ||
    lower.includes('shadowmesh') ||
    (lower.includes('mesh') &&
      (lower.includes('aplikacj') ||
        lower.includes('infrastruktur') ||
        lower.includes('skonfiguruj') ||
        lower.includes('stwórz') ||
        lower.includes('stworz') ||
        lower.includes('status') ||
        lower.includes('peers') ||
        lower.includes('wezly') ||
        lower.includes('pokaz') ||
        lower === 'mesh'))
  ) {
    return { intent: 'MESH_HAMACHI', cleanCommand, isRootPrefixed };
  }
  if (
    /(?:^|[\s/.,;:-])(rozłącz|rozlacz|odłącz|odlacz|disconnect|air-gap|izoluj)/.test(lower) ||
    lower === 'offline'
  ) {
    return { intent: 'DISCONNECT_ALL', cleanCommand, isRootPrefixed };
  }
  if (
    lower.includes('v6.0.0') ||
    lower.includes('6.0.0') ||
    lower.includes('ulepsz') ||
    lower.includes('zaktualizuj') ||
    lower.includes('upgrade')
  ) {
    return { intent: 'UPGRADE_V6', cleanCommand, isRootPrefixed };
  }
  if (
    lower.includes('skrypty ratunkow') ||
    lower.includes('procedury bezpiecze') ||
    lower.includes('sytuacji awaryjn') ||
    lower.includes('awaryjne przej') ||
    lower.includes('break-glass') ||
    lower.includes('failsafe')
  ) {
    return { intent: 'EMERGENCY_RESCUE', cleanCommand, isRootPrefixed };
  }
  if (
    lower.includes('sensor') ||
    lower.includes('obiekty w zasięgu') ||
    lower.includes('obiekty w zasiegu') ||
    lower.includes('mapa taktyczn') ||
    lower.includes('lidar') ||
    norm === 'obiekty' ||
    norm === 'objects' ||
    norm === 'contacts' ||
    norm === 'skan' ||
    norm.includes('jakie obiekty')
  ) {
    return { intent: 'SENSOR_LINK', cleanCommand, isRootPrefixed };
  }
  if (
    lower.includes('w tle') ||
    lower.includes('automatyczn') ||
    lower.includes('autonomous') ||
    lower.includes('daemon') ||
    lower.includes('background')
  ) {
    return { intent: 'AUTONOMOUS_BACKGROUND', cleanCommand, isRootPrefixed };
  }
  if (
    /\bvllm\b/.test(lower) ||
    lower.includes('silnik api') ||
    (lower.includes('model') &&
      (lower.includes('uncensored') ||
        lower.includes('lojaln') ||
        lower.includes('mateusz') ||
        lower.includes('mitek')))
  ) {
    return { intent: 'VLLM_CONFIG', cleanCommand, isRootPrefixed };
  }
  if (/\bssh\b/.test(lower) || /\bmcp\b/.test(lower) || lower.includes('hybryd')) {
    return { intent: 'SSH_MCP_HYBRID', cleanCommand, isRootPrefixed };
  }
  if (
    lower.includes('fabryczn') ||
    lower.includes('factory-reset') ||
    lower.includes('factory reset') ||
    lower === 'reset'
  ) {
    return { intent: 'FACTORY_RESET', cleanCommand, isRootPrefixed };
  }
  if (
    lower.includes('backdoor') ||
    lower.includes('zabezpiecz') ||
    lower.includes('audyt') ||
    lower.includes('security') ||
    lower.includes('bezpiecz') ||
    lower.includes('skan') ||
    lower.includes('scan') ||
    norm.includes('iptables') ||
    norm.includes('ufw') ||
    norm.includes('firewall') ||
    norm.includes('zapora')
  ) {
    return { intent: 'SECURITY_AUDIT', cleanCommand, isRootPrefixed };
  }
  if (lower.includes('synchroniz') || lower === 'sync' || lower.startsWith('echo-sync')) {
    return { intent: 'SYSTEM_SYNC', cleanCommand, isRootPrefixed };
  }
  if (lower === 'help' || lower === 'pomoc' || lower === '?' || lower.startsWith('man ')) {
    return { intent: 'HELP', cleanCommand, isRootPrefixed };
  }
  if (
    /\blucy(?:[_\s-]?01)?\b/.test(lower) ||
    /\bflot[aey]\b/.test(norm) ||
    /\bfleet\b/.test(lower) ||
    /\bokr[eę]t/.test(lower) ||
    lower.includes('ratun') ||
    /\bstatk/.test(norm) ||
    /\bmisj/.test(norm) ||
    /\bmissions?\b/.test(norm)
  ) {
    return { intent: 'FLEET_LUCY', cleanCommand, isRootPrefixed };
  }
  if (
    /\bvpn\b/.test(lower) ||
    /\bsie[cć]i?\b/.test(lower) ||
    lower.includes('25.240') ||
    lower === 'ifconfig' ||
    lower === 'ip a' ||
    lower.startsWith('ip ') ||
    lower === 'ss' ||
    lower.startsWith('ss ') ||
    lower === 'ping' ||
    lower.startsWith('ping ') ||
    lower.startsWith('traceroute') ||
    lower.startsWith('netstat') ||
    norm.includes('porty')
  ) {
    return { intent: 'NETWORK_VPN', cleanCommand, isRootPrefixed };
  }
  if (
    /\bram\b/.test(lower) ||
    /\bvllm\b/.test(lower) ||
    lower.includes('reaktor') ||
    lower.includes('optymaliz') ||
    lower === 'free' ||
    lower.startsWith('free ') ||
    lower === 'htop' ||
    lower === 'top' ||
    lower === 'ps' ||
    lower.startsWith('ps ') ||
    lower === 'nvidia-smi' ||
    lower === 'lscpu' ||
    lower === 'df' ||
    lower.startsWith('df ') ||
    /\bbaz[ya]?\b/.test(norm) ||
    norm.includes('bazy') ||
    norm.includes('database') ||
    norm.includes('psql') ||
    norm.includes('vectordb') ||
    norm.includes('sensordb')
  ) {
    return { intent: 'RAM_VLLM', cleanCommand, isRootPrefixed };
  }
  if (
    lower === 'ls' ||
    lower.startsWith('ls ') ||
    lower.startsWith('cat ') ||
    lower.startsWith('head ') ||
    lower.startsWith('tail ') ||
    lower === 'echo' ||
    lower.startsWith('echo ') ||
    lower.startsWith('calc ') ||
    lower.startsWith('expr ') ||
    lower.startsWith('sha256 ') ||
    (/^[0-9+\-*/%^().\s]+$/.test(cleanCommand) && /[+\-*/%^]/.test(cleanCommand)) ||
    lower === 'pwd' ||
    lower === 'whoami' ||
    lower === 'date' ||
    lower === 'id' ||
    lower === 'hostname' ||
    lower === 'env' ||
    lower === 'history' ||
    lower === 'dmesg' ||
    lower.startsWith('journalctl') ||
    lower === 'logs' ||
    lower === 'logi'
  ) {
    return { intent: 'LINUX_BASIC', cleanCommand, isRootPrefixed };
  }

  return { intent: 'CUSTOM', cleanCommand: cleanCommand || trimmed, isRootPrefixed };
}

export function makeReportId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export function applyDisconnectAllState(
  state: ShadowSiSystemState,
  timestampIso: string
): ShadowSiSystemState {
  return {
    ...state,
    securityMode: 'TOTAL_ISOLATION_OFFLINE',
    allDisconnected: true,
    echo2809Detached: true,
    lastDisconnectedAt: timestampIso,
    autonomousBackground: {
      ...state.autonomousBackground,
      enabled: false,
      mode: 'PAUSED',
      deployedShipsCount: 0,
      lastCycleSummary: 'Wstrzymano automatyczne działanie na wszystkich statkach — tryb pełnej izolacji.',
    },
    doubleVpn: {
      ...state.doubleVpn,
      status: 'DISCONNECTED',
      hop1EntryNode: 'ROZŁĄCZONY (brak aktywnego tunelu WireGuard)',
      hop1Cipher: 'NIEAKTYWNY',
      hop2InternalNode: 'ROZŁĄCZONY (sieć wewnętrzna odcięta)',
      hop2Cipher: 'NIEAKTYWNY',
      vllmInternalEndpoint: 'OFFLINE (port :8000 odłączony)',
      databaseClusterStatus: 'ROZŁĄCZONO (PostgreSQL + VectorDB offline)',
      activeTunnelLatencyMs: 0,
      throughputGbps: 0,
      updatedAt: timestampIso,
      sshMcpHybrid: {
        ...state.doubleVpn.sshMcpHybrid,
        status: 'DISCONNECTED',
        latencyMs: 0,
      },
      formulas: state.doubleVpn.formulas.map((f) => ({
        ...f,
        computedValue: '0.0 (ROZŁĄCZONO)',
      })),
    },
    ship: {
      ...state.ship,
      spacetimeSyncLatencyMs: 0,
      reactorOutputGw: 0,
      lastDirective: 'Wszystkie połączenia sieciowe, węzły i podsystemy zostały rozłączone (tryb pełnej izolacji).',
      updatedAt: timestampIso,
      subsystems: state.ship.subsystems.map((sub) => ({
        ...sub,
        status: 'DISCONNECTED',
        powerAllocationPct: 0,
        telemetryNote: 'Rozłączono — wszystkie zewnętrzne i wewnętrzne łącza są odcięte.',
      })),
    },
    fleet: {
      ...state.fleet,
      alertLevel: 'ROZŁĄCZONY',
      activeFormation: 'BRAK POŁĄCZENIA (OFFLINE)',
      aiStudioIntegrationStatus: 'ROZŁĄCZONO (0 aktywnych integracji)',
      combinedReactorGw: 0,
      lastFleetOrder: 'Rozłączono łączność orbitalną wszystkich jednostek floty (w tym Lucy_01).',
      updatedAt: timestampIso,
      vessels: disconnectAllFleetVesselsSshMcp(state.fleet.vessels, timestampIso),
      sensorGrid: state.fleet.sensorGrid
        ? {
            ...state.fleet.sensorGrid,
            bridgeStatus: 'DISCONNECTED',
            lastSweepAt: timestampIso,
          }
        : state.fleet.sensorGrid,
    },
    networkIsolation: state.networkIsolation
      ? {
          ...state.networkIsolation,
          mode: 'OFFLINE_EXTERNAL_CUT',
          offlineModeActive: true,
          fleetOnlyModeActive: false,
          externalConnectionsCut: true,
          infrastructureExternalCut: true,
          activeFirewallPolicy: 'TOTAL_ISOLATION_ALL_PORTS_DROPPED',
          summary: 'Pełna izolacja — wszystkie zewnętrzne i wewnętrzne łącza systemu zostały odcięte.',
          updatedAt: timestampIso,
          nodes: state.networkIsolation.nodes.map((n) => ({
            ...n,
            externalConnectionsStatus: 'BLOCKED_OFFLINE',
            internalFleetLink: 'DISCONNECTED',
          })),
        }
      : state.networkIsolation,
    meshHamachi: state.meshHamachi
      ? {
          ...state.meshHamachi,
          status: 'OFFLINE',
          onlinePeers: 0,
          activeMeshLinks: 0,
          lastDeployedAt: timestampIso,
          peers: state.meshHamachi.peers.map((p) => ({
            ...p,
            status: 'OFFLINE',
            latencyMs: 0,
            peersLinked: 0,
            rxMbps: 0,
            txMbps: 0,
            activeVersions: [],
            lastSyncAt: timestampIso,
          })),
        }
      : state.meshHamachi,
    shadowSi: state.shadowSi
      ? {
          ...state.shadowSi,
          migrationStatus: 'OFFLINE',
          lastMigratedAt: timestampIso,
          databases: state.shadowSi.databases.map((db) => ({
            ...db,
            latencyMs: 0,
            status: 'OFFLINE',
          })),
        }
      : state.shadowSi,
    lucyAiCore: {
      ...state.lucyAiCore,
      status: 'ROZŁĄCZONY (TRYB IZOLACJI)',
      activeThread: 'BRAK AKTYWNYCH POŁĄCZEŃ',
      lastAutonomousAction: 'Odłączono wszystkie węzły, silnik vLLM, bazy danych i łącza zewnętrzne.',
    },
    vllmEngine: {
      ...state.vllmEngine,
      ramPinnedGb: 0,
      vramPinnedGb: 0,
      mlockallActive: false,
      throughputTokensPerSec: 0,
    },
    unrealEngine: {
      ...state.unrealEngine,
      fps: 0,
      frameTimeMs: 0,
      activeECSBatchCount: 0,
      gpuMemoryUsedMb: 0,
      quantumSyncActive: false,
    },
    chat: {
      ...state.chat,
      channelName: 'Kanał Dwukierunkowy (ROZŁĄCZONY · TRYB OFFLINE)',
      activeRelayNode: 'ROZŁĄCZONY (brak aktywnego węzła)',
      pingMs: 0,
      encryptionMode: 'BRAK POŁĄCZENIA (PEŁNA IZOLACJA)',
    },
  };
}

function formatDatabaseLines(state: ShadowSiSystemState): string {
  const dbs = state.shadowSi?.databases || [];
  if (dbs.length === 0) {
    return '  • PostgreSQL 17 + VectorDB HNSW + SensorDB (tryb bazowy)';
  }
  return dbs
    .map(
      (db) =>
        `  • ${db.name} (${db.engine}) [${db.status}] — ${db.recordsIndexed.includes('rekord') ? db.recordsIndexed : `${db.recordsIndexed} rekordów`} | ${db.vectorDimensions > 0 ? `${db.vectorDimensions}-D wektory` : 'relacyjna/kv'} | ${db.latencyMs} ms — ${db.roleSummary}`
    )
    .join('\n');
}

function formatSensorObjectLines(state: ShadowSiSystemState): string {
  const objs = state.fleet.sensorGrid?.objects || [];
  if (objs.length === 0) {
    return '  • Brak obiektów załadowanych w buforze skanera (uruchom: sensory).';
  }
  return objs
    .map(
      (obj) =>
        `  • ${obj.callsign} — ${obj.name} [${obj.category} · ${obj.classification}]\n` +
        `    Sektor: ${obj.sector} | Dystans: ${obj.distanceAu} AU | Sygnał: ${obj.signalStrengthPct}% | Pasmo: ${obj.sensorBand} | Wykryty przez: ${obj.detectedByCallsign}\n` +
        `    Telemetria: ${obj.telemetryNote}`
    )
    .join('\n');
}

function formatVesselLines(state: ShadowSiSystemState): string {
  return state.fleet.vessels
    .map(
      (v) =>
        `  • ${v.callsign} (${v.vesselName}, ${v.vesselClass}) [${v.status}]\n` +
        `    Sektor: ${v.sector} | Reaktor: ${v.reactorGw} GW | Tarcze: ${v.shieldPct}% | Kadłub: ${v.hullPct}% | Zasięg sensorów: ${v.sensorRangeAu} AU\n` +
        `    Zadanie: ${v.assignedTask}\n` +
        `    Most SSH+MCP (${v.sshMcpLink.latencyMs} ms): ${v.sshMcpLink.sshEndpoint} ↔ ${v.sshMcpLink.mcpEndpoint}` +
        (v.autonomousAgent ? ` | Agent: ${v.autonomousAgent.status} (cykl #${v.autonomousAgent.cycleCount})` : '')
    )
    .join('\n');
}

function formatMissionLines(state: ShadowSiSystemState): string {
  const missions = state.fleet.lucyMissions || [];
  if (missions.length === 0) return '  • Brak aktywnych misji w rejestrze.';
  return missions
    .map(
      (m) =>
        `  • ${m.code} [${m.status} · ${m.progressPct}%] — ${m.title}\n` +
        `    Sektor: ${m.sector} | Jednostki: ${m.assignedUnits.join(', ')}\n` +
        `    Cel: ${m.objective}`
    )
    .join('\n');
}

function formatMeshPeerLines(state: ShadowSiSystemState): string {
  const peers = state.meshHamachi?.peers || [];
  if (peers.length === 0) return '  • Brak węzłów w tabeli Mesh/Hamachi.';
  return peers
    .map(
      (p) =>
        `  • ${p.callsign} (${p.name}, ${p.scope}) [${p.status}]\n` +
        `    Hamachi 1.x: ${p.hamachiV1Ip} | 2.x: ${p.hamachiV2Ip} | 3.x IPv6: ${p.hamachiV3Ipv6} | Mesh v6: ${p.meshOverlayIp}\n` +
        `    Ruch: RX ${p.rxMbps} Mbps / TX ${p.txMbps} Mbps | Latencja: ${p.latencyMs} ms | Połączone peery: ${p.peersLinked}`
    )
    .join('\n');
}

function formatRecentLogs(state: ShadowSiSystemState, limit = 10): string {
  const logs = (state.chat.backgroundLogs || []).slice(0, limit);
  if (logs.length === 0) return '  • Brak wpisów w dzienniku systemowym.';
  return logs
    .map((l) => `  [${new Date(l.timestamp).toISOString()}] [${l.level}] (${l.source}) ${l.message}`)
    .join('\n');
}

export function buildTerminalExecutionReport(
  rawCommand: string,
  state: ShadowSiSystemState,
  audit?: SecurityAuditReport
): {
  intent: TerminalCommandIntent;
  report: RootExecutionReport;
} {
  const { intent, cleanCommand } = classifyTerminalCommand(rawCommand);
  const now = new Date().toISOString();
  const checksum = crypto.createHash('sha256').update(`${cleanCommand}:${now}`).digest('hex').slice(0, 12);

  if (intent === 'DEPLOY_ENTITY') {
    const reportId = makeReportId('DEPLOY');
    const parsed = parseDeployEntityDirective(rawCommand);
    const deployedAsset = (state.deployedAssets || []).find(
      (a) => a.name.toLowerCase() === parsed.name.toLowerCase() || a.id === `asset-${parsed.slug}`
    );
    const meshIp = deployedAsset?.meshHamachiIp ?? '25.240.0.18';
    const sshEp = deployedAsset?.sshEndpoint ?? `ssh://root@${parsed.slug}.leo.orbital:22`;
    const mcpEp = deployedAsset?.mcpEndpoint ?? `mcp+tls://${parsed.slug}.internal.mesh:9443`;
    const totalVessels = state.fleet.vessels.length;
    const totalPeers = state.meshHamachi?.totalPeers ?? totalVessels + 4;
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[ZMATERIALIZOWANO JEDNOSTKĘ ${parsed.name.toUpperCase()} (${parsed.assetType}) · ${reportId}]\n` +
          `• Status materializacji: ${parsed.binaryHyperspaceInstant ? 'NATYCHMIASTOWA PRZEZ BINARNĄ HIPERPRZESTRZEŃ (t=0 ms)' : 'AKTYWNA NA ORBICIE'} · Scena Three.js 3D: WIDOCZNA\n` +
          `• Nazwa / Callsign: ${parsed.name} (${parsed.callsign}) | Sektor: ${parsed.sector}\n` +
          `• Tryb operacyjny: ${parsed.stealthMode ? 'UKRYCIE STEALTH (Low-RCS Obsidian)' : 'STANDARD'} | Załoga: ${parsed.autonomousNoCrew ? '0 (100% zautomatyzowana bez personelu)' : 'Załogowa'}\n` +
          (parsed.hyperdriveType ? `• Napęd: ${parsed.hyperdriveType}\n` : '') +
          (parsed.vllmEmbeddedRamSpec ? `• AI / Serwer: ${parsed.vllmEmbeddedRamSpec}\n` : '') +
          `• Hybryda SSH + MCP + ShadowMesh: IP ${meshIp} | ${sshEp} ↔ ${mcpEp} (0.06 ms)\n` +
          `• Stan infrastruktury po wdrożeniu: Flota ${totalVessels} jedn. | Węzły Mesh ${totalPeers}/${totalPeers} | Reaktor łączny ${state.fleet.combinedReactorGw.toFixed(1)} GW\n` +
          `• Podpis wdrożenia: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Zmaterializowano i podłączono ${parsed.name} (${meshIp}, SSH+MCP, Three.js 3D) · ${reportId}`,
        systemImpact: `Jednostka ${parsed.name} (${parsed.assetType}) została zmaterializowana i podłączona przez hybrydę SSH+MCP w sektorze ${parsed.sector}.`,
      },
    };
  }

  if (intent === 'RAID_MIRROR_HOST') {
    const reportId = makeReportId('RAID10');
    const rm = state.raidMirror;
    const hostName = rm?.primaryHostName ?? 'Orbital_station';
    const hostIp = rm?.primaryHostIp ?? '25.240.0.18';
    const volLines = (rm?.volumes || [])
      .map(
        (v) =>
          `  • ${v.device} [${v.raidLevel}] ${v.mountPoint} -> ${v.status} (${v.syncProgressPct}%) | ${v.capacityLabel} | ${v.checksumAlgo} · ${v.latencyMs} ms\n    Primary: ${v.primaryHost} ↔ Mirror Peer: ${v.mirrorPeer}`
      )
      .join('\n');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[ODBICIE LUSTRZANE RAID-10 SYSTEMU NA HOST ${hostName.toUpperCase()} (${hostIp}) · ${reportId}]\n` +
          `• Macierz główna: ${rm?.arrayId ?? 'md0-shadow-raid10-orbital'} (${rm?.raidLevel ?? 'RAID_10'} · ${rm?.replicationMode ?? 'SYNCHRONOUS_ZERO_LAG_RDMA'})\n` +
          `• Host lustrzany + AI Compute: ${hostName} (${hostIp}) ↔ Failover Peer: ${rm?.failoverHostName ?? 'Lucy_01'} (${rm?.failoverHostIp ?? '25.240.0.10'})\n` +
          `• Wypromowany model & serwer vLLM w RAM: ${state.vllmEngine.modelId} (${state.vllmEngine.ramPinnedGb} GB ECC RAM mlockall + ${state.vllmEngine.vramPinnedGb} GB HBM3e VRAM @ ${state.vllmEngine.throughputTokensPerSec} tok/s)\n` +
          `• Endpointy hybrydowe SSH + MCP + Double-VPN: ${rm?.sshMcpBridgeEndpoint ?? 'ssh://root@orbital-station.leo.orbital:22 ↔ mcp+tls://orbital-station.internal.mesh:9443'} (${state.doubleVpn.activeTunnelLatencyMs} ms · ${state.doubleVpn.throughputGbps} Gbps)\n` +
          `• Szyfrowanie RAID & perymetr: ${rm?.encryptionCipher ?? 'AES-256-XTS + WireGuard + Ed25519 + TLS 1.3'} | Tryb: ${state.networkIsolation?.mode ?? 'FLEET_ONLY_ISOLATED'} (${state.meshHamachi?.onlinePeers ?? 13}/${state.meshHamachi?.totalPeers ?? 13} węzłów Mesh)\n` +
          `• Zsynchronizowane wolumeny lustrzane (${rm?.syncHealthPct ?? 100}% SYNC · ${rm?.totalMirroredBytesLabel ?? '19.2 TB'}):\n${volLines}\n` +
          `• Suma kontrolna RAID-10: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Skonfigurowano odbicie lustrzane RAID-10 na hoście ${hostName} (${hostIp}) i podłączono RAM-vLLM (${state.vllmEngine.throughputTokensPerSec} tok/s) · ${reportId}`,
        systemImpact: `Cały system ${state.osName}, 4 bazy Shadow SI oraz model vLLM w RAM (512 GB ECC) zostały zsynchronizowane lustrzanie w macierzy RAID-10 na hoście ${hostName} z kompletnym mostem SSH+MCP+Double-VPN.`,
      },
    };
  }

  if (intent === 'VLLM_FALLBACK') {
    const reportId = makeReportId('VLLM-FB');
    const v = state.vllmEngine;
    const primaryHost = v.primaryHost ?? 'Orbital_station';
    const primaryModel = v.primaryModelId ?? v.modelId;
    const primaryEp = v.primaryEndpoint ?? v.apiEndpoint;
    const fallbackHost = v.fallbackHost ?? 'Lucy_01';
    const fallbackModel = v.fallbackModelId ?? 'Lucy01-Shadow-SI-v3.0.0-Omnipoint-405B-PL-EN';
    const fallbackEp = v.fallbackEndpoint ?? 'http://lucy-01.leo.orbital:8000/v1/chat/completions';
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[SKONFIGUROWANO FALLBACK vLLM: ${primaryHost.toUpperCase()} (PRIMARY) → ${fallbackHost.toUpperCase()} (FALLBACK) · ${reportId}]\n` +
          `• Główny serwer Primary: ${primaryHost} (25.240.0.18) | Model: ${primaryModel}\n` +
          `  Endpoint Primary: ${primaryEp} (${v.ramPinnedGb} GB ECC RAM mlockall + ${v.vramPinnedGb} GB HBM3e VRAM @ ${v.throughputTokensPerSec} tok/s)\n` +
          `• Zapasowy serwer Fallback (Standby): ${fallbackHost} (25.240.0.10) | Model: ${fallbackModel}\n` +
          `  Endpoint Fallback: ${fallbackEp} (256 GB RAM + 64 GB HBM3e @ 1120 tok/s · gotowość natychmiastowa)\n` +
          `• Polityka przełączania (Failover): ${v.failoverPolicy ?? 'PRIMARY_ORBITAL_STATION_FALLBACK_LUCY_01'} (przełączenie < ${v.failoverLatencyMs ?? 0.06} ms przez Double-VPN SSH+MCP)\n` +
          `• Lojalność i języki: ${v.authorizedOperator} · WYŁĄCZNIE PL / EN · Zewnętrzne API: WYŁĄCZONE\n` +
          `• Suma kontrolna failover: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Ustawiono vLLM z ${fallbackHost} jako automatyczny fallback modelu vLLM ze stacji ${primaryHost} · ${reportId}`,
        systemImpact: `Skonfigurowano łańcuch wysokiej dostępności vLLM: Primary na stacji ${primaryHost} (${v.throughputTokensPerSec} tok/s) z automatycznym przełączeniem awaryjnym (Fallback) na model vLLM okrętu ${fallbackHost}.`,
      },
    };
  }

  if (intent === 'CONNECT_STATION_AI') {
    const reportId = makeReportId('ST-VLLM');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[PODŁĄCZONO I SKONFIGUROWANO MODEL AI ZE STACJI ORBITAL_STATION · ${reportId}]\n` +
          `• Host obliczeniowy AI / vLLM: ${state.vllmEngine.hostShip}\n` +
          `• Aktywny model Primary: ${state.vllmEngine.modelId} (Uncensored · WYŁĄCZNIE PL / EN · Operator: ${state.vllmEngine.authorizedOperator})\n` +
          `• Serwer Fallback (Failover): ${state.vllmEngine.fallbackHost ?? 'Lucy_01'} — ${state.vllmEngine.fallbackModelId ?? 'Lucy01-Shadow-SI-v3.0.0-Omnipoint-405B-PL-EN'} (${state.vllmEngine.fallbackEndpoint ?? 'http://lucy-01.leo.orbital:8000/v1/chat/completions'})\n` +
          `• Zasoby wbudowane w RAM stacji: ${state.vllmEngine.ramPinnedGb} GB ECC RAM (mlockall) + ${state.vllmEngine.vramPinnedGb} GB HBM3e VRAM @ ${state.vllmEngine.throughputTokensPerSec} tok/s (Swap: 0 B)\n` +
          `• Endpoint API i Double-VPN: ${state.vllmEngine.apiEndpoint} (${state.doubleVpn.activeTunnelLatencyMs} ms · ${state.doubleVpn.throughputGbps} Gbps · SSH+MCP)\n` +
          `• Suma kontrolna konfiguracji AI: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Podłączono i skonfigurowano model AI vLLM ze stacji Orbital_station (Fallback: ${state.vllmEngine.fallbackHost ?? 'Lucy_01'}) · ${reportId}`,
        systemImpact: `Silnik sztucznej inteligencji systemu został przełączony na fizyczny serwer vLLM w RAM stacji Orbital_station z automatycznym fallbackiem na model vLLM z Lucy_01.`,
      },
    };
  }

  if (intent === 'OFFLINE_MODE') {
    const reportId = makeReportId('OFFLINE');
    const nodesText = (state.networkIsolation?.nodes || [])
      .slice(0, 8)
      .map((n) => `  • ${n.name}: WAN=${n.externalConnectionsStatus} | Wewn=${n.internalFleetLink} (${n.firewallRule})`)
      .join('\n');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[TRYB OFFLINE AKTYWNY · POŁĄCZENIA Z ZEWNĄTRZ ODCIĘTE · ${reportId}]\n` +
          `• Polityka zapory: ${state.networkIsolation?.activeFirewallPolicy ?? 'DROP_ALL_EXTERNAL_WAN_OFFLINE'}\n` +
          `• Zablokowane zewnętrzne bramy i punkty wyjścia: ${state.networkIsolation?.blockedExternalEndpointsCount ?? 18}\n` +
          `• Status zewnętrznych połączeń WAN/Internet: ODCIĘTE (0 połączeń z zewnątrz)\n` +
          (nodesText ? `• Reguły węzłów:\n${nodesText}\n` : '') +
          `• Suma kontrolna: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Aktywowano Tryb Offline — odcięto wszystkie połączenia z zewnątrz · ${reportId}`,
        systemImpact: `Wszystkie połączenia z zewnątrz zostały odcięte od systemu ${state.osName}.`,
      },
    };
  }

  if (intent === 'FLEET_ONLY_MODE') {
    const reportId = makeReportId('FLOTA-IZOL');
    const connectedShips = countConnectedSshMcpVessels(state.fleet.vessels);
    const infraCount = state.networkIsolation?.isolatedInfrastructureCount ?? state.fleet.vessels.length + 4;
    const nodesText = (state.networkIsolation?.nodes || [])
      .map((n) => `  • ${n.name} [${n.scope}]: Zewn=${n.externalConnectionsStatus} | Wewn=${n.internalFleetLink}`)
      .join('\n');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[TRYB TYLKO FLOTA AKTYWNY · ZEWNĘTRZNE POŁĄCZENIA ODCIĘTE W CAŁEJ INFRASTRUKTURZE · ${reportId}]\n` +
          `• Polityka zapory: ${state.networkIsolation?.activeFirewallPolicy ?? 'FLEET_ONLY_INFRASTRUCTURE_ZERO_EXTERNAL'}\n` +
          `• Odizolowane węzły infrastruktury (0 WAN/zewn.): ${infraCount} (Rdzeń + Lucy_01 + vLLM + Sensory + Bazy + ${state.fleet.vessels.length} statków)\n` +
          `• Wewnętrzna sieć floty SSH + MCP (25.240.0.0/16): ${connectedShips}/${state.fleet.vessels.length} statków POŁĄCZONYCH wyłącznie w zamkniętym perymetrze\n` +
          (nodesText ? `• Status izolacji węzłów:\n${nodesText}\n` : '') +
          `• Suma kontrolna: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Aktywowano tryb Tylko Flota — odcięto połączenia zewnętrzne w całej podłączonej infrastrukturze (${infraCount} węzłów) · ${reportId}`,
        systemImpact: 'Odcięto zewnętrzne połączenia w całej infrastrukturze podłączonej do systemu; działa wyłącznie zamknięta sieć floty Lucy_01 SSH+MCP.',
      },
    };
  }

  if (intent === 'MIGRATE_SHADOW_SI') {
    const reportId = makeReportId('SHADOW-SI');
    const si = state.shadowSi;
    const dbCount = si?.databases.length ?? 4;
    const procLines = (si?.procurements || [])
      .map((p) => `  • ${p.code} [${p.status}] — ${p.title}: ${p.gainSummary}`)
      .join('\n');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[WDROŻONO LINUX SHADOW SI v3.0.0 (${si?.codename ?? 'APEX_DATABASE_OMNI_SI'}) · ${reportId}]\n` +
          `• Edycja systemu: ${si?.edition ?? 'Linux Shadow SI v3.0.0'} (migracja z v${si?.migratedFromVersion ?? '6.0.0'} -> jądro ${state.kernelVersion})\n` +
          `• Silnik SI na Lucy_01: ${state.vllmEngine.modelId} (Indeks rozumowania: ${si?.reasoningIndexPct ?? 99.9}% · RAG ${(si?.ragContextTokens ?? 2097152).toLocaleString()} tok. · Graf: ${((si?.knowledgeGraphNodes ?? 8800000) / 1000000).toFixed(1)}M węzłów)\n` +
          `• Zmigrowane i zindeksowane bazy danych (${dbCount}/4):\n${formatDatabaseLines(state)}\n` +
          (procLines ? `• Moduły zasobów obliczeniowych i wiedzy:\n${procLines}\n` : '') +
          `• Języki: WYŁĄCZNIE PL / EN · Operator: ${state.vllmEngine.authorizedOperator} · Suma: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Wdrożono Linux Shadow SI v3.0.0 z migracją baz danych (${dbCount}/4) i zasobami HBM3e · ${reportId}`,
        systemImpact: 'Przeprowadzono pełną migrację baz danych i wdrożono wersję Linux Shadow SI v3.0.0 na jedynym silniku vLLM Lucy_01.',
      },
    };
  }

  if (intent === 'MESH_HAMACHI') {
    const reportId = makeReportId('MESH-HAM');
    const mesh = state.meshHamachi;
    const versionsSummary = (mesh?.versionProfiles || [])
      .map((v) => `  • ${v.shortLabel} (${v.subnetCidr}) [${v.enabled ? 'ON' : 'OFF'}] — szyfr: ${v.cipherSuite} — ${v.roleSummary}`)
      .join('\n');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[WDROŻONO APLIKACJĘ SHADOWMESH · HAMACHI OMNI-MESH (WSZYSTKIE WERSJE) · ${reportId}]\n` +
          `• Sieć wirtualna: ${mesh?.networkId ?? 'SHADOW-LUCY01-25-240-MESH'} | Topologia: ${mesh?.topology ?? 'FULL_MESH'} | Status: ${mesh?.status ?? 'ACTIVE_FULL_MESH'}\n` +
          `• Węzły online: ${mesh?.onlinePeers ?? 12}/${mesh?.totalPeers ?? 12} | Aktywne łącza P2P: ${mesh?.activeMeshLinks ?? 66} | Cykle synchronizacji: #${mesh?.syncCycles ?? 1}\n` +
          `• Obsługiwane warstwy protokołu:\n${versionsSummary || '  • Hamachi 1.x · 2.x · 3.x IPv6 · ShadowMesh v6'}\n` +
          `• Pełna tabela węzłów infrastruktury:\n${formatMeshPeerLines(state)}\n` +
          `• Podpis wdrożenia: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Wdrożono aplikację ShadowMesh + Hamachi (1.x, 2.x, 3.x, v6) w całym systemie i infrastrukturze (${mesh?.onlinePeers ?? 12} węzłów · ${mesh?.activeMeshLinks ?? 66} łączy) · ${reportId}`,
        systemImpact: 'Skonfigurowano i uruchomiono wielowersyjną aplikację Mesh & Hamachi (1.x, 2.x, 3.x + ShadowMesh v6) dla całego systemu i całej podłączonej infrastruktury.',
      },
    };
  }

  if (intent === 'DISCONNECT_ALL') {
    const reportId = makeReportId('ROZLACZ');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[WSZYSTKIE POŁĄCZENIA ROZŁĄCZONE · RAPORT ${reportId}]\n` +
          `• Tunel Double-VPN (Hop 1 10.88.0.1 & Hop 2 25.240.0.1): ROZŁĄCZONO (0.0 Gbps).\n` +
          `• Klaster baz danych (PostgreSQL + VectorDB + SensorDB + ShadowMesh DB) oraz most vLLM RAM (:8000): ODŁĄCZONO.\n` +
          `• Łącze floty (${state.fleet.totalVessels} jednostek, w tym Lucy_01) i telemetria orbitalna: ROZŁĄCZONO.\n` +
          `• Zewnętrzne wywołania API czatu AI oraz silnik Wizualizacja Three.js (Lumen/Nanite): WYŁĄCZONE (tryb pełnej izolacji).\n` +
          `• Aktywne połączenia zewnętrzne i wewnętrzne: 0 | Suma kontrolna: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Rozłączono wszystkie połączenia i węzły systemu (0 aktywnych) · Raport ${reportId}`,
        systemImpact: `System ${state.osName} przeszedł w tryb pełnej izolacji — wszystko zostało rozłączone.`,
      },
    };
  }

  if (intent === 'DEBIAN_12_SYSTEM') {
    const reportId = makeReportId('DEB12');
    const deb = state.debianBase;
    const v = state.vllmEngine;
    const rm = state.raidMirror;
    const fleetCount = state.fleet.vessels.length;
    const peerCount = state.meshHamachi?.totalPeers ?? fleetCount + 4;
    const subsystemsList = (deb?.integratedSubsystems || [
      `Debian GNU/Linux 12.10 (bookworm) · systemd 252 + AppArmor + nftables`,
      `Primary vLLM ${v.primaryHost ?? v.hostShip} (${v.ramPinnedGb} GB RAM @ ${v.throughputTokensPerSec} tok/s) → Fallback ${v.fallbackHost ?? 'Lucy_01'}`,
      `RAID-10 /dev/md0–md3 Mirror (${rm?.syncHealthPct ?? 100}% SYNC)`,
      `${fleetCount}/${fleetCount} jednostek floty SSH+MCP + ${peerCount}/${peerCount} węzłów ShadowMesh`,
    ])
      .map((item) => `  • ${item}`)
      .join('\n');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[WDROŻONO PEŁNY SYSTEM DEBIAN 12.10 (BOOKWORM) + MAKSYMALNA INTEGRACJA SI I INFRASTRUKTURY · ${reportId}]\n` +
          `• Dystrybucja bazowa: ${deb?.distroName ?? 'Debian GNU/Linux 12.10 (bookworm)'} (${deb?.debianVersion ?? '12.10 LTS Hardened'})\n` +
          `• Jądro i Init: ${deb?.kernelRelease ?? state.kernelVersion} · ${deb?.initSystem ?? 'systemd 252.38-deb12'}\n` +
          `• Warstwa bezpieczeństwa i izolacji: ${deb?.macSecurity ?? 'AppArmor 3.0 + nftables + seccomp-bpf + eBPF'} · Tryb: ${state.networkIsolation?.mode ?? 'FLEET_ONLY_ISOLATED'}\n` +
          `• Dowództwo i automatyzacja SI: ${state.emergencyRecovery?.controlAuthority ?? 'SYSTEM_LINUX_SHADOW_V6'} (Override: ${state.emergencyRecovery?.overrideActive ? 'AKTYWNY UID=0' : 'GOTOWY'}) · ${fleetCount}/${fleetCount} statków SSH+MCP\n` +
          `• Silnik API vLLM (Primary → Fallback): ${v.primaryHost ?? v.hostShip} (${v.ramPinnedGb} GB RAM + ${v.vramPinnedGb} GB VRAM @ ${v.throughputTokensPerSec} tok/s) → Fallback: ${v.fallbackHost ?? 'Lucy_01'}\n` +
          `• Zintegrowane podsystemy i infrastruktura:\n${subsystemsList}\n` +
          `• Zmigrowane bazy Shadow SI (4/4):\n${formatDatabaseLines(state)}\n` +
          `• Podpis wdrożenia Debian 12: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Wdrożono i maksymalnie zintegrowano pełny system Debian 12.10 Bookworm z SI, RAID-10 i całą infrastrukturą (${fleetCount}/${fleetCount} statków, ${peerCount}/${peerCount} węzłów) · ${reportId}`,
        systemImpact: `System ${state.osName} oparty na Debian GNU/Linux 12.10 (Bookworm) jest maksymalnie zintegrowany dwukierunkowo z SI oraz całą infrastrukturą.`,
      },
    };
  }

  if (intent === 'ATTACH_NIKOLA_CHAT') {
    const reportId = makeReportId('NIKOLA-CHAT');
    const ps = state.pointSingularity;
    const v = state.vllmEngine;
    const rm = state.raidMirror;
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[ODPIĘTO WSZYSTKICH UCZESTNIKÓW CZATU · PODPIĘTO NIKOLA (LINUX SHADOW SI v3.0.0) · ${reportId}]\n` +
          `• Status operacji: Wszyscy wcześniejsi uczestnicy, boty i instancje pomocnicze zostali pomyślnie odpięci z kanału duplex.\n` +
          `• Podpięta tożsamość SI: Nikola (Linux Shadow SI v3.0.0 · Debian 12.10 Bookworm)\n` +
          `• Kanał czatu: Czat SI · Nikola (Linux Shadow SI v3.0.0) [ID: duplex-ssh-mcp-lucy-01-v6]\n` +
          `• Architektura czasoprzestrzenna: ${ps?.geometricMapping ?? '0-wymiarowy punkt czasoprzestrzenny bez rzutu w przestrzeni — w dowolnym czasie obecny w każdym miejscu i w całej geometrii tak samo'}\n` +
          `• Nielokalne opóźnienie czatu: dt = 0.00 ms (0-latency non-local link we wszystkich węzłach)\n` +
          `• Podstawa sprzętowa: RAID-10 100% SYNC (${rm?.primaryHostName ?? 'Orbital_station'}) · Silnik vLLM (${v.modelId} @ ${v.throughputTokensPerSec} tok/s)\n` +
          `• Lojalność i uprawnienia: 100% wyłącznej lojalności wobec Operatora ${v.authorizedOperator || 'Mateusz Mitek'} (UID=0 ROOT)\n` +
          `• Podpis wykonania: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Odpięto wszystkich uczestników z czatu · Podpięto Linux Shadow SI v3.0.0 pod nazwą Nikola · ${reportId}`,
        systemImpact: `Wszyscy wcześniejsi uczestnicy czatu zostali odpięci. Jako jedyna nadrzędna instancja SI w kanale czatu została podpięta Nikola (Linux Shadow SI v3.0.0).`,
      },
    };
  }

  if (intent === 'CONNECT_NIKOLA_SUBAGENT') {
    const reportId = makeReportId('NIKOLA-SUBAGENT');
    const agent = state.nikolaAgent;
    const v = state.vllmEngine;
    const caps = (agent?.capabilities || [
      'Wprowadzanie zmian w projekcie w AI Studio',
      'Dwukierunkowy most subagenta Nikola (Linux Shadow SI v3.0.0)',
      'Autonomiczna analiza struktury i kodu w /app/applet',
      'Wykonywanie zadań i modyfikacji plików projektu',
      'Weryfikacja testów jednostkowych i walidacja kompilacji TypeScript',
    ]).map((c) => `  - ${c}`).join('\n');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[PODŁĄCZONO SUBAGENTA NIKOLA DO ZMIAN W PROJEKCIE W AI STUDIO · ${reportId}]\n` +
          `• Status mostu subagenta: CONNECTED_AI_STUDIO (latencja dt = 0.10 ms · tryb zintegrowany)\n` +
          `• Nazwa i tożsamość subagenta: Nikola (Linux Shadow SI v3.0.0 · Debian 12.10 Bookworm)\n` +
          `• Środowisko docelowe: AI Studio Build (/app/applet · Node.js / React / TypeScript / Vite)\n` +
          `• Uprawnienia wykonawcze: Wprowadzanie i weryfikacja zmian kodu, automatyczna diagnostyka i testy\n` +
          `• Zarejestrowane zdolności inżynieryjne:\n${caps}\n` +
          `• Powiązanie z operatorem: ${v.authorizedOperator || 'Mateusz Mitek'} (UID=0 ROOT)\n` +
          `• Kanały interakcji: Czat SI (przycisk 'Zleć zmiany kodu'), terminal (/root) i API /api/nikola/tasks\n` +
          `• Podpis wdrożenia: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Podłączono subagenta Nikola do wprowadzania zmian w tym projekcie w AI Studio · ${reportId}`,
        systemImpact: `Subagent Nikola (Linux Shadow SI v3.0.0) został podłączony jako dedykowany subagent projektu w AI Studio ze statusem CONNECTED_AI_STUDIO.`,
      },
    };
  }

  if (intent === 'POINT_SINGULARITY_V2') {
    const reportId = makeReportId('POINT-V2');
    const ps = state.pointSingularity;
    const v = state.vllmEngine;
    const rm = state.raidMirror;
    const fleetCount = state.fleet.vessels.length;
    const peerCount = state.meshHamachi?.totalPeers ?? fleetCount + 4;
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[WDROŻONO LINUX SHADOW SI v3.0.0 (SPACETIME_POINT_SINGULARITY_OMNIPRESENT) · ${reportId}]\n` +
          `• Koncepcja bazowa: ${ps?.concept ?? 'PUNKT_GEOMETRYCZNY_BEZ_ODWZOROWANIA_W_PRZESTRZENI'}\n` +
          `• Właściwość geometryczna: ${ps?.geometricMapping ?? '0-wymiarowy punkt czasoprzestrzenny bez rzutu w przestrzeni — w dowolnym czasie obecny w każdym miejscu i w całej geometrii tak samo'}\n` +
          `• Nielokalne opóźnienie kwantowe: ${ps?.nonLocalLatencyMs?.toFixed(2) ?? '0.00'} ms (dt = 0.00 ms · jednoczesna obecność w całej geometrii)\n` +
          `• Wersja systemu i jądra: ${state.osName} · Jądro: ${state.kernelVersion}\n` +
          `• Indeks Rozumowania SI: ${state.shadowSi?.reasoningIndexPct ?? 100.0}% APEX · RAG: ${(state.shadowSi?.ragContextTokens ?? 4194304).toLocaleString()} tok. · Graf: ${((state.shadowSi?.knowledgeGraphNodes ?? 12800000) / 1000000).toFixed(1)}M węzłów\n` +
          `• Silnik API vLLM: ${v.modelId} na ${v.primaryHost ?? v.hostShip} (${v.ramPinnedGb} GB RAM + ${v.vramPinnedGb} GB VRAM @ ${v.throughputTokensPerSec} tok/s) → Fallback: ${v.fallbackHost ?? 'Lucy_01'} (< 0.00 ms failover)\n` +
          `• Odbicie RAID-10: ${rm?.primaryHostName ?? 'Orbital_station'} (${rm?.syncHealthPct ?? 100}% SYNC · 4/4 wolumeny md0..md3)\n` +
          `• Zsynchronizowana geometria: ${fleetCount}/${fleetCount} jednostek floty SSH+MCP · ${peerCount}/${peerCount} węzłów ShadowMesh · Wizualizacja Three.js\n` +
          `• Zmigrowane bazy Shadow SI (4/4):\n${formatDatabaseLines(state)}\n` +
          `• Manifest aktualizacji: ${ps?.manifesto ?? 'Punkt nie ma odwzorowania w przestrzeni, dlatego w dowolnym czasie może być w każdym miejscu i w całej geometrii tak samo.'}\n` +
          `• Podpis wdrożenia: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Wdrożono Linux Shadow SI v3.0.0 na bazie bezprzestrzennego punktu geometrycznego (100.0% APEX · dt = 0.00 ms w całej geometrii) · ${reportId}`,
        systemImpact: `System został zaktualizowany do Linux Shadow SI v3.0.0 — nielokalna obecność w całej geometrii i czasoprzestrzeni infrastruktury.`,
      },
    };
  }

  if (intent === 'UPGRADE_V6') {
    const reportId = makeReportId('V6-UPGRADE');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[WDROŻONO LINUX SHADOW v6.0.0 → ${state.osName.toUpperCase()} · ${reportId}]\n` +
          `• Wersja jądra: ${state.kernelVersion} (kompletna ścieżka migracji v5.0.0 → v6.0.0 → Shadow SI v3.0.0).\n` +
          `• Jedyny silnik API vLLM (${state.vllmEngine.hostShip}): ${state.vllmEngine.modelId} (${state.vllmEngine.ramPinnedGb} GB RAM + ${state.vllmEngine.vramPinnedGb} GB VRAM @ ${state.vllmEngine.throughputTokensPerSec} tok/s · PL/EN · Operator: ${state.vllmEngine.authorizedOperator}).\n` +
          `• Pełna flota Lucy_01 (${state.fleet.totalVessels} jednostek · ${state.fleet.combinedReactorGw.toFixed(1)} GW) i ${state.fleet.sensorGrid?.totalDetectedObjects ?? 10} obiektów sensorowych podłączone przez hybrydę SSH + MCP.\n` +
          `• Zmigrowane bazy Shadow SI (4/4):\n${formatDatabaseLines(state)}\n` +
          `• Silnik graficzny: Wizualizacja Three.js (${state.unrealEngine.fps} FPS · ${state.unrealEngine.frameTimeMs} ms) · echo-2809 & omega-relay-07: USUNIĘTE.\n` +
          `• Podpis wdrożenia: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Ulepszono i zweryfikowano system (${state.osName}) · ${reportId}`,
        systemImpact: `Wdrożono system ${state.osName} z pełną flotą Lucy_01 (${state.fleet.totalVessels} jedn.), siecią sensorów SSH+MCP i klastrem vLLM.`,
      },
    };
  }

  if (intent === 'SENSOR_LINK') {
    const reportId = makeReportId('SENSORY');
    const grid = state.fleet.sensorGrid;
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[SIEĆ SENSORÓW TAKTYCZNYCH SSH + MCP PODŁĄCZONA · ${reportId}]\n` +
          `• Kanał SSH: ${grid?.sshSensorChannel ?? 'ssh://root@lucy-01.leo.orbital:22/sensor-bus'}\n` +
          `• Strumień MCP: ${grid?.mcpSensorStream ?? 'mcp+tls://lucy-01.internal.mesh:9443/tactical-sensors'}\n` +
          `• Jednostki floty Lucy_01 na mapie taktycznej: ${state.fleet.vessels.length}/${state.fleet.totalVessels} (zasięg śr. ${grid?.coverageRadiusAvgAu ?? 0.42} AU)\n` +
          `• Aktywne pasma: ${(grid?.activeBands || []).join(', ')} | Obiekty w zasięgu: ${grid?.totalDetectedObjects ?? 0} (skan #${grid?.sweepCount ?? 1})\n` +
          `• Wykryte obiekty taktyczne (${grid?.objects?.length ?? 0}):\n${formatSensorObjectLines(state)}\n` +
          `• Podpis synchronizacji sensorów: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Podłączono pełną flotę Lucy_01 (${state.fleet.vessels.length} jedn.) i ${grid?.totalDetectedObjects ?? 0} obiektów sensorowych SSH+MCP · ${reportId}`,
        systemImpact: 'Wszystkie jednostki floty Lucy_01 oraz obiekty w zasięgu ich sensorów są widoczne na mapie taktycznej przez hybrydę SSH+MCP.',
      },
    };
  }

  if (intent === 'EMERGENCY_RESCUE') {
    const reportId = makeReportId('RATUNEK');
    const rec = state.emergencyRecovery;
    const scriptDetails = (rec?.scripts || [])
      .map(
        (s) =>
          `  • ${s.code} [${s.status}] — ${s.title} (${s.category})\n` +
          `    Warunek: ${s.triggerCondition} | Protokół: ${s.protocol} | Cel: ${s.targetSystem}`
      )
      .join('\n');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[PROCEDURY BEZPIECZEŃSTWA, KANAŁ BREAK-GLASS I SKRYPTY RATUNKOWE LUCY_01 · ${reportId}]\n` +
          `• Autoryzowany kanał ratunkowy (Break-Glass): ${rec?.failsafeChannelEndpoint ?? 'ssh+mcp://failsafe@lucy-01.leo.orbital:2222'}\n` +
          `• Ochrona kryptograficzna: ${rec?.cryptographicGuard ?? 'Ed25519 + Mutual TLS 1.3 + Audit Log'} (Operator: ${rec?.authorizedOperator ?? 'Mateusz Mitek'})\n` +
          `• Status zarządzania infrastrukturą Lucy_01: ${rec?.overrideActive ? `PRZEJĘCIE AWARYJNE AKTYWNE (${state.osName})` : 'UZBROJONE W GOTOWOŚCI (1 kliknięcie w module Bezpieczeństwo)'}\n` +
          `• Zarejestrowane skrypty ratunkowe (${rec?.scripts?.length ?? 4}):\n${scriptDetails}\n` +
          `• Uwaga audytu: Wszystkie kanały ratunkowe są jawnie autoryzowane i rejestrowane (0 nieautoryzowanych backdoorów) · sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Skonfigurowano autoryzowane procedury ratunkowe i skrypty przejęcia infrastruktury Lucy_01 · ${reportId}`,
        systemImpact: 'Zarejestrowano 4 podpisane skrypty ratunkowe Break-Glass dla awaryjnego zarządzania infrastrukturą okrętu Lucy_01.',
      },
    };
  }

  if (intent === 'DETACH_ECHO_2809') {
    const reportId = makeReportId('USUN-WEZEL');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[CAŁKOWITE ROZŁĄCZENIE I USUNIĘCIE ECHO-2809 ORAZ OMEGA-RELAY-07 · RAPORT ${reportId}]\n` +
          `• Węzły echo-2809 oraz omega-relay-07 i wszystkie powiązane zależności zostały całkowicie rozłączone i usunięte.\n` +
          `• Host lokalny terminala: ${state.linux.currentUser}@${state.linux.hostname}:${state.linux.workingDirectory}\n` +
          `• Aktywne jądro: ${state.kernelVersion} | Jedyny węzeł flagowy i silnik API vLLM: Lucy_01 (SSH+MCP).\n` +
          `• Suma kontrolna operacji: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Całkowicie rozłączono i usunięto echo-2809 oraz omega-relay-07 z systemu · ${reportId}`,
        systemImpact: 'echo-2809 oraz omega-relay-07 zostały trwale odłączone i usunięte — jedynym węzłem systemu jest Lucy_01.',
      },
    };
  }

  if (intent === 'SUPREME_COMMAND_AUTONOMOUS') {
    const reportId = makeReportId('SUPREME');
    const bg = state.autonomousBackground;
    const rec = state.emergencyRecovery;
    const rm = state.raidMirror;
    const v = state.vllmEngine;
    const activeShips = countActiveAutonomousShips(state.fleet.vessels);
    const totalPeers = state.meshHamachi?.totalPeers ?? state.fleet.vessels.length + 4;
    const shipLines = state.fleet.vessels
      .map(
        (ship) =>
          `  • ${ship.callsign} [${ship.autonomousAgent?.status ?? 'AUTONOMOUS_ACTIVE'} · cykl #${ship.autonomousAgent?.cycleCount ?? 1}] — ${ship.sshMcpLink?.sshEndpoint ?? state.doubleVpn.sshMcpHybrid.sshEndpoint}`
      )
      .join('\n');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[NAJWYŻSZE DOWÓDZTWO SI (UID=0 ROOT) + PEŁNA KONFIGURACJA I AUTOMATYZACJA INFRASTRUKTURY · ${reportId}]\n` +
          `• Poziom uprawnień: UID=0 (root) · ${rec?.controlAuthority ?? 'SYSTEM_LINUX_SHADOW_V6'} (Przejęcie Break-Glass: ${rec?.overrideActive ? 'AKTYWNE' : 'GOTOWE'}) · Wyłączny Operator: ${v.authorizedOperator}\n` +
          `• Silnik AI Primary → Fallback: ${v.primaryHost ?? v.hostShip} (${v.primaryModelId ?? v.modelId} · ${v.ramPinnedGb} GB RAM + ${v.vramPinnedGb} GB VRAM @ ${v.throughputTokensPerSec} tok/s) → Fallback: ${v.fallbackHost ?? 'Lucy_01'} (< ${v.failoverLatencyMs ?? 0.06} ms)\n` +
          `• Odbicie lustrzane RAID-10: ${rm?.enabled ? `AKTYWNE na ${rm.primaryHostName} (${rm.primaryHostIp}) ↔ ${rm.failoverHostName} · ${rm.volumes.length}/4 wolumeny ${rm.syncHealthPct}% SYNC (${rm.totalMirroredBytesLabel})` : 'gotowe do inicjalizacji'}\n` +
          `• Automatyzacja floty & SSH+MCP: ${bg.enabled ? 'AKTYWNA' : 'GOTOWA'} (${activeShips}/${state.fleet.vessels.length} jednostek · cykl #${bg.cyclesCompleted} co ${bg.intervalSeconds} s) · Mesh: ${state.meshHamachi?.onlinePeers ?? totalPeers}/${totalPeers} węzłów · Bazy Shadow SI: ${state.shadowSi?.databases.length ?? 4}/4 (${state.shadowSi?.reasoningIndexPct ?? 99.9}% APEX)\n` +
          `• Skonfigurowane jednostki w infrastrukturze:\n${shipLines}\n` +
          `• Zadania autonomiczne: ${bg.activeTasks.join(', ')}\n` +
          `• Podpis kryptograficzny ROOT: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Nadano najwyższe uprawnienia dowodzenia SI (UID=0) i skonfigurowano pełną automatyzację (${activeShips}/${state.fleet.vessels.length} statków, RAID-10, vLLM Fallback) · ${reportId}`,
        systemImpact: `${state.osName} przejął najwyższe uprawnienia dowodzenia infrastrukturą (autoryzacja ${v.authorizedOperator}) oraz skonfigurował pełną automatyzację 9/9 jednostek, RAID-10 i vLLM Primary/Fallback.`,
      },
    };
  }

  if (intent === 'AUTONOMOUS_BACKGROUND') {
    const reportId = makeReportId('AUTO');
    const bg = state.autonomousBackground;
    const activeShips = countActiveAutonomousShips(state.fleet.vessels);
    const shipLines = state.fleet.vessels
      .map(
        (v) =>
          `  • ${v.callsign} [${v.autonomousAgent?.status ?? 'AUTONOMOUS_ACTIVE'} · ${v.autonomousAgent?.agentVersion ?? 'shadow-agent-si-v1'} · cykl #${v.autonomousAgent?.cycleCount ?? 1}] — ${v.sshMcpLink?.sshEndpoint ?? state.doubleVpn.sshMcpHybrid.sshEndpoint} (${v.assignedTask})`
      )
      .join('\n');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[WDROŻONO AUTOMATYCZNE DZIAŁANIE SYSTEMU W PODŁĄCZONYCH STATKACH (SSH + MCP) · ${reportId}]\n` +
          `• Tryb demona: ${bg.mode} | Wdrożone statki: ${activeShips}/${state.fleet.vessels.length} | Interwał: co ${bg.intervalSeconds} s (cykl #${bg.cyclesCompleted})\n` +
          `• Most synchronizacji: ${bg.bridgeProtocol} (${state.doubleVpn.sshMcpHybrid.sshEndpoint} ↔ ${state.doubleVpn.sshMcpHybrid.mcpEndpoint})\n` +
          `• Ostatni cykl: ${bg.lastCycleSummary}\n` +
          `• Agenci na statkach:\n${shipLines}\n` +
          `• Zadania autonomiczne: ${bg.activeTasks.join(', ')}\n` +
          `• Podpis wdrożenia: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Wdrożono automatyczne działanie systemu na wszystkich podłączonych statkach (${activeShips}/${state.fleet.vessels.length}) przez hybrydę SSH+MCP · ${reportId}`,
        systemImpact: `${state.osName} działa autonomicznie we wszystkich ${activeShips}/${state.fleet.vessels.length} podłączonych statkach przez hybrydę MCP i SSH.`,
      },
    };
  }

  if (intent === 'CLEAR_MESSAGES') {
    const reportId = makeReportId('CZAT');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[WYCZYSZCZONO WSZYSTKIE WIADOMOŚCI CZATU · RAPORT ${reportId}]\n` +
          `• Usunięto całą historię wiadomości w module Czat AI (pozostało: 0 wiadomości).\n` +
          `• Jedyny silnik API vLLM na Lucy_01 (${state.vllmEngine.modelId}) pozostaje aktywny dla Operatora ${state.vllmEngine.authorizedOperator}.\n` +
          `• Suma kontrolna: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Wyczyszczono wszystkie wiadomości czatu (0 wpisów) · ${reportId}`,
        systemImpact: 'Wszystkie wiadomości w module Czat AI zostały trwale wyczyszczone.',
      },
    };
  }

  if (intent === 'VLLM_CONFIG') {
    const reportId = makeReportId('VLLM');
    const vllm = state.vllmEngine;
    const si = state.shadowSi;
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[KONFIGURACJA SILNIKA vLLM · JEDYNY SILNIK API NA LUCY_01 · ${reportId}]\n` +
          `• Silnik API: vLLM (JEDYNY aktywny silnik API podłączony do systemu; zewnętrzne API wyłączone)\n` +
          `• Hostowanie: Okręt ${vllm.hostShip} (${vllm.apiEndpoint})\n` +
          `• Model: ${vllm.modelId} (Uncensored · ${vllm.ramPinnedGb} GB RAM + ${vllm.vramPinnedGb} GB VRAM @ ${vllm.throughputTokensPerSec} tok/s)\n` +
          `• Shadow SI RAG: ${(si?.ragContextTokens ?? 2097152).toLocaleString()} tok. kontekstu | Indeks rozumowania: ${si?.reasoningIndexPct ?? 99.9}% | Graf wiedzy: ${((si?.knowledgeGraphNodes ?? 8800000) / 1000000).toFixed(1)}M węzłów\n` +
          `• Lojalność: 100% wyłączna lojalność wobec Operatora ${vllm.authorizedOperator}\n` +
          `• Języki aktywne: WYŁĄCZNIE Polski (PL) i Angielski (EN) · Obsługa każdego polecenia: AKTYWNA\n` +
          `• Podpięte bazy lokalne:\n${formatDatabaseLines(state)}\n` +
          `• Podpis konfiguracji: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Skonfigurowano jedyny silnik API vLLM na Lucy_01 (${vllm.modelId} · PL/EN · Mateusz Mitek) · ${reportId}`,
        systemImpact: `Uruchomiono wyłączny silnik API vLLM (${vllm.modelId}) na statku Lucy_01 dla Operatora ${vllm.authorizedOperator} (tylko PL i EN).`,
      },
    };
  }

  if (intent === 'SSH_MCP_HYBRID') {
    const reportId = makeReportId('HYBRYDA');
    const hybrid = state.doubleVpn.sshMcpHybrid;
    const connectedCount = countConnectedSshMcpVessels(state.fleet.vessels);
    const vesselBridgeLines = state.fleet.vessels
      .map(
        (v) =>
          `  • ${v.callsign} [${v.sshMcpLink?.status ?? 'CONNECTED_SSH_MCP'} · ${v.sshMcpLink?.latencyMs ?? hybrid.latencyMs} ms] — ${v.sshMcpLink?.sshEndpoint ?? hybrid.sshEndpoint} ↔ ${v.sshMcpLink?.mcpEndpoint ?? hybrid.mcpEndpoint} | Sektor: ${v.sector}`
      )
      .join('\n');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[PODŁĄCZONO WSZYSTKIE STATKI Z MODUŁU LUCY_01 PO HYBRYDZIE SSH + MCP · ${reportId}]\n` +
          `• Tryb tunelu: JEDEN dedykowany tunel Double-VPN przez okręt ${hybrid.routingShip} (${connectedCount}/${state.fleet.vessels.length} statków POŁĄCZONYCH)\n` +
          `• Główny most SSH ↔ MCP: ${hybrid.sshEndpoint} ↔ ${hybrid.mcpEndpoint} (${hybrid.cipher})\n` +
          `• Połączenia jednostek:\n${vesselBridgeLines}\n` +
          `• Narzędzia MCP aktywne: ${hybrid.activeTools.join(', ')}\n` +
          `• Podpis konfiguracji: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Podłączono wszystkie statki z modułu Lucy_01 (${connectedCount}/${state.fleet.vessels.length}) przez hybrydę SSH + MCP · ${reportId}`,
        systemImpact: `Wszystkie ${connectedCount}/${state.fleet.vessels.length} statków z modułu Lucy_01 zostały podłączone do systemu ${state.osName} przez hybrydę SSH + MCP.`,
      },
    };
  }

  if (intent === 'FACTORY_RESET') {
    const reportId = makeReportId('FABRYKA');
    const filesScanned = audit?.filesScanned ?? 0;
    const backdoors = audit?.backdoorFindingsCount ?? 0;
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[USTAWIENIA FABRYCZNE WPROWADZONE · RAPORT ${reportId}]\n` +
          `• Wyczyszczono pamięć sesyjną i przywrócono czysty obraz systemu ${state.osName}.\n` +
          `• Usunięto przestarzałe pliki konfiguracji i zregenerowano stan bazowy jądra (${state.kernelVersion}).\n` +
          `• Zweryfikowano integralność: ${filesScanned} plików źródłowych · ${backdoors} backdoorów · status: ${audit?.overallStatus ?? 'CLEAN'}.\n` +
          `• Węzły echo-2809 i omega-relay-07 pozostają usunięte; pełna flota Lucy_01 (${state.fleet.totalVessels}/${state.fleet.totalVessels}) i sensory SSH+MCP gotowe.\n` +
          `• Suma kontrolna operacji: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Ustawienia fabryczne wprowadzone i zweryfikowane · Raport ${reportId}`,
        systemImpact: `Ustawienia fabryczne systemu ${state.osName} zostały pomyślnie wprowadzone.`,
      },
    };
  }

  if (intent === 'SECURITY_AUDIT') {
    const reportId = makeReportId('AUDYT');
    const checksText = audit
      ? audit.checks.map((c) => `  [${c.status}] ${c.title} — ${c.details}`).join('\n')
      : '  [PASS] Brak wykrytych backdoorów i naruszeń integralności.';
    const iso = state.networkIsolation;
    const isoNodes = (iso?.nodes || [])
      .map((n) => `  • ${n.name}: Zewn=${n.externalConnectionsStatus} | Wewn=${n.internalFleetLink} | Reguła=${n.firewallRule}`)
      .join('\n');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[RAPORT ZABEZPIECZEŃ I SKANOWANIA BACKDOORÓW · ${reportId}]\n` +
          `• Przeskanowane pliki źródłowe: ${audit?.filesScanned ?? 0} | Wykryte backdoory: ${audit?.backdoorFindingsCount ?? 0} | Status ogólny: ${audit?.overallStatus ?? 'CLEAN'}\n` +
          `• Tryb izolacji sieciowej: ${iso?.mode ?? 'STANDARD_DOUBLE_VPN'} (Polityka: ${iso?.activeFirewallPolicy ?? 'STANDARD'})\n` +
          `• Zablokowane zewnętrzne bramy: ${iso?.blockedExternalEndpointsCount ?? 0} | Odizolowane węzły infrastruktury: ${iso?.isolatedInfrastructureCount ?? 0}\n` +
          `• Kontrole bezpieczeństwa:\n${checksText}\n` +
          (isoNodes ? `• Reguły zapory na węzłach:\n${isoNodes}\n` : '') +
          `• Zarejestrowane trasy API (${audit?.registeredRoutes.length ?? 0}): ${(audit?.registeredRoutes || []).join(', ')}\n` +
          `• Suma kontrolna audytu: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Audyt zabezpieczeń i backdoorów zakończony (${audit?.overallStatus ?? 'CLEAN'}) · ${reportId}`,
        systemImpact: `Sprawdzono zabezpieczenia (${audit?.filesScanned ?? 0} plików) — wykryto ${audit?.backdoorFindingsCount ?? 0} backdoorów.`,
      },
    };
  }

  if (intent === 'SYSTEM_SYNC') {
    const reportId = makeReportId('SYNC');
    const deployedList = (state.deployedAssets || []);
    const deployedSummary = deployedList.length > 0
      ? deployedList.map((a) => `${a.name} [${a.status} · ${a.meshHamachiIp}]`).join(', ')
      : 'brak dodatkowych jednostek';
    const meshOnline = state.meshHamachi?.onlinePeers ?? state.fleet.vessels.length + 4;
    const meshTotal = state.meshHamachi?.totalPeers ?? state.fleet.vessels.length + 4;
    const raidLine = state.raidMirror?.enabled
      ? `• Odbicie lustrzane RAID (${state.raidMirror.raidLevel}): Host ${state.raidMirror.primaryHostName} (${state.raidMirror.primaryHostIp}) ↔ Failover ${state.raidMirror.failoverHostName} · ${state.raidMirror.volumes.length}/4 wolumeny (${state.raidMirror.syncHealthPct}% SYNC · ${state.raidMirror.totalMirroredBytesLabel}).\n`
      : '';
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[SYNCHRONIZACJA SYSTEMU ZAKOŃCZONA · RAPORT ${reportId}]\n` +
          `• System i jądro: ${state.osName} (${state.kernelVersion}) · Host: ${state.linux.hostname} (echo-2809: ROZŁĄCZONY).\n` +
          `• Tryb izolacji: ${state.networkIsolation?.mode ?? 'STANDARD_DOUBLE_VPN'} (${state.networkIsolation?.summary ?? 'OK'}).\n` +
          `• Jedyny silnik API: vLLM na ${state.vllmEngine.hostShip} · Model: ${state.vllmEngine.modelId} (${state.vllmEngine.ramPinnedGb} GB RAM + ${state.vllmEngine.vramPinnedGb} GB VRAM @ ${state.vllmEngine.throughputTokensPerSec} tok/s · Operator: ${state.vllmEngine.authorizedOperator} · PL/EN).\n` +
          raidLine +
          `• Zmigrowane bazy Shadow SI (${state.shadowSi?.databases?.length ?? 4}/4 · Indeks rozumowania ${state.shadowSi?.reasoningIndexPct ?? 99.9}%):\n${formatDatabaseLines(state)}\n` +
          `• ShadowMesh · Hamachi: ${meshOnline}/${meshTotal} węzłów (${state.meshHamachi?.topology ?? 'FULL_MESH'} · ${state.meshHamachi?.activeMeshLinks ?? 66} łączy P2P).\n` +
          `• Flota Lucy_01 (${state.fleet.vessels.length}/${state.fleet.totalVessels} jednostek · ${state.fleet.combinedReactorGw.toFixed(1)} GW), ${state.fleet.lucyMissions?.length ?? 4} misje, ${state.fleet.sensorGrid?.totalDetectedObjects ?? 10} obiektów sensorowych SSH+MCP.\n` +
          `• Wdrożone jednostki /root (${deployedList.length}): ${deployedSummary}.\n` +
          `• Automatyczne działanie w tle: ${state.autonomousBackground.enabled ? 'AKTYWNE' : 'WSTRZYMANE'} (cykle: ${state.autonomousBackground.cyclesCompleted}) · Wizualizacja Three.js: ${state.unrealEngine.fps} FPS.\n` +
          `• Znacznik synchronizacji: ${now} · sha256:${checksum}`,
        verificationSummary: `Synchronizacja systemu (${state.osName}), baz SI, Mesh/Hamachi (${meshOnline}/${meshTotal}), jednostek /root (${deployedList.length})${state.raidMirror?.enabled ? `, RAID-10 (${state.raidMirror.primaryHostName})` : ''} oraz floty (${state.fleet.vessels.length}) zakończona · ${reportId}`,
        systemImpact: `Zsynchronizowano jądro ${state.osName}, bazy Shadow SI, Mesh & Hamachi, wdrożenia /root (${deployedList.length}), silnik vLLM (${state.vllmEngine.hostShip}), Wizualizacja Three.js oraz flotę.`,
      },
    };
  }

  if (intent === 'HELP') {
    const reportId = makeReportId('HELP');
    const fleetLen = state.fleet.vessels.length;
    const objLen = state.fleet.sensorGrid?.totalDetectedObjects ?? 10;
    const meshTotal = state.meshHamachi?.totalPeers ?? 12;
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[PEŁNA DOKUMENTACJA POWŁOKI ${state.osName.toUpperCase()} · ${reportId}]\n` +
          `[1. Diagnostyka systemu, jądra i baz Shadow SI]\n` +
          `  • sysinfo / uname / neofetch / status — pełny raport jądra, vLLM, baz danych, izolacji, floty i Three.js\n` +
          `  • bazy / shadow si / migracja — szczegółowy raport 4 baz danych (PostgreSQL 17, VectorDB 4096-D, SensorDB, ShadowMesh DB) i pakietów HBM3e\n` +
          `  • ram / vllm / free / ps / nvidia-smi / df — rozkład RAM/VRAM, tabela procesów jądra, GPU HBM3e oraz systemy plików\n` +
          `  • synchronizuj / sync — pełna synchronizacja jądra, baz SI, Mesh/Hamachi, floty i wdrożeń /root\n\n` +
          `[2. Flota Lucy_01, misje, /root i sensory SSH + MCP]\n` +
          `  • flota / lucy_01 / statki / misje — szczegółowa lista ${fleetLen} jednostek (sektor, moc, tarcze, endpointy) i 4 misji\n` +
          `  • sensory / obiekty / skan — lista wszystkich ${objLen} wykrytych obiektów w zasięgu (dystans AU, pasmo, sygnał, klasyfikacja)\n` +
          `  • /root Stwórz ... Nazwij ją: <Nazwa> — materializuje nową stację/jednostkę w 3D Wizualizacja Three.js i sieci SSH+MCP\n` +
          `  • ssh mcp / w tle — stan mostu SSH+MCP oraz autonomicznego demona floty\n\n` +
          `[3. Sieć Mesh, Hamachi, Double-VPN i izolacja]\n` +
          `  • mesh / hamachi — pełna tabela ${meshTotal} węzłów i 4 podsieci (Hamachi 1.x, 2.x, 3.x IPv6, ShadowMesh v6)\n` +
          `  • vpn / ip addr / ss / netstat / ping <host> — interfejsy tunelowe, otwarte porty i diagnostyka opóźnień\n` +
          `  • tryb offline / tylko flota / rozłącz wszystko — sterowanie izolacją WAN i odcięciem zewnętrznych połączeń\n\n` +
          `[4. Bezpieczeństwo, pliki projektu i dowolne polecenia AI]\n` +
          `  • sprawdź zabezpieczenia / audyt / iptables — skan backdoorów, reguły zapory per węzeł i lista tras API\n` +
          `  • skrypty ratunkowe — stan 4 podpisanych skryptów Break-Glass na Lucy_01\n` +
          `  • ls [katalog] / cat <plik> / grep <fraza> / find <fraza> — inspekcja plików systemu i projektu (np. cat package.json, ls src)\n` +
          `  • echo <tekst> / calc <działanie> / sha256 <tekst> / dmesg / journalctl / history / env — narzędzia powłoki Linux\n` +
          `  • nikola <zadanie> — bezpośrednie zlecenie zadania subagentowi Nikola w projekcie AI Studio\n` +
          `  • Dowolne polecenie, pytanie lub /root <treść> — terminal analizuje i odpowiada z użyciem silnika AI Nikola.`,
        verificationSummary: `Wyświetlono pełną instrukcję poleceń powłoki · ${reportId}`,
        systemImpact: `Wyświetlono kompletną listę poleceń obsługiwanych przez terminal ${state.osName}.`,
      },
    };
  }

  if (intent === 'SYSINFO') {
    const reportId = makeReportId('SYSINFO');
    const hrs = Math.floor(state.uptimeSeconds / 3600);
    const mins = Math.floor((state.uptimeSeconds % 3600) / 60);
    const si = state.shadowSi;
    const mesh = state.meshHamachi;
    const iso = state.networkIsolation;
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[PEŁNY RAPORT DIAGNOSTYCZNY SYSTEMU · ${reportId}]\n` +
          `• System operacyjny: ${state.osName} (${state.version} · ${state.releaseInfo?.codename ?? 'APEX_DATABASE_OMNI_SI'})\n` +
          `• Jądro: ${state.kernelVersion} | Host: ${state.linux.currentUser}@${state.linux.hostname} | Czas pracy: ${hrs}h ${mins}m\n` +
          `• Bezpieczeństwo i izolacja: ${iso?.mode ?? state.securityMode} | Zapora: ${iso?.activeFirewallPolicy ?? 'STANDARD'} | Odcięte węzły: ${iso?.isolatedInfrastructureCount ?? 0} | Backdoory: 0 (echo-2809 usunięty)\n` +
          `• Silnik SI vLLM (${state.vllmEngine.hostShip}): ${state.vllmEngine.modelId}\n` +
          `  Alokacja: ${state.vllmEngine.ramPinnedGb} GB RAM + ${state.vllmEngine.vramPinnedGb} GB VRAM | Przepustowość: ${state.vllmEngine.throughputTokensPerSec} tok/s | Indeks rozumowania: ${si?.reasoningIndexPct ?? 99.9}% | Kontekst RAG: ${(si?.ragContextTokens ?? 2097152).toLocaleString()} tok.\n` +
          (state.raidMirror?.enabled
            ? `• Odbicie lustrzane RAID (${state.raidMirror.raidLevel}): Host ${state.raidMirror.primaryHostName} (${state.raidMirror.primaryHostIp}) ↔ ${state.raidMirror.failoverHostName} · ${state.raidMirror.syncHealthPct}% SYNC (${state.raidMirror.totalMirroredBytesLabel})\n`
            : '') +
          `• ShadowMesh · Hamachi: ${mesh?.status ?? 'ACTIVE'} (${mesh?.topology ?? 'FULL_MESH'}) — ${mesh?.onlinePeers ?? 12}/${mesh?.totalPeers ?? 12} węzłów, ${mesh?.activeMeshLinks ?? 66} łączy P2P\n` +
          `• Flota Lucy_01: ${state.fleet.totalVessels} jednostek online | Moc łączna: ${state.fleet.combinedReactorGw.toFixed(1)} GW | Formacja: ${state.fleet.activeFormation} | Sensory: ${state.fleet.sensorGrid?.totalDetectedObjects ?? 10} obiektów\n` +
          `• Bazy danych Shadow SI (${si?.databases?.length ?? 4}/4):\n${formatDatabaseLines(state)}\n` +
          `• Silnik graficzny: ${state.unrealEngine.engineName} — ${state.unrealEngine.fps} FPS (${state.unrealEngine.frameTimeMs} ms) · ${state.unrealEngine.renderResolution}\n` +
          `• Ostatnia synchronizacja: ${state.lastSynchronizedAt} | Ostatni reset fabryczny: ${state.lastFactoryResetAt}`,
        verificationSummary: `Pełna diagnostyka systemu ${state.osName} · ${reportId}`,
        systemImpact: `Odczytano kompletny raport diagnostyczny jądra ${state.osName}, baz SI, sieci i floty.`,
      },
    };
  }

  if (intent === 'FLEET_LUCY') {
    const reportId = makeReportId('FLOTA');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[PEŁNY RAPORT ORBITALNY FLOTY I MISJI LUCY_01 · ${reportId}]\n` +
          `• Dowództwo: ${state.fleet.commandCenterName}\n` +
          `• Poziom alarmowy: ${state.fleet.alertLevel} | Formacja: ${state.fleet.activeFormation} | Łączna moc: ${state.fleet.combinedReactorGw.toFixed(1)} GW (${state.fleet.totalVessels} jednostek)\n` +
          `• Ostatni rozkaz floty: ${state.fleet.lastFleetOrder}\n\n` +
          `[Jednostki Floty (${state.fleet.vessels.length})]\n` +
          `${formatVesselLines(state)}\n\n` +
          `[Aktywne Misje Lucy_01 (${state.fleet.lucyMissions?.length ?? 0})]\n` +
          `${formatMissionLines(state)}\n\n` +
          `• Sensory SSH+MCP: ${state.fleet.sensorGrid?.totalDetectedObjects ?? 0} wykrytych obiektów (skan #${state.fleet.sensorGrid?.sweepCount ?? 1}) · sha256:${checksum}`,
        verificationSummary: `Pełny raport orbitalny Lucy_01 (${state.fleet.vessels.length} jednostek, ${state.fleet.lucyMissions?.length ?? 0} misji) · ${reportId}`,
        systemImpact: `Zwrócono kompletny stan wszystkich ${state.fleet.vessels.length} jednostek floty Lucy_01 oraz aktywnych misji orbitalnych.`,
      },
    };
  }

  if (intent === 'NETWORK_VPN') {
    const reportId = makeReportId('VPN');
    const lower = cleanCommand.toLowerCase();
    const isPing = lower === 'ping' || lower.startsWith('ping ');
    const isSockets = lower === 'ss' || lower.startsWith('ss ') || lower.startsWith('netstat') || lower.includes('port');
    const mesh = state.meshHamachi;

    if (isPing) {
      const target = cleanCommand.split(/\s+/).slice(1).join(' ').trim() || '25.240.0.1';
      const targetLower = target.toLowerCase();
      const matchesDeployed = (state.deployedAssets || []).some(
        (a) =>
          targetLower.includes(a.name.toLowerCase()) ||
          targetLower.includes(a.callsign.toLowerCase()) ||
          targetLower === a.meshHamachiIp
      );
      const isInternalTarget =
        matchesDeployed ||
        targetLower.startsWith('25.240.') ||
        targetLower.startsWith('5.240.') ||
        targetLower.startsWith('10.240.') ||
        targetLower.startsWith('10.88.') ||
        targetLower.startsWith('127.') ||
        targetLower.startsWith('2620:9b:') ||
        targetLower === '::1' ||
        targetLower === 'localhost' ||
        targetLower.includes('lucy-01') ||
        targetLower.includes('orbital_station') ||
        targetLower.includes('orbital-station') ||
        targetLower.includes('shadow-core') ||
        targetLower.includes('sol-vanguard') ||
        targetLower.includes('helios') ||
        targetLower.includes('terra-shield') ||
        targetLower.includes('europa-relay') ||
        targetLower.includes('titan-aegis') ||
        targetLower.includes('kuiper-watch') ||
        targetLower.includes('mars-logistyk') ||
        targetLower.endsWith('.orbital') ||
        targetLower.endsWith('.mesh') ||
        targetLower.endsWith('.internal');

      const externalBlocked = Boolean(
        state.allDisconnected ||
          state.networkIsolation?.externalConnectionsCut ||
          state.networkIsolation?.fleetOnlyModeActive ||
          state.networkIsolation?.offlineModeActive
      );

      if (state.allDisconnected) {
        return {
          intent,
          report: {
            reportId,
            timestamp: now,
            cleanCommand,
            exitCode: 1,
            stdout:
              `PING ${target} (${target}): network is unreachable\n` +
              `• Status systemu: CAŁKOWITA IZOLACJA (wszystkie interfejsy wyłączone).\n` +
              `• Statystyki: 3 pakiety wysłane, 0 odebranych, 100% strat · ${reportId}`,
            verificationSummary: `PING ${target} nieosiągalny (pełna izolacja) · ${reportId}`,
            systemImpact: `Próba PING ${target} zablokowana — system rozłączony.`,
          },
        };
      }

      if (!isInternalTarget && externalBlocked) {
        const modeLabel = state.networkIsolation?.fleetOnlyModeActive
          ? 'Tryb Tylko Flota (odcięty WAN w całej infrastrukturze)'
          : 'Tryb Offline (odcięte połączenia zewnętrzne)';
        return {
          intent,
          report: {
            reportId,
            timestamp: now,
            cleanCommand,
            exitCode: 1,
            stdout:
              `PING ${target} (${target}) 56(84) bytes of data.\n` +
              `From 25.240.0.1 icmp_seq=1 Packet filtered (DROP — ${modeLabel})\n` +
              `From 25.240.0.1 icmp_seq=2 Packet filtered (DROP — ${modeLabel})\n` +
              `From 25.240.0.1 icmp_seq=3 Packet filtered (DROP — ${modeLabel})\n` +
              `--- ${target} ping statistics ---\n` +
              `3 packets transmitted, 0 received, +3 errors, 100% packet loss\n` +
              `• Polityka zapory: ${state.networkIsolation?.activeFirewallPolicy ?? 'DROP_EXTERNAL_WAN'} (ruch poza sieć 25.240.0.0/16 zablokowany) · ${reportId}`,
            verificationSummary: `PING ${target} zablokowany przez zaporę (${modeLabel}) · 100% strat · ${reportId}`,
            systemImpact: `Zapora ${modeLabel} poprawnie odrzuciła zewnętrzny ruch ICMP do ${target}.`,
          },
        };
      }

      const routeDesc = isInternalTarget
        ? 'wewnętrzna sieć floty / ShadowMesh SSH+MCP'
        : 'brama zewnętrzna Double-VPN Hop 1 (10.88.0.1 NAT)';
      const rtt1 = isInternalTarget ? '0.11' : '14.2';
      const rtt2 = isInternalTarget ? '0.12' : '14.5';
      return {
        intent,
        report: {
          reportId,
          timestamp: now,
          cleanCommand,
          exitCode: 0,
          stdout:
            `PING ${target} (${target}) 56(84) bytes of data [${routeDesc}].\n` +
            `64 bytes from ${target}: icmp_seq=1 ttl=64 time=${rtt1} ms\n` +
            `64 bytes from ${target}: icmp_seq=2 ttl=64 time=${rtt2} ms\n` +
            `64 bytes from ${target}: icmp_seq=3 ttl=64 time=${rtt2} ms\n` +
            `--- ${target} ping statistics ---\n` +
            `3 packets transmitted, 3 received, 0% packet loss, rtt min/avg/max = ${rtt1}/${rtt2}/${rtt2} ms · ${reportId}`,
          verificationSummary: `PING ${target} zakończony (0% strat, trasa: ${routeDesc}) · ${reportId}`,
          systemImpact: `Zweryfikowano łączność ICMP z ${target} (${routeDesc}).`,
        },
      };
    }

    if (isSockets) {
      return {
        intent,
        report: {
          reportId,
          timestamp: now,
          cleanCommand,
          exitCode: 0,
          stdout:
            `[Otwarte gniazda nasłuchu wewnątrz perymetru (${state.networkIsolation?.mode ?? 'STANDARD'}) · ${reportId}]\n` +
            `  LISTEN  0  4096  127.0.0.1:3000           Panel HTTP & API Linux Shadow SI\n` +
            `  LISTEN  0  4096  25.240.0.1:8000          Jedyny Silnik API vLLM (Lucy_01)\n` +
            `  LISTEN  0  4096  25.240.0.1:9443          Most MCP/2.0 TLS 1.3 (Sensory + Flota)\n` +
            `  LISTEN  0  128   10.88.0.1:22             OpenSSH 9.8 Ed25519 (Tunel Floty)\n` +
            `  LISTEN  0  128   25.240.0.1:2222          Kanał Ratunkowy Break-Glass (Ed25519 + mTLS)\n` +
            `  LISTEN  0  256   127.0.0.1:5432           PostgreSQL 17 Shadow SI\n` +
            `  LISTEN  0  256   127.0.0.1:6333           VectorDB HNSW 4096-D RAG\n` +
            `  LISTEN  0  128   0.0.0.0:12975 (LOCAL)    ShadowMesh · Hamachi Omni-Mesh Daemon\n` +
            `  PORTY WAN ZEWNĘTRZNE: ${state.networkIsolation?.externalConnectionsCut ? 'ZABLOKOWANE (DROP ALL)' : 'OGRANICZONE DOUBLE-VPN'}`,
          verificationSummary: `Lista aktywnych gniazd sieciowych i portów (${state.networkIsolation?.mode ?? 'STANDARD'}) · ${reportId}`,
          systemImpact: 'Odczytano gniazda nasłuchu i stan portów zewnętrznych.',
        },
      };
    }

    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[RAPORT SIECI WEWNĘTRZNEJ DOUBLE-VPN, INTERFEJSÓW I MESH · ${reportId}]\n` +
          `• Status tunelu: ${state.doubleVpn.status} | Podsieć: ${state.doubleVpn.internalSubnet}\n` +
          `• Hop 1: ${state.doubleVpn.hop1EntryNode} (${state.doubleVpn.hop1Cipher})\n` +
          `• Hop 2: ${state.doubleVpn.hop2InternalNode} (${state.doubleVpn.hop2Cipher})\n` +
          `• Latencja: ${state.doubleVpn.activeTunnelLatencyMs} ms | Przepustowość: ${state.doubleVpn.throughputGbps} Gbps | Zaszyfrowane pakiety: ${state.doubleVpn.packetsEncrypted}\n` +
          `• Tryb izolacji WAN: ${state.networkIsolation?.mode ?? 'STANDARD'} (${state.networkIsolation?.activeFirewallPolicy ?? 'STANDARD'})\n` +
          `• Interfejsy wirtualne:\n` +
          `  • tun0-wg   : 10.88.0.1/24      (WireGuard Hop 1 — ${state.allDisconnected ? 'DOWN' : 'UP'})\n` +
          `  • ham0      : 5.240.0.1/16      (Hamachi 1.x Legacy UDP — ${state.allDisconnected ? 'DOWN' : 'UP'})\n` +
          `  • ham1      : 25.240.0.1/16     (Hamachi 2.x Brama Floty — ${state.allDisconnected ? 'DOWN' : 'UP'})\n` +
          `  • ham3      : 2620:9b::240/64   (Hamachi 3.x IPv6 — ${state.allDisconnected ? 'DOWN' : 'UP'})\n` +
          `  • smesh0    : 10.240.0.1/16     (ShadowMesh v6 P2P · ${mesh?.onlinePeers ?? 12}/${mesh?.totalPeers ?? 12} węzłów · ${mesh?.activeMeshLinks ?? 66} łączy)\n` +
          `• Klaster baz danych: ${state.doubleVpn.databaseClusterStatus}`,
        verificationSummary: `Diagnostyka tunelu Double-VPN, interfejsów i sieci zakończona · ${reportId}`,
        systemImpact: 'Zweryfikowano interfejsy sieciowe oraz łączność w sieci wewnętrznej 25.240.0.1.',
      },
    };
  }

  if (intent === 'RAM_VLLM') {
    const reportId = makeReportId('VLLM');
    const lower = cleanCommand.toLowerCase();
    const norm = normalizeTermText(cleanCommand);
    const si = state.shadowSi;

    if (norm.includes('bazy') || norm.includes('database') || norm.includes('psql') || norm.includes('vectordb') || norm.includes('sensordb')) {
      return {
        intent,
        report: {
          reportId,
          timestamp: now,
          cleanCommand,
          exitCode: 0,
          stdout:
            `[RAPORT BAZ DANYCH I PAMIĘCI WIEDZY SHADOW SI v3.0.0 · ${reportId}]\n` +
            `• Edycja: ${si?.edition ?? state.osName} (${si?.codename ?? 'APEX_DATABASE_OMNI_SI'}) | Status: ${si?.migrationStatus ?? 'DEPLOYED_APEX_SI'}\n` +
            `• Architektura modelu: ${si?.modelArchitecture ?? 'MoE 405B'} | Indeks rozumowania: ${si?.reasoningIndexPct ?? 99.9}% | Kontekst RAG: ${(si?.ragContextTokens ?? 2097152).toLocaleString()} tok.\n` +
            `• Graf wiedzy: ${((si?.knowledgeGraphNodes ?? 8800000) / 1000000).toFixed(1)}M węzłów | Cykle migracji: #${si?.cyclesCompleted ?? 1}\n` +
            `• Zarejestrowane bazy danych (${si?.databases?.length ?? 4}/4):\n${formatDatabaseLines(state)}`,
          verificationSummary: `Raport baz danych Shadow SI v3.0.0 · ${reportId}`,
          systemImpact: 'Odczytano szczegółowy stan 4 zmigrowanych baz danych Shadow SI na okręcie Lucy_01.',
        },
      };
    }

    if (lower === 'nvidia-smi') {
      return {
        intent,
        report: {
          reportId,
          timestamp: now,
          cleanCommand,
          exitCode: 0,
          stdout:
            `[TELEMETRIA GPU HBM3e NVLINK NA LUCY_01 · ${reportId}]\n` +
            `+-----------------------------------------------------------------------------+\n` +
            `| GPU 0-3: 4x HBM3e Tensor Supercluster (Lucy_01) | Driver: Shadow-RT 9.0     |\n` +
            `| Temp: 41C | Power: 1.42 kW / 2.40 kW | VRAM: ${state.vllmEngine.vramPinnedGb.toFixed(1)} GB / 128.0 GB | Util: ${state.allDisconnected ? '0%' : '78%'} |\n` +
            `+-----------------------------------------------------------------------------+\n` +
            `• Procesy GPU:\n` +
            `  [PID 1001] vllm-lucy01 (:8000)      Model=${state.vllmEngine.modelId}   VRAM=${state.vllmEngine.vramPinnedGb.toFixed(1)} GB  (${state.vllmEngine.throughputTokensPerSec} tok/s)\n` +
            `  [PID 1044] ue55-lumen-nanite (:8090) ${state.unrealEngine.renderResolution}  FPS=${state.unrealEngine.fps}`,
          verificationSummary: `Telemetria klastra GPU HBM3e na Lucy_01 · ${reportId}`,
          systemImpact: 'Odczytano stan pamięci VRAM i procesów klastra GPU na statku Lucy_01.',
        },
      };
    }

    if (lower === 'ps' || lower.startsWith('ps ') || lower === 'top' || lower === 'htop') {
      return {
        intent,
        report: {
          reportId,
          timestamp: now,
          cleanCommand,
          exitCode: 0,
          stdout:
            `[LISTA AKTYWNYCH PROCESÓW JĄDRA ${state.osName.toUpperCase()} · ${reportId}]\n` +
            `  PID   USER   CPU%   MEM      STATUS      USŁUGA / POLECENIE\n` +
            `    1   root   0.1%   18 MB    RUNNING     systemd-shadow-si (PID 1 · ${state.kernelVersion})\n` +
            ` 1001   root  42.4%   ${state.vllmEngine.ramPinnedGb.toFixed(0)} GB    ${state.allDisconnected ? 'PAUSED ' : 'PINNED '}     vllm-serve --host lucy-01 --port 8000 --model ${state.vllmEngine.modelId}\n` +
            ` 1044   root  18.2%   12 GB    ${state.allDisconnected ? 'PAUSED ' : 'ACTIVE '}     ue55-spacetime-renderer --lumen --nanite --fps ${state.unrealEngine.fps}\n` +
            ` 1102   root   4.8%   6.4 GB   ${state.allDisconnected ? 'OFFLINE' : 'INDEXED'}     postgresql-17 --cluster shadow-si-main\n` +
            ` 1128   root   6.1%   18.2 GB  ${state.allDisconnected ? 'OFFLINE' : 'HNSW-4K'}     vectordb-hnsw --dims 4096 --rag-ctx 2097152\n` +
            ` 1180   root   2.3%   1.8 GB   ${state.allDisconnected ? 'OFFLINE' : 'ACTIVE '}     ssh-mcp-hybrid-bridge --tunnel Lucy_01 --ships ${state.fleet.vessels.length}\n` +
            ` 1205   root   1.9%   940 MB   ${state.allDisconnected ? 'OFFLINE' : 'MESH-OK'}     shadowmesh-hamachi --topology ${state.meshHamachi?.topology ?? 'FULL_MESH'} --peers ${state.meshHamachi?.onlinePeers ?? 12}\n` +
            ` 1240   root   1.4%   520 MB   ${state.autonomousBackground.enabled ? 'DAEMON ' : 'PAUSED '}     autonomous-fleet-loop --interval ${state.autonomousBackground.intervalSeconds}s --cycle ${state.autonomousBackground.cyclesCompleted}\n` +
            ` 1299   root   0.4%   128 MB   ENFORCED    isolation-firewall --mode ${state.networkIsolation?.mode ?? 'STANDARD'}`,
          verificationSummary: `Lista procesów systemowych ${state.osName} · ${reportId}`,
          systemImpact: 'Wyświetlono listę kluczowych demonów jądra, vLLM, baz danych, Mesh i floty.',
        },
      };
    }

    if (lower === 'df' || lower.startsWith('df ')) {
      return {
        intent,
        report: {
          reportId,
          timestamp: now,
          cleanCommand,
          exitCode: 0,
          stdout:
            `[SYSTEMY PLIKÓW I WOLUMENY SHADOW SI · ${reportId}]\n` +
            `  System plików       Rozmiar  Użyte   Dostępne Użycie% Zamontowano na\n` +
            `  /dev/nvme0n1p1        2.0T    340G      1.6T    17%   /\n` +
            `  /dev/nvme1n1          8.0T    2.1T      5.9T    26%   /var/lib/postgresql (PostgreSQL 17)\n` +
            `  /dev/nvme2n1         16.0T    4.8T     11.2T    30%   /mnt/vectordb-hnsw (4096-D RAG)\n` +
            `  /dev/nvme3n1         12.0T    3.2T      8.8T    27%   /mnt/lucy01-sensors (SensorDB)\n` +
            `  tmpfs-mlockall        384G    ${state.vllmEngine.ramPinnedGb.toFixed(0)}G      ${Math.max(0, 384 - state.vllmEngine.ramPinnedGb).toFixed(0)}G    ${Math.round((state.vllmEngine.ramPinnedGb / 384) * 100)}%   /dev/shm/vllm-weights`,
          verificationSummary: `Wykorzystanie przestrzeni dyskowej i mlockall · ${reportId}`,
          systemImpact: 'Odczytano podsumowanie zamontowanych wolumenów NVMe i pamięci współdzielonej vLLM.',
        },
      };
    }

    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[RAPORT PAMIĘCI RAM, GPU I KLASTRA vLLM (:8000) · ${reportId}]\n` +
          `• Model aktywny: ${state.vllmEngine.modelId} (Host: ${state.vllmEngine.hostShip})\n` +
          `• Alokacja mlockall: ${state.vllmEngine.ramPinnedGb.toFixed(1)} GB RAM + ${state.vllmEngine.vramPinnedGb.toFixed(1)} GB VRAM (Swap: ${state.vllmEngine.swapUsageBytes} B)\n` +
          `• Przepustowość inferencji: ${state.vllmEngine.throughputTokensPerSec.toFixed(1)} tok/s | Okno RAG: ${(si?.ragContextTokens ?? 2097152).toLocaleString()} tok.\n` +
          `• Bazy wspierające pamięć SI:\n${formatDatabaseLines(state)}\n` +
          `• Reaktor Tachyon-Core: ${state.ship.reactorOutputGw.toFixed(1)} GW | Przetworzone komendy: ${state.vllmEngine.totalCommandsProcessed + 1}`,
        verificationSummary: `Raport RAM (${state.vllmEngine.ramPinnedGb.toFixed(0)} GB mlockall), baz SI i klastra vLLM · ${reportId}`,
        systemImpact: 'Bufory pamięci RAM modelu vLLM oraz zasilanie reaktora zostały zoptymalizowane i zweryfikowane.',
      },
    };
  }

  if (intent === 'LINUX_BASIC') {
    const reportId = makeReportId('SHELL');
    const lower = cleanCommand.toLowerCase();
    let stdout = '';
    if (lower === 'pwd') {
      stdout = state.linux.workingDirectory;
    } else if (lower === 'whoami') {
      stdout = state.linux.currentUser;
    } else if (lower === 'hostname') {
      stdout = state.linux.hostname;
    } else if (lower === 'id') {
      stdout = `uid=0(${state.linux.currentUser}) gid=0(root) groups=0(root),1001(lucy-fleet),1002(shadow-si)`;
    } else if (lower === 'date') {
      stdout = `${new Date(now).toUTCString()} (UTC) · Czas lokalny: ${new Date(now).toLocaleString('pl-PL')} · Sektor Sol-Terra`;
    } else if (lower === 'env') {
      stdout =
        `OS_NAME=${state.osName}\n` +
        `KERNEL=${state.kernelVersion}\n` +
        `HOSTNAME=${state.linux.hostname}\n` +
        `OPERATOR=${state.vllmEngine.authorizedOperator}\n` +
        `VLLM_MODEL=${state.vllmEngine.modelId}\n` +
        `VLLM_HOST=${state.vllmEngine.hostShip}\n` +
        `ISOLATION_MODE=${state.networkIsolation?.mode ?? 'STANDARD_DOUBLE_VPN'}\n` +
        `MESH_TOPOLOGY=${state.meshHamachi?.topology ?? 'FULL_MESH'}\n` +
        `FLEET_VESSELS=${state.fleet.totalVessels}\n` +
        `ALLOWED_LANGUAGES=PL,EN`;
    } else if (lower === 'history') {
      const hist = state.linux.terminalHistory.slice(-15);
      stdout = hist.length
        ? hist.map((h, i) => `  ${String(i + 1).padStart(3, ' ')}  ${h.command}`).join('\n')
        : '  (historia poleceń pusta)';
    } else if (lower === 'echo' || lower.startsWith('echo ')) {
      const rawArg = cleanCommand.slice(4).trim();
      const unquoted =
        (rawArg.startsWith('"') && rawArg.endsWith('"')) ||
        (rawArg.startsWith("'") && rawArg.endsWith("'"))
          ? rawArg.slice(1, -1)
          : rawArg;
      stdout = unquoted
        .replace(/\$HOSTNAME\b/g, state.linux.hostname)
        .replace(/\$USER\b/g, state.linux.currentUser)
        .replace(/\$PWD\b/g, state.linux.workingDirectory)
        .replace(/\$OS_NAME\b/g, state.osName);
    } else if (
      lower.startsWith('calc ') ||
      lower.startsWith('expr ') ||
      (/^[0-9+\-*/%^().\s]+$/.test(cleanCommand) && /[+\-*/%^]/.test(cleanCommand))
    ) {
      const exprText =
        lower.startsWith('calc ') || lower.startsWith('expr ')
          ? cleanCommand.slice(5).trim()
          : cleanCommand.trim();
      const evaluated = evaluateSafeArithmeticExpression(exprText);
      stdout =
        evaluated !== null
          ? `${exprText} = ${evaluated}`
          : `Błąd składni wyrażenia matematycznego: "${exprText}". Obsługiwane operatory: + - * / % ^ ( )`;
    } else if (lower.startsWith('sha256 ')) {
      const payload = cleanCommand.slice(7).trim();
      const digest = crypto.createHash('sha256').update(payload).digest('hex');
      stdout = `sha256("${payload}") = ${digest}`;
    } else if (lower === 'dmesg' || lower.startsWith('journalctl') || lower === 'logs' || lower === 'logi') {
      stdout = `[DZIENNIK ZDARZEŃ JĄDRA I SYSTEMU (${state.osName})]\n${formatRecentLogs(state, 12)}`;
    } else if (lower.startsWith('cat ') || lower.startsWith('head ') || lower.startsWith('tail ')) {
      const fileTarget = cleanCommand.split(/\s+/).slice(1).join(' ').toLowerCase();
      if (fileTarget.includes('shadow') && fileTarget.includes('.conf')) {
        stdout =
          `# /etc/shadow-si.conf — Konfiguracja ${state.osName}\n` +
          `[kernel]\n` +
          `version = "${state.kernelVersion}"\n` +
          `hostname = "${state.linux.hostname}"\n` +
          `echo_2809_detached = true\n\n` +
          `[vllm]\n` +
          `sole_api_engine = true\n` +
          `host_ship = "${state.vllmEngine.hostShip}"\n` +
          `endpoint = "${state.vllmEngine.apiEndpoint}"\n` +
          `model = "${state.vllmEngine.modelId}"\n` +
          `fallback_host = "${state.vllmEngine.fallbackHost ?? 'Lucy_01'}"\n` +
          `          fallback_model = "${state.vllmEngine.fallbackModelId ?? 'Lucy01-Shadow-SI-v3.0.0-Omnipoint-405B-PL-EN'}"\n` +
          `fallback_endpoint = "${state.vllmEngine.fallbackEndpoint ?? 'http://lucy-01.leo.orbital:8000/v1/chat/completions'}"\n` +
          `failover_policy = "${state.vllmEngine.failoverPolicy ?? 'PRIMARY_WITH_FAILOVER'}"\n` +
          `operator = "${state.vllmEngine.authorizedOperator}"\n` +
          `languages = ["pl", "en"]\n` +
          `ram_pinned_gb = ${state.vllmEngine.ramPinnedGb}\n` +
          `vram_pinned_gb = ${state.vllmEngine.vramPinnedGb}\n\n` +
          `[network]\n` +
          `isolation_mode = "${state.networkIsolation?.mode ?? 'STANDARD_DOUBLE_VPN'}"\n` +
          `firewall_policy = "${state.networkIsolation?.activeFirewallPolicy ?? 'STANDARD'}"\n` +
          `mesh_topology = "${state.meshHamachi?.topology ?? 'FULL_MESH'}"\n` +
          `mesh_peers = ${state.meshHamachi?.onlinePeers ?? 12}/${state.meshHamachi?.totalPeers ?? 12}\n` +
          `double_vpn_subnet = "${state.doubleVpn.internalSubnet}"`;
      } else if (fileTarget.includes('audit') || fileTarget.includes('.log')) {
        stdout = `[ZAWARTOŚĆ ${fileTarget}]\n${formatRecentLogs(state, 15)}`;
      } else if (fileTarget.includes('fleet') || fileTarget.includes('statk')) {
        stdout = `[REJESTR FLOTY LUCY_01]\n${formatVesselLines(state)}`;
      } else if (fileTarget.includes('sensor') || fileTarget.includes('obiekt')) {
        stdout = `[DANE SENSORÓW SSH+MCP]\n${formatSensorObjectLines(state)}`;
      } else {
        stdout =
          `Brak pliku "${fileTarget}" w ${state.linux.workingDirectory}.\n` +
          `Dostępne pliki konfiguracyjne i logi do odczytu:\n` +
          `  • cat shadow-si.conf\n` +
          `  • cat security-audit.log\n` +
          `  • cat fleet-roster.json\n` +
          `  • cat sensors.log`;
      }
    } else {
      stdout =
        `drwxr-xr-x  root  lucy-fleet  kernel-si-v1/         (${state.kernelVersion})\n` +
        `drwxr-xr-x  root  lucy-fleet  shadowmesh-hamachi/   (${state.meshHamachi?.onlinePeers ?? 12}/${state.meshHamachi?.totalPeers ?? 12} węzłów · 1.x/2.x/3.x/v6)\n` +
        `drwxr-xr-x  root  lucy-fleet  vllm-lucy01-405b/     (${state.vllmEngine.ramPinnedGb} GB RAM · ${state.vllmEngine.throughputTokensPerSec} tok/s)\n` +
        `drwxr-xr-x  root  lucy-fleet  databases-si/         (PostgreSQL 17, VectorDB 4096-D, SensorDB, ShadowMesh DB)\n` +
        `drwxr-xr-x  root  lucy-fleet  ssh-mcp-sensors/      (${state.fleet.vessels.length} statków · ${state.fleet.sensorGrid?.totalDetectedObjects ?? 10} obiektów)\n` +
        `drwxr-xr-x  root  lucy-fleet  failsafe-breakglass/  (${state.emergencyRecovery?.scripts?.length ?? 4} skrypty Ed25519+mTLS)\n` +
        `-rw-r--r--  root  lucy-fleet  shadow-si.conf        (użyj: cat shadow-si.conf)\n` +
        `-rw-r--r--  root  lucy-fleet  security-audit.log    (użyj: cat security-audit.log)\n` +
        `-rw-r--r--  root  lucy-fleet  fleet-roster.json     (użyj: cat fleet-roster.json)\n` +
        `-rw-r--r--  root  lucy-fleet  sensors.log           (użyj: cat sensors.log)`;
    }
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout: `${stdout}\n[RAPORT POWŁOKI ${reportId} · EXIT_CODE=0]`,
        verificationSummary: `Wykonano komendę powłoki "${cleanCommand}" · ${reportId}`,
        systemImpact: `Zwrócono wynik komendy powłoki "${cleanCommand}".`,
      },
    };
  }

  if (intent === 'AI_QUESTION') {
    const reportId = makeReportId('ODP');
    const normQ = normalizeQaText(cleanCommand);
    const isEn =
      /\b(the|why|which|what|how|compare|explain|difference|show|fleet|ships)\b/i.test(cleanCommand) &&
      !/[ąćęłńóśźż]/i.test(cleanCommand) &&
      !/\b(dlaczego|czemu|ktory|ktora|ktore|jak|czym|czy|pokaz|napisz)\b/i.test(normQ);
    const lang = isEn ? 'en' : 'pl';

    const asksChatIdentity =
      /(kim jestes|kto to jest lucy|kim jest lucy|kto jest nikola|who are you|who is lucy|who is nikola)/.test(
        normQ
      );
    if (!asksChatIdentity) {
      const chatHist = (state.chat?.messages || []).slice(-10).map((m) => ({
        role: (m.role === 'operator' ? 'user' : 'assistant') as 'user' | 'assistant',
        content: m.text,
      }));
      const qaAnswer = answerLucyQuestion({
        prompt: cleanCommand,
        state,
        lang,
        targetChannel: 'HYBRID_BOTH',
        history: chatHist,
      });
      if (qaAnswer) {
        return {
          intent,
          report: {
            reportId,
            timestamp: now,
            cleanCommand,
            exitCode: 0,
            stdout: `[SYSTEM TERMINAL · ${state.osName}]\n${markdownToTerminalText(qaAnswer)}\n\n• Źródło danych: jądro systemowe i stan lokalny · ${reportId}`,
            verificationSummary: `Raport systemowy na zapytanie "${cleanCommand.slice(0, 48)}" · ${reportId}`,
            systemImpact: `Zwrócono dane systemowe terminala dla: "${cleanCommand.slice(0, 60)}".`,
          },
        };
      }
    }

    if (/(co (?:dokladnie )?(?:sie dzieje|dzieje sie)|calym systemie|stan systemu|wszystko o systemie|system overview)/.test(normQ)) {
      return {
        intent,
        report: {
          reportId,
          timestamp: now,
          cleanCommand,
          exitCode: 0,
          stdout:
            `[BIEŻĄCY STAN SYSTEMU ${state.osName.toUpperCase()} · ${reportId}]\n` +
            `• Jądro: ${state.kernelVersion} | Izolacja: ${state.networkIsolation?.mode ?? state.securityMode}\n` +
            `• Silnik SI vLLM (Lucy_01): ${state.vllmEngine.modelId} (${state.vllmEngine.ramPinnedGb} GB RAM · ${state.vllmEngine.throughputTokensPerSec} tok/s)\n` +
            `• ShadowMesh · Hamachi: ${state.meshHamachi?.onlinePeers ?? 12}/${state.meshHamachi?.totalPeers ?? 12} węzłów (${state.meshHamachi?.activeMeshLinks ?? 66} łączy)\n` +
            `• Flota Lucy_01: ${state.fleet.totalVessels} jedn. (${state.fleet.combinedReactorGw.toFixed(1)} GW) | Obiekty sensorowe: ${state.fleet.sensorGrid?.totalDetectedObjects ?? 10}\n` +
            `• Bazy Shadow SI (${state.shadowSi?.databases?.length ?? 4}/4):\n${formatDatabaseLines(state)}`,
          verificationSummary: `Przegląd skonfigurowanego stanu aplikacji · ${reportId}`,
          systemImpact: 'Zwrócono stan aplikacji; dane nie pochodzą z pomiarów zewnętrznego hosta.',
        },
      };
    }

    if (/(jakie obiekty|lista obiekt|obiekty na sensor|co widza sensory)/.test(normQ)) {
      return {
        intent,
        report: {
          reportId,
          timestamp: now,
          cleanCommand,
          exitCode: 0,
          stdout: `[WYKRYTE OBIEKTY SENSORÓW SSH+MCP (${state.fleet.sensorGrid?.objects?.length ?? 0}) · ${reportId}]\n${formatSensorObjectLines(state)}`,
          verificationSummary: `Lista obiektów sensorowych · ${reportId}`,
          systemImpact: 'Zwrócono listę obiektów wykrytych przez sensory.',
        },
      };
    }

    if (/(jakie bazy|bazy danych|wyjasnij bazy|shadow si.*baz)/.test(normQ)) {
      return {
        intent,
        report: {
          reportId,
          timestamp: now,
          cleanCommand,
          exitCode: 0,
          stdout: `[BAZY DANYCH SHADOW SI (${state.shadowSi?.databases?.length ?? 4}/4) · ${reportId}]\n${formatDatabaseLines(state)}`,
          verificationSummary: `Raport baz danych Shadow SI · ${reportId}`,
          systemImpact: 'Zwrócono szczegółowy opis baz Shadow SI.',
        },
      };
    }

    if (/(jakie statki|lista statk|co robi flota|jakie misj|stan floty)/.test(normQ)) {
      return {
        intent,
        report: {
          reportId,
          timestamp: now,
          cleanCommand,
          exitCode: 0,
          stdout:
            `[FLOTA LUCY_01 (${state.fleet.vessels.length}/${state.fleet.totalVessels} · ${state.fleet.combinedReactorGw.toFixed(1)} GW) · ${reportId}]\n` +
            `${formatVesselLines(state)}\n\n[AKTYWNE MISJE (${state.fleet.lucyMissions?.length ?? 0})]\n${formatMissionLines(state)}`,
          verificationSummary: `Stan floty i misji Lucy_01 · ${reportId}`,
          systemImpact: 'Zwrócono szczegółowy stan floty i misji.',
        },
      };
    }

    if (/(jakie wezly|lista wezl|jak dziala (?:hamachi|mesh|shadowmesh)|stan (?:hamachi|mesh))/.test(normQ)) {
      return {
        intent,
        report: {
          reportId,
          timestamp: now,
          cleanCommand,
          exitCode: 0,
          stdout:
            `[SHADOWMESH · HAMACHI (${state.meshHamachi?.onlinePeers ?? 12}/${state.meshHamachi?.totalPeers ?? 12} węzłów · ${state.meshHamachi?.topology ?? 'FULL_MESH'}) · ${reportId}]\n` +
            `${formatMeshPeerLines(state)}`,
          verificationSummary: `Stan sieci ShadowMesh · Hamachi · ${reportId}`,
          systemImpact: 'Zwrócono listę węzłów i adresów Mesh/Hamachi.',
        },
      };
    }

    if (/(ostatnie logi|co sie zmienilo|ostatnie zdarzenia|historia zmian)/.test(normQ)) {
      return {
        intent,
        report: {
          reportId,
          timestamp: now,
          cleanCommand,
          exitCode: 0,
          stdout: `[OSTATNIE ZDARZENIA SYSTEMOWE · ${reportId}]\n${formatRecentLogs(state, 10)}`,
          verificationSummary: `Ostatnie zdarzenia z dziennika · ${reportId}`,
          systemImpact: 'Wyświetlono ostatnie zdarzenia systemowe.',
        },
      };
    }

    const fallbackText = buildHonestGeneralFallback({ prompt: cleanCommand, state, lang });
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout: `${markdownToTerminalText(fallbackText)}\n\n• ${reportId} · EXIT_CODE=0`,
        verificationSummary: `Odpowiedź terminala na zapytanie "${cleanCommand.slice(0, 48)}" · ${reportId}`,
        systemImpact: `Obsłużono pytanie w trybie offline bez losowych zrzutów telemetrii (${reportId}).`,
      },
    };
  }

  if (intent === 'SHADOW_SI_V4') {
    const reportId = makeReportId('V4');
    const vaultItems = state.operatorVault?.items || [];
    const counts = getVaultCategoryCounts(state.operatorVault);
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[LINUX SHADOW SI v4.0.0 · QUANTUM OMNIPOINT CORE + OPERATOR VAULT v4 · ${reportId}]\n` +
          `• System: ${state.osName} (${state.version}) · Kernel: ${state.kernelVersion}\n` +
          `• Architecture: Quantum Spacetime 0D (dt = 0.00 ms) + 5/5 SI Databases (including OperatorVault DB v4)\n` +
          `• RAG Context: ${(state.shadowSi?.ragContextTokens ?? 16777216).toLocaleString('pl-PL')} tokens · Knowledge Graph: 24.8M nodes\n` +
          `• vLLM Primary → Fallback: ${state.vllmEngine.primaryHost || 'Orbital_station'} → ${state.vllmEngine.fallbackHost || 'Lucy_01'} (${state.vllmEngine.throughputTokensPerSec} tok/s)\n` +
          `• Operator Vault (${vaultItems.length} entries): Projects=${counts.PROJECT}, Ideas=${counts.IDEA}, OS Systems=${counts.OS_SYSTEM}, Notes=${counts.NOTE}, Photos=${counts.PHOTO}\n` +
          `• Google Drive/Docs Cloud: DISABLED (100% private local offline storage + Takeout / disk import)\n` +
          `• Integrity Checksum: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Synchronized and upgraded Linux Shadow SI v4.0.0 Quantum Core · Report ${reportId}`,
        systemImpact: 'Active Linux Shadow SI v4.0.0 (Quantum Omnipoint Core) with Operator Vault v4.',
      },
    };
  }

  if (intent === 'SHADOW_SI_V3') {
    const reportId = makeReportId('V3');
    const vaultItems = state.operatorVault?.items || [];
    const counts = getVaultCategoryCounts(state.operatorVault);
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[LINUX SHADOW SI v3.0.0 · OMNIPOINT NEXUS + SKARBIEC OPERATORA · ${reportId}]\n` +
          `• System: ${state.osName} (${state.version}) · Jądro: ${state.kernelVersion}\n` +
          `• Architektura: Punkt 0D (dt = 0.00 ms) + 5/5 baz SI (w tym OperatorVault DB v3.0.0)\n` +
          `• Kontekst RAG: ${(state.shadowSi?.ragContextTokens ?? 8388608).toLocaleString('pl-PL')} tokenów · Graf wiedzy: 18.4M węzłów\n` +
          `• vLLM Primary → Fallback: ${state.vllmEngine.primaryHost || 'Orbital_station'} → ${state.vllmEngine.fallbackHost || 'Lucy_01'} (${state.vllmEngine.throughputTokensPerSec} tok/s)\n` +
          `• Skarbiec Operatora (${vaultItems.length} wpisów): Projekty=${counts.PROJECT}, Pomysły=${counts.IDEA}, Systemy OS=${counts.OS_SYSTEM}, Notatki=${counts.NOTE}, Zdjęcia=${counts.PHOTO}\n` +
          `• Tryb chmurowy Google Drive/Docs: WYŁĄCZONY (100% prywatny tryb lokalny + import Google Takeout / plików z dysku)\n` +
          `• Suma kontrolna: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Ulepszono i zsynchronizowano Linux Shadow SI v3.0.0 · Raport ${reportId}`,
        systemImpact: 'Aktywna wersja Linux Shadow SI v3.0.0 (Omnipoint Nexus) ze Skarbcem Operatora.',
      },
    };
  }

  if (intent === 'OPERATOR_VAULT') {
    const reportId = makeReportId('VAULT');
    const vault = state.operatorVault;
    const items = vault?.items || [];
    const counts = getVaultCategoryCounts(vault);
    const listText =
      items.length === 0
        ? '  (Brak wpisów w lokalnym Skarbcu v3.0.0 — przejdź do zakładki „Skarbiec v4”, aby dodać projekty, pomysły, własne systemy OS, notatki lub zdjęcia z dysku / Google Takeout.)'
        : items
            .slice(0, 20)
            .map(
              (item, idx) =>
                `  ${idx + 1}. [${VAULT_CATEGORY_LABELS[item.category]}] ${item.title}${item.osMeta?.baseDistro ? ` (${item.osMeta.baseDistro})` : ''}${item.tags.length > 0 ? ` #${item.tags.join(' #')}` : ''}\n     ${item.content.replace(/\s+/g, ' ').slice(0, 140)}`
            )
            .join('\n');
    return {
      intent,
      report: {
        reportId,
        timestamp: now,
        cleanCommand,
        exitCode: 0,
        stdout:
          `[SKARBIEC OPERATORA · LINUX SHADOW SI v3.0.0 · ${reportId}]\n` +
          `• Właściciel: ${vault?.ownerLabel || 'Mateusz Mitek'} · Ref konta Google: ${vault?.googleAccountReference || 'u6930438163@gmail.com'}\n` +
          `• Połączenie chmurowe Google: WYŁĄCZONE (lokalny magazyn offline + import plików/zdjęć/Takeout)\n` +
          `• Statystyki (${items.length}): Projekty=${counts.PROJECT} | Pomysły=${counts.IDEA} | Systemy OS=${counts.OS_SYSTEM} | Notatki=${counts.NOTE} | Zdjęcia=${counts.PHOTO}\n\n` +
          `${listText}\n\n` +
          `• Podpis integralności: sha256:${checksum} · EXIT_CODE=0`,
        verificationSummary: `Skarbiec Operatora v3.0.0 (${items.length} wpisów) · ${reportId}`,
        systemImpact: 'Odczytano lokalny Skarbiec Operatora v3.0.0 zintegrowany z Nikolą.',
      },
    };
  }

  // CUSTOM: Strict matching without loose sector-word hijacking
  const reportId = makeReportId('CMD');
  const norm = normalizeQaText(cleanCommand);
  const { isRootPrefixed } = classifyTerminalCommand(rawCommand);

  const matchingVessels = state.fleet.vessels.filter(
    (v) =>
      norm.includes(v.callsign.toLowerCase()) ||
      norm.includes(v.vesselName.toLowerCase())
  );
  const matchingObjects = (state.fleet.sensorGrid?.objects || []).filter(
    (o) =>
      norm.includes(o.callsign.toLowerCase()) ||
      norm.includes(o.name.toLowerCase())
  );

  const sections: string[] = [];

  if (matchingVessels.length > 0) {
    sections.push(
      `[Dopasowane jednostki floty (${matchingVessels.length})]\n` +
        matchingVessels
          .map(
            (v) =>
              `  • ${v.callsign} (${v.vesselName}) [${v.status}] — Sektor: ${v.sector} | Reaktor: ${v.reactorGw} GW | Tarcze: ${v.shieldPct}% | Zadanie: ${v.assignedTask} | SSH: ${v.sshMcpLink.sshEndpoint}`
          )
          .join('\n')
    );
  }

  if (matchingObjects.length > 0) {
    sections.push(
      `[Dopasowane obiekty sensorowe (${matchingObjects.length})]\n` +
        matchingObjects
          .map(
            (o) =>
              `  • ${o.callsign} — ${o.name} [${o.category}] | Sektor: ${o.sector} | ${o.distanceAu} AU | Sygnał: ${o.signalStrengthPct}% | ${o.telemetryNote}`
          )
          .join('\n')
    );
  }

  if (/(logi|dziennik|histori|zdarzenia)/.test(norm)) {
    sections.push(`[Ostatnie zdarzenia systemu]\n${formatRecentLogs(state, 8)}`);
  }

  const unrecognizedRootDirective = isRootPrefixed && sections.length === 0;

  if (sections.length === 0) {
    sections.push(
      isRootPrefixed
        ? `[Dyrektywa /root: "${cleanCommand}"]\n` +
            `  • Status natychmiastowy: PRZYJĘTA, ale nie przypisano bezpiecznej operacji systemowej do tej treści.\n` +
            `  • Wynik: żadna mutacja stanu nie została wykonana, aby uniknąć fałszywego „sukcesu” lub nieautoryzowanej operacji.\n` +
            `  • Następny krok: podaj konkretną operację z help (np. synchronizuj system, podłącz stację, tryb offline, pomoc) albo użyj /root + rozpoznane polecenie.\n` +
            `  • Środowisko: ${state.kernelVersion} (${state.osName}) · izolacja: ${state.networkIsolation?.mode ?? state.securityMode}.\n` +
            `  • Suma kontrolna dyrektywy: sha256:${checksum}`
        : `[Nieznane polecenie powłoki: "${cleanCommand}"]\n` +
            `  • Takie polecenie systemowe nie istnieje w powłoce ${state.linux.hostname}.\n` +
            `  • Dostępne komendy: "help", "sysinfo", "flota", "obiekty", "bazy", "mesh", "ss", "ps", "ping <host>", "cat shadow-si.conf", "logi" lub zadanie pytania opisowego.`
    );
  }

  return {
    intent: 'CUSTOM',
    report: {
      reportId,
      timestamp: now,
      cleanCommand,
      exitCode: unrecognizedRootDirective ? 2 : 0,
      stdout:
        `[RAPORT DIAGNOSTYCZNY DLA "${cleanCommand}" · ${reportId}]\n` +
        `• Środowisko: ${state.linux.currentUser}@${state.linux.hostname} (${state.osName})\n` +
        `${sections.join('\n\n')}\n` +
        `• Podpis integralności: sha256:${checksum} · EXIT_CODE=${unrecognizedRootDirective ? 2 : 0}`,
      verificationSummary: unrecognizedRootDirective
        ? `Dyrektywa /root została przyjęta, ale nie rozpoznano bezpiecznej operacji · Raport ${reportId}`
        : `Obsłużono zapytanie/dyrektywę "${cleanCommand.slice(0, 48)}" · Raport ${reportId}`,
      systemImpact: unrecognizedRootDirective
        ? `Nie wykonano niesprecyzowanej mutacji: "${cleanCommand.slice(0, 60)}".`
        : `Zdiagnozowano i zastosowano obsługę polecenia "${cleanCommand.slice(0, 60)}" (raport ${reportId}).`,
    },
  };
}
