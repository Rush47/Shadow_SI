export type KernelStatus = 'NOMINAL' | 'BOOSTED' | 'WARNING' | 'SECURE_ISOLATED' | 'DISCONNECTED';

export interface KernelSubsystem {
  id: string;
  name: string;
  status: KernelStatus;
  powerAllocationPct: number;
  temperatureK: number;
  telemetryNote: string;
}

export type TacticalSensorBand =
  | 'RADAR_LIDAR'
  | 'SPEKTROMETR_IR'
  | 'GRAWITOMETR_K'
  | 'NASŁUCH_RF_MCP';

export type TacticalObjectCategory =
  | 'STACJA_ORBITALNA'
  | 'BAZA_KSIĘŻYCOWA'
  | 'SONDA_SŁONECZNA'
  | 'BOJA_NAWIGACYJNA'
  | 'PRZEKAŹNIK_ORBITALNY'
  | 'ASTEROIDA_PAS'
  | 'ANOMALIA_KRIO'
  | 'SYGNAŁ_GŁĘBOKI'
  | 'OBIEKT_NEO';

export interface TacticalSensorObject {
  id: string;
  callsign: string;
  name: string;
  category: TacticalObjectCategory;
  planetId: string;
  sector: string;
  detectedByVesselId: string;
  detectedByCallsign: string;
  sensorBand: TacticalSensorBand;
  distanceAu: number;
  signalStrengthPct: number;
  classification: 'PRZYJAZNY' | 'NEUTRALNY' | 'MONITOROWANY';
  telemetryNote: string;
  angleOffsetRad: number;
  orbitOffsetPx: number;
  lastSweepAt: string;
}

export interface SensorGridState {
  bridgeStatus: 'CONNECTED_SSH_MCP' | 'DISCONNECTED';
  sshSensorChannel: string;
  mcpSensorStream: string;
  activeBands: TacticalSensorBand[];
  sweepCount: number;
  lastSweepAt: string;
  coverageRadiusAvgAu: number;
  totalDetectedObjects: number;
  objects: TacticalSensorObject[];
}

export interface VesselSshMcpLink {
  status: 'CONNECTED_SSH_MCP' | 'DISCONNECTED';
  sshEndpoint: string;
  mcpEndpoint: string;
  protocol: string;
  cipher: string;
  latencyMs: number;
  routedVia: string;
  lastHandshakeAt: string;
}

export interface VesselAutonomousAgent {
  deployed: boolean;
  status: 'AUTONOMOUS_ACTIVE' | 'PAUSED' | 'OFFLINE';
  agentVersion: string;
  bridgeProtocol: string;
  cycleCount: number;
  lastHeartbeatAt: string;
  autonomousTasks: string[];
}

export interface FleetVessel {
  id: string;
  callsign: string;
  vesselName: string;
  vesselClass: string;
  sector: string;
  planetId: string;
  sensorRangeAu: number;
  activeSensorBands: TacticalSensorBand[];
  sshMcpLink: VesselSshMcpLink;
  autonomousAgent?: VesselAutonomousAgent;
  status: 'AKTYWNY_W_MISJI' | 'PATROL_ORBITALNY' | 'GOTOWOŚĆ_BOJOWA' | 'DOKOWANIE' | 'ROZŁĄCZONY';
  reactorGw: number;
  shieldPct: number;
  hullPct: number;
  assignedTask: string;
  updatedAt: string;
}

export interface LucyMission {
  id: string;
  code: string;
  title: string;
  sector: string;
  planetId: string;
  status: 'AKTYWNA' | 'PRIORYTETOWA' | 'W_TOKU' | 'UKOŃCZONA';
  progressPct: number;
  objective: string;
  assignedUnits: string[];
}

export interface EarthFleetState {
  commandCenterName: string;
  alertLevel: 'PEŁNA_MOBILIZACJA' | 'DEFCON_1' | 'STAN_CZUWANIA' | 'ROZŁĄCZONY';
  activeFormation: string;
  aiStudioIntegrationStatus: string;
  totalVessels: number;
  combinedReactorGw: number;
  lastFleetOrder: string;
  updatedAt: string;
  vessels: FleetVessel[];
  lucyMissions: LucyMission[];
  sensorGrid: SensorGridState;
}

