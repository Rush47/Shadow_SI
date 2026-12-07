import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  DeployedSystemAsset,
  FleetVessel,
  RaidMirrorState,
  UnrealSpacetimeEngineState,
} from '../types/systemState';

export type UnrealRenderMode = 'LIT' | 'NANITE' | 'WIREFRAME';

export interface UnrealEntitySelection {
  id: string;
  name: string;
  kind: 'CORE' | 'FLAGSHIP' | 'VESSEL' | 'DEPLOYED_ASSET';
  sector: string;
  status: string;
  ip?: string;
  reactorGw?: number;
  details: string;
  suggestedCommand: string;
  suggestedChatQuestion: string;
}

interface UnrealEngineViewportProps {
  engine: UnrealSpacetimeEngineState;
  vessels?: FleetVessel[];
  deployedAssets?: DeployedSystemAsset[];
  raidMirror?: RaidMirrorState;
  selectedEntityId?: string | null;
  onSelectEntity?: (entity: UnrealEntitySelection | null) => void;
  lastPulseNonce?: number;
  lastPulseTargetId?: string | null;
  focusTargetId?: string | null;
  compact?: boolean;
}

interface ActorBinding {
  entity: UnrealEntitySelection;
  group: THREE.Group;
  orbitRadius: number;
  orbitSpeed: number;
  orbitAngle0: number;
  baseY: number;
  spinRings?: THREE.Object3D[];
  selectionHalo: THREE.Mesh;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
    const loseCtx = gl.getExtension('WEBGL_lose_context');
    loseCtx?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function buildAllSelectableEntities(
  vessels: FleetVessel[],
  deployedAssets: DeployedSystemAsset[],
  isOffline: boolean
): UnrealEntitySelection[] {
  const list: UnrealEntitySelection[] = [
    {
      id: 'shadow-core',
      name: 'SHADOW-CORE',
      kind: 'CORE',
      sector: 'Rdzeń Systemu · 25.240.0.1',
      status: isOffline ? 'OFFLINE' : 'AKTYWNY',
      ip: '25.240.0.1',
      details: 'Jądro Linux Shadow SI v3.0.0 · 5 lokalnych baz danych (w tym Skarbiec) + most SSH+MCP',
      suggestedCommand: 'sysinfo',
      suggestedChatQuestion: 'Co dokładnie dzieje się teraz w całym systemie?',
    },
  ];

  const customVesselIds = new Set(deployedAssets.map((a) => a.vesselId));

  for (const a of deployedAssets) {
    list.push({
      id: a.id,
      name: a.name,
      kind: 'DEPLOYED_ASSET',
      sector: a.sector,
      status: a.status,
      ip: a.meshHamachiIp,
      reactorGw: a.reactorGw,
      details: `${a.assetType} · ${a.stealthMode ? 'Stealth Low-RCS' : 'Standard'} · ${a.autonomousNoCrew ? '0 załogi' : 'Załogowa'} · ${a.vllmEmbeddedRamSpec ? 'vLLM RAM' : 'Rdzeń SI'}`,
      suggestedCommand: `ping ${a.name}`,
      suggestedChatQuestion: `Jakie parametry i status ma teraz ${a.name}?`,
    });
  }

  for (const v of vessels) {
    if (customVesselIds.has(v.id)) continue;
    const isFlagship = v.id === 'vessel-lucy-01';
    list.push({
      id: v.id,
      name: v.callsign,
      kind: isFlagship ? 'FLAGSHIP' : 'VESSEL',
      sector: v.sector.split('—')[0].trim(),
      status: v.status,
      reactorGw: v.reactorGw,
      details: `${v.vesselName} (${v.vesselClass}) · Tarcze ${v.shieldPct}% · ${v.assignedTask}`,
      suggestedCommand: isFlagship ? 'vllm' : `ping ${v.callsign.toLowerCase()}`,
      suggestedChatQuestion: isFlagship
        ? 'Które SI jest lepsze: Linux Shadow SI czy SI statku Lucy_01?'
        : `Jaki jest aktualny status i zadanie okrętu ${v.callsign}?`,
    });
  }

  return list;
}

function createSelectionHalo(radius: number, colorHex: number): THREE.Mesh {
  const geo = new THREE.RingGeometry(radius * 0.92, radius * 1.05, 32);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = Math.PI / 2;
  return mesh;
}

function buildCoreActorGroup(): {
  group: THREE.Group;
  spinRings: THREE.Object3D[];
  halo: THREE.Mesh;
} {
  const group = new THREE.Group();

  const innerCore = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.62, 1),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.3,
    })
  );
  group.add(innerCore);

  const shellCore = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.02, 1),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.85,
      flatShading: true,
      transparent: true,
      opacity: 0.88,
    })
  );
  group.add(shellCore);

  const ringMatCyan = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.8,
  });
  const ringMatViolet = new THREE.MeshStandardMaterial({
    color: 0x818cf8,
    emissive: 0x6366f1,
    emissiveIntensity: 0.75,
    roughness: 0.3,
    metalness: 0.8,
  });

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.035, 10, 48), ringMatCyan);
  ringA.rotation.x = Math.PI * 0.38;
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.028, 10, 48), ringMatViolet);
  ringB.rotation.y = Math.PI * 0.3;
  ringB.rotation.x = -Math.PI * 0.25;
  const equatorialGrid = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.18, 48),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.35 })
  );
  equatorialGrid.rotation.x = Math.PI / 2;

  group.add(ringA, ringB, equatorialGrid);
  const halo = createSelectionHalo(2.35, 0x38bdf8);
  group.add(halo);

  return { group, spinRings: [shellCore, ringA, ringB], halo };
}