export interface SshMcpHybridState {
  tunnelMode: 'SINGLE_TUNNEL_LUCY_01';
  routingShip: string;
  sshEndpoint: string;
  mcpEndpoint: string;
  protocol: string;
  cipher: string;
  latencyMs: number;
  status: 'CONNECTED' | 'DISCONNECTED';
  activeTools: string[];
}

export interface DoubleVpnNetworkState {
  status: 'CONNECTED_DOUBLE_VPN' | 'SYNCING' | 'SECURE_MESH' | 'DISCONNECTED';
  hop1EntryNode: string;
  hop1Cipher: string;
  hop2InternalNode: string;
  hop2Cipher: string;
  internalSubnet: string;
  shipGatewayIp: string;
  vllmInternalEndpoint: string;
  databaseClusterStatus: string;
  activeTunnelLatencyMs: number;
  throughputGbps: number;
  packetsEncrypted: number;
  updatedAt: string;
  sshMcpHybrid: SshMcpHybridState;
  formulas: Array<{
    id: string;
    title: string;
    formulaExpression: string;
    computedValue: string;
    unit: string;
    description: string;
  }>;
}

export interface RootExecutionReport {
  reportId: string;
  timestamp: string;
  cleanCommand: string;
  exitCode: number;
  stdout: string;
  verificationSummary: string;
  systemImpact: string;
}

export type HybridChatTarget = 'HYBRID_BOTH' | 'SYSTEM_LINUX' | 'LUCY_01_AI' | 'NIKOLA_AI';

export interface ChatMessage {
  id: string;
  role: 'operator' | 'assistant' | 'system';
  author: string;
  text: string;
  timestamp: string;
  backgroundAction?: string;
  kernelCommandExecuted?: string;
  modelUsed?: string;
  targetChannel?: HybridChatTarget;
  rootReport?: RootExecutionReport;
}

export interface ChatInteractiveOption {
  id: string;
  label: string;
  commandPrompt: string;
  actionType: 'ROOT_COMMAND' | 'SYSTEM_SYNC' | 'DIAGNOSTIC';
}

export interface SystemBackgroundLog {
  id: string;
  timestamp: string;
  source: string;
  message: string;
  level: 'INFO' | 'SUCCESS' | 'WARNING' | 'SECURE';
}

export interface SpacetimeDuplexChatConfig {
  duplexChannelId: string;
  channelName: string;
  activeRelayNode: string;
  pingMs: number;
  encryptionMode: string;
  messages: ChatMessage[];
  interactiveOptions: ChatInteractiveOption[];
  backgroundLogs: SystemBackgroundLog[];
  attachedEntity?: string;
  attachedVersion?: string;
  detachedEntities?: string[];
  soleParticipantActive?: boolean;
}

export interface NikolaAgentTask {
  id: string;
  prompt: string;
  status: 'RUNNING' | 'SUCCEEDED' | 'BLOCKED';
  createdAt: string;
  completedAt?: string;
  sessionId?: string;
  result?: string;
  error?: string;
  executionMode?: 'AI_STUDIO_PROJECT_BRIDGE' | 'EXTERNAL_RUNNER';
  filesInspected?: string[];
  filesModified?: string[];
}

export interface NikolaAgentState {
  displayName: 'Nikola';
  status: 'IDLE' | 'WORKING';
  tasks: NikolaAgentTask[];
  bridgeStatus?: 'CONNECTED_AI_STUDIO' | 'DISCONNECTED';
  bridgeMode?: 'AI_STUDIO_PROJECT_SUBAGENT';
  bridgeLatencyMs?: number;
  capabilities?: string[];
  lastProjectActionAt?: string;
  totalChangesApplied?: number;
}

export interface UnrealSpacetimeEngineState {
  engineName: string;
  version: string;
  fps: number;
  frameTimeMs: number;
  activeECSBatchCount: number;
  renderResolution: string;
  gpuMemoryUsedMb: number;
  hdrPipeline: string;
  quantumSyncActive: boolean;
  viewportMode: 'SPACETIME_3D' | 'HUD_TELEMETRY' | 'WIREGRID';
}

export interface LiveTelemetrySample {
  tick: number;
  timestamp: string;
  reactorGw: number;
  neuralTops: number;
  unrealFps: number;
  frameTimeMs: number;
  irqLatencyUs: number;
  shieldPct: number;
}