function buildFlagshipLucyGroup(): {
  group: THREE.Group;
  spinRings: THREE.Object3D[];
  halo: THREE.Mesh;
} {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.28,
    metalness: 0.78,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.25,
    roughness: 0.2,
    metalness: 0.5,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.85,
  });

  // Main fuselage + prow cone
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.55, 8), hullMat);
  hull.rotation.z = Math.PI / 2;
  const prow = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.55, 8), hullMat);
  prow.rotation.z = -Math.PI / 2;
  prow.position.x = 1.05;

  // Command bridge + sensor dome
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.24, 0.32), darkTrimMat);
  bridge.position.set(-0.1, 0.25, 0);

  // Twin warp nacelles
  const nacelleGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.15, 8);
  const leftNacelle = new THREE.Mesh(nacelleGeo, darkTrimMat);
  leftNacelle.rotation.z = Math.PI / 2;
  leftNacelle.position.set(-0.22, 0.08, 0.58);
  const rightNacelle = leftNacelle.clone();
  rightNacelle.position.z = -0.58;

  // Glowing nacelle stripes & thruster core
  const strutGeo = new THREE.BoxGeometry(0.18, 0.06, 1.16);
  const struts = new THREE.Mesh(strutGeo, hullMat);
  struts.position.set(-0.22, 0.06, 0);

  const engineGlow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), accentMat);
  engineGlow.position.set(-0.84, 0, 0);

  const shieldRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.022, 8, 36), accentMat);
  shieldRing.rotation.x = Math.PI / 2;

  group.add(hull, prow, bridge, leftNacelle, rightNacelle, struts, engineGlow, shieldRing);
  const halo = createSelectionHalo(1.3, 0x22d3ee);
  group.add(halo);

  return { group, spinRings: [shieldRing], halo };
}

function buildOrbitalStationActorGroup(stealth: boolean): {
  group: THREE.Group;
  spinRings: THREE.Object3D[];
  halo: THREE.Mesh;
} {
  const group = new THREE.Group();
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: stealth ? 0x0b1322 : 0x1e293b,
    emissive: 0x059669,
    emissiveIntensity: 0.3,
    roughness: 0.22,
    metalness: 0.92,
    flatShading: true,
  });
  const emeraldGlowMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.5,
    roughness: 0.18,
    metalness: 0.4,
  });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.15,
    roughness: 0.25,
    metalness: 0.65,
  });

  // Faceted stealth central station hull
  const coreBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.85, 8), obsidianMat);
  const topSpire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.55, 8), obsidianMat);
  topSpire.position.y = 0.7;
  const bottomSpire = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.45, 8), obsidianMat);
  bottomSpire.rotation.x = Math.PI;
  bottomSpire.position.y = -0.64;

  // Binary hyperdrive counter-rotating rings
  const innerBinaryRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.84, 0.038, 10, 40),
    emeraldGlowMat
  );
  innerBinaryRing.rotation.x = Math.PI * 0.42;

  const outerBinaryRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.12, 0.03, 10, 44),
    cyanMat
  );
  outerBinaryRing.rotation.y = Math.PI * 0.32;
  outerBinaryRing.rotation.x = -Math.PI * 0.24;

  // 4 Embedded RAM-vLLM compute heatsink fins
  const finGeo = new THREE.BoxGeometry(0.54, 0.12, 0.18);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(finGeo, obsidianMat);
    const ang = (i * Math.PI) / 2;
    fin.position.set(Math.cos(ang) * 0.58, 0, Math.sin(ang) * 0.58);
    fin.rotation.y = -ang;
    group.add(fin);
  }

  // Quantum beacon
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), emeraldGlowMat);
  beacon.position.y = 1.05;

  group.add(coreBody, topSpire, bottomSpire, innerBinaryRing, outerBinaryRing, beacon);
  const halo = createSelectionHalo(1.45, 0x34d399);
  group.add(halo);

  return { group, spinRings: [innerBinaryRing, outerBinaryRing, beacon], halo };
}