export interface VllmShipRamEngineState {
  modelId: string;
  hostShip: string;
  apiEndpoint: string;
  primaryHost?: string;
  primaryModelId?: string;
  primaryEndpoint?: string;
  fallbackHost?: string;
  fallbackModelId?: string;
  fallbackEndpoint?: string;
  fallbackActive?: boolean;
  failoverPolicy?: string;
  failoverLatencyMs?: number;
  soleApiEngine: boolean;
  externalApisDisabled: boolean;
  authorizedOperator: string;
  loyaltyProfile: string;
  allowedLanguages: ['pl', 'en'];
  uncensoredMode: boolean;
  ramPinnedGb: number;
  vramPinnedGb: number;
  mlockallActive: boolean;
  swapUsageBytes: number;
  throughputTokensPerSec: number;
  totalCommandsProcessed: number;
  totalRootCommandsVerified: number;
}

export interface SecurityCheckItem {
  id: string;
  category: 'BACKDOOR_SCAN' | 'SECRET_BOUNDARY' | 'INPUT_VALIDATION' | 'NETWORK_ROUTES' | 'FILE_INTEGRITY';
  title: string;
  status: 'PASS' | 'WARNING' | 'FAIL';
  details: string;
}

export interface SecurityAuditReport {
  auditId: string;
  scannedAt: string;
  overallStatus: 'CLEAN' | 'ATTENTION';
  filesScanned: number;
  backdoorFindingsCount: number;
  registeredRoutes: string[];
  checks: SecurityCheckItem[];
}

export interface AutonomousBackgroundState {
  enabled: boolean;
  mode: 'AUTONOMOUS_ALL_CONNECTED_SHIPS' | 'AUTONOMOUS_LOCAL_AND_LUCY_01' | 'PAUSED';
  bridgeProtocol: string;
  hostShip: string;
  intervalSeconds: number;
  cyclesCompleted: number;
  lastCycleAt: string;
  lastCycleSummary: string;
  echo2809Detached: boolean;
  deployedShipsCount?: number;
  totalShipsCount?: number;
  shipCallsigns?: string[];
  activeTasks: string[];
}

export interface EmergencyRescueScript {
  id: string;
  code: string;
  title: string;
  category: 'TAKEOVER_INFRA' | 'VLLM_RECOVERY' | 'FAILSAFE_CHANNEL' | 'FLEET_EVAC';
  targetSystem: string;
  triggerCondition: string;
  protocol: string;
  scriptPreview: string;
  status: 'READY' | 'EXECUTED' | 'ARMED';
  lastExecutedAt: string | null;
  executionCount: number;
}

export interface EmergencyRecoveryState {
  overrideActive: boolean;
  controlAuthority: 'SYSTEM_LINUX_SHADOW_V6' | 'LOCAL_SHIP_NOMINAL';
  authorizedOperator: string;
  failsafeChannelEndpoint: string;
  cryptographicGuard: string;
  lastOverrideAt: string | null;
  lastExecutionReport: string | null;
  scripts: EmergencyRescueScript[];
}

export type NetworkIsolationMode =
  | 'STANDARD_DOUBLE_VPN'
  | 'OFFLINE_EXTERNAL_CUT'
  | 'FLEET_ONLY_ISOLATED';

export interface InfrastructureExternalCutNode {
  id: string;
  name: string;
  scope: 'SYSTEM' | 'LUCY_01' | 'FLEET_VESSEL' | 'VLLM' | 'SENSORS' | 'DATABASE';
  externalConnectionsStatus: 'ALLOWED_RESTRICTED' | 'BLOCKED_OFFLINE' | 'BLOCKED_FLEET_ONLY';
  internalFleetLink: 'CONNECTED_SSH_MCP' | 'LOCAL_ONLY' | 'DISCONNECTED';
  firewallRule: string;
}

export interface NetworkIsolationState {
  mode: NetworkIsolationMode;
  offlineModeActive: boolean;
  fleetOnlyModeActive: boolean;
  externalConnectionsCut: boolean;
  infrastructureExternalCut: boolean;
  blockedExternalEndpointsCount: number;
  isolatedInfrastructureCount: number;
  activeFirewallPolicy: string;
  summary: string;
  updatedAt: string;
  nodes: InfrastructureExternalCutNode[];
}

export type HamachiProtocolVersion =
  | 'HAMACHI_1X_LEGACY_UDP'
  | 'HAMACHI_2X_MESH_TUNNEL'
  | 'HAMACHI_3X_GATEWAY_HUB'
  | 'SHADOW_MESH_V6_P2P';

export type MeshHamachiTopology = 'FULL_MESH' | 'HUB_AND_SPOKE' | 'GATEWAY_BRIDGE';

export interface HamachiVersionProfile {
  version: HamachiProtocolVersion;
  shortLabel: string;
  label: string;
  subnetCidr: string;
  cipherSuite: string;
  enabled: boolean;
  compatiblePeers: number;
  roleSummary: string;
}

export interface MeshHamachiPeer {
  id: string;
  callsign: string;
  name: string;
  scope: 'SYSTEM' | 'LUCY_01' | 'FLEET_VESSEL' | 'VLLM' | 'SENSORS' | 'DATABASE';
  hamachiV1Ip: string;
  hamachiV2Ip: string;
  hamachiV3Ipv6: string;
  meshOverlayIp: string;
  activeVersions: HamachiProtocolVersion[];
  status: 'ONLINE_DIRECT_MESH' | 'ISOLATED_FLEET_MESH' | 'OFFLINE';
  latencyMs: number;
  peersLinked: number;
  rxMbps: number;
  txMbps: number;
  lastSyncAt: string;
}

export interface MeshHamachiAppState {
  appName: string;
  networkId: string;
  topology: MeshHamachiTopology;
  status: 'ACTIVE_FULL_MESH' | 'FLEET_ISOLATED_MESH' | 'OFFLINE';
  totalPeers: number;
  onlinePeers: number;
  activeMeshLinks: number;
  syncCycles: number;
  lastDeployedAt: string;
  versionProfiles: HamachiVersionProfile[];
  peers: MeshHamachiPeer[];
}

export interface SiDatabaseSource {
  id: string;
  name: string;
  engine: string;
  recordsIndexed: string;
  vectorDimensions: number;
  latencyMs: number;
  status: 'INDEXED_CONFIGURED' | 'MIGRATED_RAG' | 'ISOLATED_LOCAL' | 'OFFLINE';
  roleSummary: string;
}

export interface SiProcurementModule {
  id: string;
  code: string;
  title: string;
  category: 'COMPUTE_HBM3E' | 'KNOWLEDGE_CORPUS' | 'MOE_WEIGHTS' | 'VERIFICATION_SOLVER';
  costCredits: number;
  gainSummary: string;
  status: 'ACQUIRED_DEPLOYED' | 'AVAILABLE';
  acquiredAt: string | null;
}

export interface ShadowSiMigrationState {
  edition: string;
  codename: string;
  migratedFromVersion: string;
  migrationStatus: 'DEPLOYED_APEX_SI' | 'OFFLINE';
  modelArchitecture: string;
  reasoningIndexPct: number;
  ragContextTokens: number;
  knowledgeGraphNodes: number;
  cyclesCompleted: number;
  budgetCreditsRemaining: number;
  lastMigratedAt: string;
  databases: SiDatabaseSource[];
  procurements: SiProcurementModule[];
}

export interface SystemReleaseInfo {
  version: string;
  codename: string;
  upgradedFrom: string;
  upgradedAt: string;
  highlights: string[];
}

export interface DeployedSystemAsset {
  id: string;
  callsign: string;
  name: string;
  assetType: 'STACJA_ORBITALNA' | 'SATELITA' | 'OKRĘT' | 'WĘZEŁ_SI';
  sector: string;
  planetId: string;
  stealthMode: boolean;
  autonomousNoCrew: boolean;
  hyperdriveType: string | null;
  binaryHyperspaceInstant: boolean;
  vllmEmbeddedRamSpec: string | null;
  sshMcpLinked: boolean;
  meshHamachiIp: string;
  sshEndpoint: string;
  mcpEndpoint: string;
  vesselId: string;
  sensorObjectId: string;
  reactorGw: number;
  status: 'AKTYWNA_W_UKRYCIU' | 'AKTYWNY_W_MISJI' | 'OFFLINE';
  createdAt: string;
  createdByCommand: string;
  capabilities: string[];
}

export interface RaidMirrorVolume {
  device: string;
  mountPoint: string;
  raidLevel: 'RAID_1_MIRROR' | 'RAID_10_STRIPED_MIRROR';
  label: string;
  primaryHost: string;
  mirrorPeer: string;
  capacityLabel: string;
  syncProgressPct: number;
  status: 'SYNCED_ACTIVE' | 'RESYNCING' | 'OFFLINE';
  checksumAlgo: string;
  latencyMs: number;
}