function buildEscortVesselGroup(colorHex: number): {
  group: THREE.Group;
  spinRings: THREE.Object3D[];
  halo: THREE.Mesh;
} {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.34,
    metalness: 0.82,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 1.2,
    roughness: 0.25,
    metalness: 0.4,
  });

  const body = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.72, 6), hullMat);
  body.rotation.z = -Math.PI / 2;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.68), hullMat);
  wing.position.x = -0.1;
  const thruster = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), glowMat);
  thruster.position.x = -0.38;

  group.add(body, wing, thruster);
  const halo = createSelectionHalo(0.75, colorHex);
  group.add(halo);

  return { group, spinRings: [], halo };
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        m.dispose();
      }
    }
  });
}

export const UnrealEngineViewport: React.FC<UnrealEngineViewportProps> = ({
  engine,
  vessels = [],
  deployedAssets = [],
  raidMirror,
  selectedEntityId = null,
  onSelectEntity,
  lastPulseNonce = 0,
  lastPulseTargetId = null,
  focusTargetId = null,
  compact = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [renderMode, setRenderMode] = useState<UnrealRenderMode>('LIT');
  const [localFocusId, setLocalFocusId] = useState<string>('ALL');
  const [liveFps, setLiveFps] = useState<number>(engine.fps || 120);
  const [unrealStream, setUnrealStream] = useState<{ connected: boolean; streamUrl: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/unreal/status')
      .then((res) => res.ok ? res.json() : null)
      .then((status: { connected?: boolean; streamUrl?: string } | null) => {
        if (!cancelled) {
          setUnrealStream({
            connected: Boolean(status?.connected),
            streamUrl: status?.streamUrl || 'http://127.0.0.1:80',
          });
        }
      })
      .catch(() => {
        if (!cancelled) setUnrealStream({ connected: false, streamUrl: 'http://127.0.0.1:80' });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isOffline = engine.fps === 0 && !engine.quantumSyncActive;

  const selectableEntities = useMemo(
    () => buildAllSelectableEntities(vessels, deployedAssets, isOffline),
    [vessels, deployedAssets, isOffline]
  );

  const selectedEntity = useMemo(
    () => selectableEntities.find((e) => e.id === selectedEntityId) || null,
    [selectableEntities, selectedEntityId]
  );

  // Refs synced smoothly without recreating WebGLRenderer
  const renderModeRef = useRef<UnrealRenderMode>(renderMode);
  const isOfflineRef = useRef<boolean>(isOffline);
  const focusIdRef = useRef<string>('ALL');
  const selectedIdRef = useRef<string | null>(selectedEntityId);
  const onSelectRef = useRef(onSelectEntity);
  const pulseNonceRef = useRef<number>(lastPulseNonce);
  const pulseTargetRef = useRef<string | null>(lastPulseTargetId);
  const entitiesSignature = useMemo(
    () =>
      `${isOffline ? 'OFF' : 'ON'}|${raidMirror?.enabled ? `RAID:${raidMirror.primaryHostName}:${raidMirror.syncHealthPct}` : 'NORAID'}|${vessels.map((v) => `${v.id}:${v.status}`).join(',')}|${deployedAssets
        .map((a) => `${a.id}:${a.status}`)
        .join(',')}`,
    [isOffline, raidMirror?.enabled, raidMirror?.primaryHostName, raidMirror?.syncHealthPct, vessels, deployedAssets]
  );
  const latestEntitiesRef = useRef({
    vessels,
    deployedAssets,
    raidMirror,
    isOffline,
    signature: entitiesSignature,
  });

  useEffect(() => {
    renderModeRef.current = renderMode;
  }, [renderMode]);

  useEffect(() => {
    isOfflineRef.current = isOffline;
  }, [isOffline]);

  useEffect(() => {
    selectedIdRef.current = selectedEntityId;
  }, [selectedEntityId]);

  useEffect(() => {
    onSelectRef.current = onSelectEntity;
  }, [onSelectEntity]);

  useEffect(() => {
    if (focusTargetId) {
      setLocalFocusId(focusTargetId);
      focusIdRef.current = focusTargetId;
    }
  }, [focusTargetId]);

  useEffect(() => {
    pulseNonceRef.current = lastPulseNonce;
    pulseTargetRef.current = lastPulseTargetId;
  }, [lastPulseNonce, lastPulseTargetId]);

  useEffect(() => {
    latestEntitiesRef.current = {
      vessels,
      deployedAssets,
      raidMirror,
      isOffline,
      signature: entitiesSignature,
    };
  }, [vessels, deployedAssets, raidMirror, isOffline, entitiesSignature]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    if (unrealStream?.connected) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(container.clientWidth || 640, 320);
    const height = Math.max(container.clientHeight || 280, 220);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050912);
    scene.fog = new THREE.FogExp2(0x050912, 0.016);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 220);
    camera.position.set(0, 7.6, 13.8);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3.8;
    controls.maxDistance = 34;
    controls.maxPolarAngle = Math.PI * 0.48;

    let cameraFlyActive = false;
    controls.addEventListener('start', () => {
      // Stop locking camera transition when operator takes manual control
      cameraFlyActive = false;
    });

    // Studio & Unreal Lumen multi-light rig
    const hemi = new THREE.HemisphereLight(0x7dd3fc, 0x0a0f1c, 0.8);
    const keyLight = new THREE.DirectionalLight(0xf0f9ff, 2.2);
    keyLight.position.set(9, 14, 10);
    const rimLight = new THREE.PointLight(0x38bdf8, 4.2, 42);
    rimLight.position.set(-8, 5, -7);
    const accentLight = new THREE.PointLight(0x34d399, 3.0, 36);
    accentLight.position.set(6, 4, 8);
    scene.add(hemi, keyLight, rimLight, accentLight);

    // Subtle orbital grid plane
    const grid = new THREE.GridHelper(32, 24, 0x1e293b, 0x0f172a);
    grid.position.y = -1.6;
    scene.add(grid);

    // Starfield particles (no allocation in loop)
    const starCount = isSoftwareGl ? 180 : 420;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 18 + (i % 19) * 1.4;
      const theta = i * 2.39996;
      const phi = ((i * 37) % 100) / 100 * Math.PI - Math.PI / 2;
      starPositions[i * 3] = r * Math.cos(theta) * Math.cos(phi);
      starPositions[i * 3 + 1] = r * Math.sin(phi) * 0.65;
      starPositions[i * 3 + 2] = r * Math.sin(theta) * Math.cos(phi);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.14, transparent: true, opacity: 0.72 });
    const starPoints = new THREE.Points(starGeo, starMat);
    scene.add(starPoints);

    // Expanding Lumen pulse wave ring
    const pulseGeo = new THREE.TorusGeometry(1.0, 0.045, 8, 36);
    const pulseMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0 });
    const pulseMesh = new THREE.Mesh(pulseGeo, pulseMat);
    pulseMesh.rotation.x = Math.PI / 2;
    scene.add(pulseMesh);

    const actorsGroup = new THREE.Group();
    const linksGroup = new THREE.Group();
    const orbitTracksGroup = new THREE.Group();
    scene.add(orbitTracksGroup, linksGroup, actorsGroup);

    let actors: ActorBinding[] = [];
    const linkPairs: Array<{ line: THREE.Line; from: THREE.Group; to: THREE.Group; positions: Float32Array }> = [];
    const interactableMeshes: Array<{ mesh: THREE.Object3D; entity: UnrealEntitySelection }> = [];
    let builtSignature = '';
    let lastFocusApplied = 'ALL';
    let lastSeenPulseNonce = pulseNonceRef.current;
    let activePulseAge = 99;

    // Pre-allocated vectors & raycaster (zero per-frame allocations)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const tmpVecA = new THREE.Vector3();
    const tmpVecB = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();

    const rebuildSceneActors = () => {
      disposeObjectTree(actorsGroup);
      disposeObjectTree(linksGroup);
      disposeObjectTree(orbitTracksGroup);
      actorsGroup.clear();
      linksGroup.clear();
      orbitTracksGroup.clear();
      actors = [];
      linkPairs.length = 0;
      interactableMeshes.length = 0;

      const { vessels: vList, deployedAssets: assetList, raidMirror: raidNow, isOffline: offlineNow } = latestEntitiesRef.current;
      const customVesselIds = new Set(assetList.map((a) => a.vesselId));

      // 1. Core SHADOW-CORE
      const coreBuilt = buildCoreActorGroup();
      const coreEntity: UnrealEntitySelection = {
        id: 'shadow-core',
        name: 'SHADOW-CORE',
        kind: 'CORE',
        sector: 'Rdzeń Systemu · 25.240.0.1',
        status: offlineNow ? 'OFFLINE' : 'AKTYWNY',
        ip: '25.240.0.1',
        details: 'Jądro Linux Shadow SI v3.0.0 · 5 baz danych (w tym Skarbiec) + most SSH+MCP',
        suggestedCommand: 'sysinfo',
        suggestedChatQuestion: 'Co dokładnie dzieje się teraz w całym systemie?',
      };
      actorsGroup.add(coreBuilt.group);
      const coreBinding: ActorBinding = {
        entity: coreEntity,
        group: coreBuilt.group,
        orbitRadius: 0,
        orbitSpeed: 0,
        orbitAngle0: 0,
        baseY: 0.2,
        spinRings: coreBuilt.spinRings,
        selectionHalo: coreBuilt.halo,
      };
      actors.push(coreBinding);
      coreBuilt.group.traverse((child) => {
        if (child instanceof THREE.Mesh) interactableMeshes.push({ mesh: child, entity: coreEntity });
      });

      // 2. Fleet vessels (excluding custom vessels shown separately with rich station silhouette)
      const standardVessels = vList.filter((v) => !customVesselIds.has(v.id));
      let lucyGroupRef: THREE.Group = coreBuilt.group;

      standardVessels.forEach((v, idx) => {
        const isLucy = v.id === 'vessel-lucy-01';
        const orbitR = isLucy ? 4.35 : 5.6 + (idx % 4) * 1.15;
        const angle0 = isLucy ? 0.55 : idx * ((Math.PI * 2) / Math.max(1, standardVessels.length)) + 0.9;
        const speed = isLucy ? 0.22 : 0.12 + (idx % 3) * 0.04;
        const built = isLucy
          ? buildFlagshipLucyGroup()
          : buildEscortVesselGroup(idx % 2 === 0 ? 0x38bdf8 : 0x818cf8);

        if (isLucy) lucyGroupRef = built.group;
        actorsGroup.add(built.group);

        const trackRing = new THREE.Mesh(
          new THREE.RingGeometry(orbitR - 0.018, orbitR + 0.018, 64),
          new THREE.MeshBasicMaterial({
            color: isLucy ? 0x0ea5e9 : 0x1e293b,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: isLucy ? 0.42 : 0.25,
          })
        );
        trackRing.rotation.x = Math.PI / 2;
        trackRing.position.y = isLucy ? 0.35 : 0.05;
        orbitTracksGroup.add(trackRing);

        const selEntity: UnrealEntitySelection = {
          id: v.id,
          name: v.callsign,
          kind: isLucy ? 'FLAGSHIP' : 'VESSEL',
          sector: v.sector.split('—')[0].trim(),
          status: v.status,
          reactorGw: v.reactorGw,
          details: `${v.vesselName} (${v.vesselClass}) · Tarcze ${v.shieldPct}% · ${v.assignedTask}`,
          suggestedCommand: isLucy ? 'vllm' : `ping ${v.callsign.toLowerCase()}`,
          suggestedChatQuestion: isLucy
            ? 'Które SI jest lepsze: Linux Shadow SI czy SI statku Lucy_01?'
            : `Jaki jest aktualny status okrętu ${v.callsign}?`,
        };

        actors.push({
          entity: selEntity,
          group: built.group,
          orbitRadius: orbitR,
          orbitSpeed: speed,
          orbitAngle0: angle0,
          baseY: isLucy ? 0.35 : 0.05 + ((idx % 3) - 1) * 0.25,
          spinRings: built.spinRings,
          selectionHalo: built.halo,
        });
        built.group.traverse((child) => {
          if (child instanceof THREE.Mesh) interactableMeshes.push({ mesh: child, entity: selEntity });
        });
      });

      // 3. Deployed /root custom assets (Orbital_station etc.)
      assetList.forEach((asset, idx) => {
        const orbitR = 5.4 + idx * 1.3;
        const angle0 = -0.85 + idx * 1.4;
        const built = buildOrbitalStationActorGroup(asset.stealthMode);
        actorsGroup.add(built.group);

        const isRaidHost = Boolean(
          raidNow?.enabled && raidNow.primaryHostName.toLowerCase() === asset.name.toLowerCase()
        );

        const trackRing = new THREE.Mesh(
          new THREE.RingGeometry(orbitR - 0.025, orbitR + 0.025, 64),
          new THREE.MeshBasicMaterial({
            color: isRaidHost ? 0xfbbf24 : 0x10b981,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: isRaidHost ? 0.56 : 0.48,
          })
        );
        trackRing.rotation.x = Math.PI / 2;
        trackRing.position.y = 1.25;
        orbitTracksGroup.add(trackRing);

        const selEntity: UnrealEntitySelection = {
          id: asset.id,
          name: asset.name,
          kind: 'DEPLOYED_ASSET',
          sector: asset.sector,
          status: asset.status,
          ip: asset.meshHamachiIp,
          reactorGw: asset.reactorGw,
          details: `${asset.assetType} · ${asset.stealthMode ? 'Stealth Low-RCS' : 'Standard'}${isRaidHost ? ` · RAID-10 Host (${raidNow?.syncHealthPct ?? 100}% SYNC)` : ''} · vLLM RAM`,
          suggestedCommand: `ping ${asset.name}`,
          suggestedChatQuestion: `Jakie parametry i status ma teraz ${asset.name}?`,
        };

        actors.push({
          entity: selEntity,
          group: built.group,
          orbitRadius: orbitR,
          orbitSpeed: 0.08,
          orbitAngle0: angle0,
          baseY: 1.25,
          spinRings: built.spinRings,
          selectionHalo: built.halo,
        });
        built.group.traverse((child) => {
          if (child instanceof THREE.Mesh) interactableMeshes.push({ mesh: child, entity: selEntity });
        });

        // Glowing SSH+MCP + RAID-10 RDMA beam connecting deployed station to Flagship Lucy_01 and SHADOW-CORE
        for (const targetGroup of [lucyGroupRef, coreBuilt.group]) {
          const linePos = new Float32Array(6);
          const lineGeo = new THREE.BufferGeometry();
          lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
          const lineMat = new THREE.LineBasicMaterial({
            color: isRaidHost ? 0xfbbf24 : targetGroup === lucyGroupRef ? 0x34d399 : 0x22d3ee,
            transparent: true,
            opacity: isRaidHost ? 0.88 : 0.65,
          });
          const line = new THREE.Line(lineGeo, lineMat);
          linksGroup.add(line);
          linkPairs.push({ line, from: built.group, to: targetGroup, positions: linePos });
        }
      });

      builtSignature = latestEntitiesRef.current.signature;
    };

    const applyRenderModeMaterials = (mode: UnrealRenderMode, offlineNow: boolean) => {
      if (offlineNow) {
        keyLight.color.setHex(0xfb7185);
        rimLight.color.setHex(0xe11d48);
        accentLight.color.setHex(0x881337);
      } else if (mode === 'NANITE') {
        keyLight.color.setHex(0xe0e7ff);
        rimLight.color.setHex(0xc084fc);
        accentLight.color.setHex(0x38bdf8);
      } else {
        keyLight.color.setHex(0xf0f9ff);
        rimLight.color.setHex(0x38bdf8);
        accentLight.color.setHex(0x34d399);
      }

      actorsGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const mat = obj.material;
          if (mat instanceof THREE.MeshStandardMaterial) {
            mat.wireframe = mode === 'WIREFRAME';
            if (mode === 'NANITE' && !offlineNow) {
              mat.flatShading = true;
              mat.needsUpdate = true;
            }
          }
        }
      });
    };

    rebuildSceneActors();
    applyRenderModeMaterials(renderModeRef.current, isOfflineRef.current);

    let lastAppliedMode: UnrealRenderMode = renderModeRef.current;
    let lastAppliedOffline: boolean = isOfflineRef.current;

    // Pointer drag vs click detection for WebGL raycasting
    let pointerDownX = 0;
    let pointerDownY = 0;

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (dist > 6) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const targets = interactableMeshes.map((m) => m.mesh);
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const found = interactableMeshes.find((m) => m.mesh === hitObj);
        if (found) {
          onSelectRef.current?.(found.entity);
          focusIdRef.current = found.entity.id;
          setLocalFocusId(found.entity.id);
          cameraFlyActive = true;
          activePulseAge = 0;
          pulseTargetRef.current = found.entity.id;
        }
      }
    };

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointerup', handlePointerUp);

    // ResizeObserver for clean responsive sizing
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 280);
        const h = Math.max(Math.floor(entry.contentRect.height), 200);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    // Animation loop with SwiftShader GPU fence pacing
    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let lastTickMs = performance.now();
    let elapsed = 0;
    let fpsAccumulator = 0;
    let frameCounter = 0;

    const afterDraw = (next: () => void) => {
      if (!isSoftwareGl) {
        rafId = window.requestAnimationFrame(next);
        return;
      }
      const gl = renderer.getContext();
      if (gl && typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          gl.flush();
          const poll = () => {
            if (disposed) {
              gl.deleteSync(sync);
              return;
            }
            const status = gl.clientWaitSync(sync, 0, 0);
            if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
              gl.deleteSync(sync);
              timerId = window.setTimeout(next, 60);
            } else {
              timerId = window.setTimeout(poll, 16);
            }
          };
          timerId = window.setTimeout(poll, 60);
          return;
        }
      }
      timerId = window.setTimeout(next, 80);
    };

    const tick = () => {
      if (disposed) return;
      const nowMs = performance.now();
      const dt = Math.min(0.1, Math.max(0.001, (nowMs - lastTickMs) / 1000));
      lastTickMs = nowMs;
      const offlineNow = isOfflineRef.current;

      if (latestEntitiesRef.current.signature !== builtSignature) {
        rebuildSceneActors();
        applyRenderModeMaterials(renderModeRef.current, offlineNow);
      }
      if (renderModeRef.current !== lastAppliedMode || offlineNow !== lastAppliedOffline) {
        applyRenderModeMaterials(renderModeRef.current, offlineNow);
        lastAppliedMode = renderModeRef.current;
        lastAppliedOffline = offlineNow;
      }

      if (pulseNonceRef.current !== lastSeenPulseNonce) {
        lastSeenPulseNonce = pulseNonceRef.current;
        activePulseAge = 0;
      }

      if (focusIdRef.current !== lastFocusApplied) {
        lastFocusApplied = focusIdRef.current;
        cameraFlyActive = true;
      }

      if (!offlineNow) {
        elapsed += dt;
      }

      // Update actor orbits, ring spins, and selection highlights
      for (const a of actors) {
        if (a.orbitRadius > 0) {
          const ang = a.orbitAngle0 + elapsed * a.orbitSpeed;
          a.group.position.set(
            Math.cos(ang) * a.orbitRadius,
            a.baseY + Math.sin(elapsed * 1.4 + a.orbitAngle0) * 0.08,
            Math.sin(ang) * a.orbitRadius
          );
          a.group.rotation.y = -ang + Math.PI / 2;
        } else {
          a.group.position.set(0, a.baseY + Math.sin(elapsed * 1.1) * 0.06, 0);
        }

        if (!offlineNow && a.spinRings) {
          a.spinRings.forEach((ring, rIdx) => {
            ring.rotation.z += dt * (0.6 + rIdx * 0.35);
            if (rIdx % 2 === 1) ring.rotation.x += dt * 0.25;
          });
        }

        const isSel = selectedIdRef.current === a.entity.id || focusIdRef.current === a.entity.id;
        const haloMat = a.selectionHalo.material as THREE.MeshBasicMaterial;
        haloMat.opacity = isSel ? 0.65 + 0.2 * Math.sin(elapsed * 4) : 0;
      }

      // Update SSH+MCP link beams
      for (const lp of linkPairs) {
        lp.from.getWorldPosition(tmpVecA);
        lp.to.getWorldPosition(tmpVecB);
        lp.positions[0] = tmpVecA.x;
        lp.positions[1] = tmpVecA.y;
        lp.positions[2] = tmpVecA.z;
        lp.positions[3] = tmpVecB.x;
        lp.positions[4] = tmpVecB.y;
        lp.positions[5] = tmpVecB.z;
        (lp.line.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        (lp.line.material as THREE.LineBasicMaterial).opacity = offlineNow ? 0.08 : 0.65;
      }

      // Update expanding Lumen pulse wave
      if (activePulseAge < 1.6) {
        activePulseAge += dt;
        const targetActor =
          actors.find((a) => a.entity.id === pulseTargetRef.current) || actors[0];
        if (targetActor) {
          targetActor.group.getWorldPosition(tmpVecA);
          pulseMesh.position.copy(tmpVecA);
          const s = 0.6 + activePulseAge * 2.4;
          pulseMesh.scale.set(s, s, s);
          pulseMat.opacity = Math.max(0, 1 - activePulseAge / 1.6);
        }
      } else {
        pulseMat.opacity = 0;
      }

      // Smooth damped camera focus transition
      if (cameraFlyActive) {
        const targetActor =
          focusIdRef.current === 'ALL'
            ? null
            : actors.find((a) => a.entity.id === focusIdRef.current) || null;
        if (targetActor) {
          targetActor.group.getWorldPosition(desiredTarget);
          desiredCamPos.set(desiredTarget.x + 2.3, desiredTarget.y + 1.6, desiredTarget.z + 3.1);
        } else {
          desiredTarget.set(0, 0.2, 0);
          desiredCamPos.set(0, 7.6, 13.8);
        }
        const dampTargetSpeed = isSoftwareGl ? 16 : 9;
        const dampCamSpeed = isSoftwareGl ? 14 : 7;
        controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.x, dampTargetSpeed, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.y, dampTargetSpeed, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.z, dampTargetSpeed, dt);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, dampCamSpeed, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, dampCamSpeed, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, dampCamSpeed, dt);
        if (camera.position.distanceTo(desiredCamPos) < 0.08 && controls.target.distanceTo(desiredTarget) < 0.05) {
          cameraFlyActive = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      fpsAccumulator += dt;
      frameCounter += 1;
      if (fpsAccumulator >= 0.9) {
        const measured = Math.round(frameCounter / fpsAccumulator);
        setLiveFps(offlineNow ? 0 : Math.min(120, Math.max(12, isSoftwareGl ? 60 : measured)));
        fpsAccumulator = 0;
        frameCounter = 0;
      }

      afterDraw(tick);
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      disposeObjectTree(scene);
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, [unrealStream?.connected]);

  const handleFocusSelect = (targetId: string) => {
    setLocalFocusId(targetId);
    focusIdRef.current = targetId;
    if (targetId === 'ALL') {
      onSelectEntity?.(null);
    } else {
      const match = selectableEntities.find((e) => e.id === targetId) || null;
      if (match) onSelectEntity?.(match);
    }
  };

  return (
    <div
      data-testid="unreal-engine-viewport"
      data-ue-ready="true"
      data-selected-node={selectedEntity?.id || localFocusId}
      data-asset-count={deployedAssets.length}
      data-render-mode={renderMode}
      className="relative w-full h-full rounded-xl overflow-hidden bg-[#050912] border border-slate-800 flex flex-col"
    >
      {/* Top Interactive Controls Bar (Solid HUD — no backdrop-blur over WebGL) */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#0e121a] border-b border-slate-800/90 text-[11px] font-mono">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'LIT', label: 'Lit (Lumen)' },
              { id: 'NANITE', label: 'Nanite' },
              { id: 'WIREFRAME', label: 'Siatka' },
            ] as Array<{ id: UnrealRenderMode; label: string }>
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setRenderMode(mode.id)}
              className={`px-2 py-1 rounded border transition-colors cursor-pointer whitespace-nowrap ${
                renderMode === mode.id
                  ? 'bg-sky-500 border-sky-400 text-slate-950 font-bold'
                  : 'bg-[#141a28] border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {/* Camera Focus Quick-Select */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => handleFocusSelect('ALL')}
            className={`px-2 py-1 rounded border transition-colors cursor-pointer whitespace-nowrap ${
              localFocusId === 'ALL'
                ? 'bg-cyan-500 border-cyan-400 text-slate-950 font-bold'
                : 'bg-[#141a28] border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            Cała scena
          </button>
          <button
            type="button"
            onClick={() => handleFocusSelect('shadow-core')}
            className={`px-2 py-1 rounded border transition-colors cursor-pointer whitespace-nowrap ${
              localFocusId === 'shadow-core'
                ? 'bg-cyan-500 border-cyan-400 text-slate-950 font-bold'
                : 'bg-[#141a28] border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            Rdzeń
          </button>
          <button
            type="button"
            onClick={() => handleFocusSelect('vessel-lucy-01')}
            className={`px-2 py-1 rounded border transition-colors cursor-pointer whitespace-nowrap ${
              localFocusId === 'vessel-lucy-01'
                ? 'bg-cyan-500 border-cyan-400 text-slate-950 font-bold'
                : 'bg-[#141a28] border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            Lucy_01
          </button>
          {deployedAssets.map((asset) => (
            <button
              key={asset.id}
              type="button"
              onClick={() => handleFocusSelect(asset.id)}
              className={`px-2 py-1 rounded border transition-colors cursor-pointer whitespace-nowrap ${
                localFocusId === asset.id
                  ? 'bg-emerald-400 border-emerald-300 text-slate-950 font-bold'
                  : 'bg-[#0f1f1c] border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/20'
              }`}
            >
              {asset.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-slate-300 tabular-nums shrink-0">
          <span className={isOffline ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>
            {isOffline
              ? 'OFFLINE'
              : unrealStream?.connected
                ? 'UNREAL ENGINE · PIXEL STREAMING'
                : `FALLBACK THREE.JS · ${liveFps} FPS`}
          </span>
        </div>
      </div>

      {unrealStream?.connected ? (
        <iframe
          title="Unreal Engine Pixel Streaming"
          src={unrealStream.streamUrl}
          className={`w-full flex-1 border-0 bg-black ${compact ? 'min-h-[210px]' : 'min-h-[240px]'}`}
          allow="fullscreen; autoplay; clipboard-read; clipboard-write"
          allowFullScreen
        />
      ) : (
        <div
          ref={mountRef}
          className={`w-full flex-1 ${compact ? 'min-h-[210px]' : 'min-h-[240px]'}`}
        />
      )}

      {/* Bottom Compact Telemetry Strip */}
      <div className="relative z-10 px-3 py-2 bg-[#0e121a] border-t border-slate-800/90 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
        {selectedEntity ? (
          <>
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-emerald-400 font-bold shrink-0">
                [3D CEL: {selectedEntity.name}]
              </span>
              <span className="text-slate-300 truncate">{selectedEntity.sector}</span>
              {selectedEntity.ip && (
                <span className="text-cyan-300 shrink-0">{selectedEntity.ip}</span>
              )}
              <span className="text-slate-400 hidden sm:inline truncate">
                · {selectedEntity.details}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleFocusSelect('ALL')}
              className="text-slate-400 hover:text-white cursor-pointer shrink-0"
            >
              Odznacz
            </button>
          </>
        ) : (
          <>
            <span className="text-slate-400 leading-snug">
              {compact ? 'Three.js 3D' : 'Scena 3D Three.js'}: {vessels.length} jedn. · {deployedAssets.length}{' '}
              {compact
                ? '/root'
                : deployedAssets.length === 1
                  ? 'wdrożenie /root'
                  : deployedAssets.length > 1 && deployedAssets.length < 5
                    ? 'wdrożenia /root'
                    : 'wdrożeń /root'}
              {raidMirror?.enabled ? (
                <span className="text-amber-300">
                  {' '}· RAID-10 {raidMirror.primaryHostName} {raidMirror.syncHealthPct}%
                </span>
              ) : null}
            </span>
            <span className="text-sky-400 shrink-0 tabular-nums">
              Przeciągnij = Obrót · Scroll = Zoom
            </span>
          </>
        )}
      </div>
    </div>
  );
};