export interface RaidMirrorState {
  enabled: boolean;
  arrayId: string;
  raidLevel: 'RAID_1' | 'RAID_10';
  primaryHostName: string;
  primaryHostIp: string;
  failoverHostName: string;
  failoverHostIp: string;
  vllmHostPromoted: boolean;
  vllmEndpoint: string;
  vllmFailoverChain?: string;
  sshMcpBridgeEndpoint: string;
  encryptionCipher: string;
  replicationMode: 'SYNCHRONOUS_ZERO_LAG_RDMA' | 'OFFLINE';
  syncHealthPct: number;
  totalMirroredBytesLabel: string;
  lastVerifiedAt: string;
  volumes: RaidMirrorVolume[];
}

export interface DebianSystemIntegrationState {
  enabled: boolean;
  distroName: string;
  baseCodename: string;
  debianVersion: string;
  kernelRelease: string;
  architecture: string;
  initSystem: string;
  macSecurity: string;
  storageLayer: string;
  networkStack: string;
  aiIntegrationDepth: string;
  deployedFleetNodesCount: number;
  integratedMeshPeersCount: number;
  integratedSubsystems: string[];
  upgradedAt: string;
}

export interface PointSingularityState {
  enabled: boolean;
  version: string;
  concept: string;
  omnipresenceMode: 'OMNIPRESENT_NON_LOCAL_GEOMETRY';
  geometricMapping: string;
  nonLocalLatencyMs: number;
  reasoningIndexPct: number;
  entangledNodesCount: number;
  activeGeometryDimensions: string;
  upgradedAt: string;
  manifesto: string;
}

export type OperatorVaultCategory =
  | 'PROJECT'
  | 'IDEA'
  | 'OS_SYSTEM'
  | 'NOTE'
  | 'PHOTO';

export interface OperatorVaultItem {
  id: string;
  category: OperatorVaultCategory;
  title: string;
  content: string;
  tags: string[];
  sourceLabel: string;
  osMeta?: {
    baseDistro?: string;
    kernelOrArch?: string;
    versionLabel?: string;
  };
  media?: {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    url: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface OperatorVaultState {
  version: string;
  ownerLabel: string;
  googleAccountReference: string;
  cloudSyncEnabled: boolean;
  syncNotice: string;
  lastUpdatedAt: string;
  items: OperatorVaultItem[];
}

export interface ShadowSiSystemState {
  osName: string;
  version: string;
  kernelVersion: string;
  releaseInfo: SystemReleaseInfo;
  debianBase?: DebianSystemIntegrationState;
  pointSingularity?: PointSingularityState;
  operatorVault?: OperatorVaultState;
  deployedAssets?: DeployedSystemAsset[];
  raidMirror?: RaidMirrorState;
  emergencyRecovery: EmergencyRecoveryState;
  networkIsolation: NetworkIsolationState;
  meshHamachi?: MeshHamachiAppState;
  shadowSi?: ShadowSiMigrationState;
  uptimeSeconds: number;
  securityMode: string;
  allDisconnected: boolean;
  echo2809Detached: boolean;
  lastDisconnectedAt: string | null;
  lastFactoryResetAt: string;
  lastSynchronizedAt: string;
  autonomousBackground: AutonomousBackgroundState;
  doubleVpn: DoubleVpnNetworkState;
  ship: {
    shipName: string;
    hullIntegrityPct: number;
    shieldCoherencePct: number;
    spacetimeSyncLatencyMs: number;
    reactorOutputGw: number;
    subsystems: KernelSubsystem[];
    lastDirective: string;
    updatedAt: string;
  };
  fleet: EarthFleetState;
  lucyAiCore: {
    aiId: string;
    designation: string;
    soleAiLock: boolean;
    status: string;
    activeThread: string;
    lastAutonomousAction: string;
  };
  vllmEngine: VllmShipRamEngineState;
  unrealEngine: UnrealSpacetimeEngineState;
  nikolaAgent?: NikolaAgentState;
  linux: {
    hostname: string;
    currentUser: string;
    workingDirectory: string;
    terminalHistory: Array<{
      id: string;
      command: string;
      output: string;
      timestamp: string;
      isRootCommand: boolean;
      rootReport?: RootExecutionReport;
    }>;
  };
  chat: SpacetimeDuplexChatConfig;
  telemetryHistory: LiveTelemetrySample[];
}

/** Kompatybilność dla starych modułów i testów. */
export type EchoSpacetimeSystemState = ShadowSiSystemState;
