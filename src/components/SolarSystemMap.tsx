import React, { useEffect, useRef, useState } from 'react';
import type {
  FleetVessel,
  LucyMission,
  SensorGridState,
  TacticalSensorObject,
} from '../types/systemState';

interface SolarSystemMapProps {
  vessels: FleetVessel[];
  missions: LucyMission[];
  sensorGrid?: SensorGridState;
  allDisconnected: boolean;
  onScanSensors?: () => void;
  isScanningSensors?: boolean;
}

interface PlanetNode {
  id: string;
  name: string;
  shortName: string;
  orbitRadiusRatio: number;
  angleDeg: number;
  radiusPx: number;
  color: string;
  glow: string;
  distanceAu: string;
  role: string;
  hasRing?: boolean;
  isLucyBase?: boolean;
}

const SOLAR_PLANETS: PlanetNode[] = [
  {
    id: 'mercury',
    name: 'Merkury',
    shortName: 'MERKURY',
    orbitRadiusRatio: 0.16,
    angleDeg: 34,
    radiusPx: 4.5,
    color: '#cbd5e1',
    glow: 'rgba(203, 213, 225, 0.35)',
    distanceAu: '0.39 AU',
    role: 'Strefa wewnętrzna · Śledzenie obiektów NEO (LIDAR)',
  },
  {
    id: 'venus',
    name: 'Wenus',
    shortName: 'WENUS',
    orbitRadiusRatio: 0.27,
    angleDeg: 158,
    radiusPx: 6,
    color: '#fbbf24',
    glow: 'rgba(251, 191, 36, 0.4)',
    distanceAu: '0.72 AU',
    role: 'Sektor Helios-Scout-02 · Skan IR i grawimetria wewnętrzna',
  },
  {
    id: 'earth',
    name: 'Ziemia · Orbita LEO',
    shortName: 'ZIEMIA',
    orbitRadiusRatio: 0.39,
    angleDeg: -10,
    radiusPx: 8.5,
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.65)',
    distanceAu: '1.00 AU',
    role: 'Główny węzeł okrętu Lucy_01 · Tunel Double-VPN (SSH+MCP) · vLLM API',
    isLucyBase: true,
  },
  {
    id: 'lagrange-l1',
    name: 'Punkt L1 (Ziemia–Słońce)',
    shortName: 'PUNKT L1',
    orbitRadiusRatio: 0.48,
    angleDeg: 196,
    radiusPx: 5.2,
    color: '#22d3ee',
    glow: 'rgba(34, 211, 238, 0.5)',
    distanceAu: '0.99 AU',
    role: 'Bastion Terra-Shield-04 · Tarcza planetarna i sonda SOHO-L1',
  },
  {
    id: 'mars',
    name: 'Mars',
    shortName: 'MARS',
    orbitRadiusRatio: 0.58,
    angleDeg: 28,
    radiusPx: 6.5,
    color: '#f97316',
    glow: 'rgba(249, 115, 22, 0.45)',
    distanceAu: '1.52 AU',
    role: 'Korytarz Mars-Logistyk-12 · Brama Pasa Planetoid i Fobos',
  },
  {
    id: 'jupiter',
    name: 'Jowisz · Europa',
    shortName: 'JOWISZ',
    orbitRadiusRatio: 0.72,
    angleDeg: -124,
    radiusPx: 11,
    color: '#f59e0b',
    glow: 'rgba(245, 158, 11, 0.42)',
    distanceAu: '5.20 AU',
    role: 'Przekaźnik Europa-Relay-07 · Nasłuch RF dalekiego zasięgu',
  },
  {
    id: 'saturn',
    name: 'Saturn · Tytan',
    shortName: 'SATURN',
    orbitRadiusRatio: 0.85,
    angleDeg: 78,
    radiusPx: 9.5,
    color: '#fde047',
    glow: 'rgba(253, 224, 71, 0.35)',
    distanceAu: '9.54 AU',
    role: 'Fregata Titan-Aegis-09 · Nadzór pierścieni i anomalii Enceladusa',
    hasRing: true,
  },
  {
    id: 'neptune',
    name: 'Neptun · Rubieże Sol',
    shortName: 'NEPTUN',
    orbitRadiusRatio: 0.96,
    angleDeg: -168,
    radiusPx: 7.5,
    color: '#60a5fa',
    glow: 'rgba(96, 165, 250, 0.42)',
    distanceAu: '30.06 AU',
    role: 'Jednostka Kuiper-Watch-11 · Wczesne ostrzeganie Pasa Kuipera',
  },
];

function resolveVesselPlanetId(vessel: FleetVessel): string {
  if (vessel.planetId) return vessel.planetId;
  const s = `${vessel.sector} ${vessel.callsign}`.toLowerCase();
  if (s.includes('l1') || s.includes('lagrange')) return 'lagrange-l1';
  if (s.includes('mars')) return 'mars';
  if (s.includes('jowisz') || s.includes('europa')) return 'jupiter';
  if (s.includes('wenus') || s.includes('helios')) return 'venus';
  if (s.includes('saturn') || s.includes('titan')) return 'saturn';
  if (s.includes('neptun') || s.includes('kuiper')) return 'neptune';
  return 'earth';
}

const BAND_LABEL: Record<string, string> = {
  RADAR_LIDAR: 'RADAR/LIDAR',
  SPEKTROMETR_IR: 'SPEKTROMETR IR',
  GRAWITOMETR_K: 'GRAWITOMETR',
  'NASŁUCH_RF_MCP': 'NASŁUCH RF/MCP',
};

export const SolarSystemMap: React.FC<SolarSystemMapProps> = ({
  vessels,
  missions,
  sensorGrid,
  allDisconnected,
  onScanSensors,
  isScanningSensors,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedPlanetId, setSelectedPlanetId] = useState<string>('earth');
  const [selectedVesselId, setSelectedVesselId] = useState<string | null>('vessel-lucy-01');
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);

  const [showSensorRings, setShowSensorRings] = useState(true);
  const [showSensorObjects, setShowSensorObjects] = useState(true);
  const [showSshMcpLinks, setShowSshMcpLinks] = useState(true);
  const [showAllObjectLabels, setShowAllObjectLabels] = useState(false);

  const sensorObjects = sensorGrid?.objects || [];
  const selectedPlanet =
    SOLAR_PLANETS.find((p) => p.id === selectedPlanetId) || SOLAR_PLANETS[2];
  const sectorVessels = vessels.filter((v) => resolveVesselPlanetId(v) === selectedPlanet.id);
  const sectorObjects = sensorObjects.filter((o) => o.planetId === selectedPlanet.id);
  const relatedMissions = missions.filter((m) => m.planetId === selectedPlanet.id);
  const focusedObject = sensorObjects.find((o) => o.id === selectedObjectId) || null;
  const focusedVessel = vessels.find((v) => v.id === selectedVesselId) || null;

  const handleSelectPlanet = (planetId: string) => {
    setSelectedPlanetId(planetId);
    setSelectedObjectId(null);
    const firstVessel = vessels.find((v) => resolveVesselPlanetId(v) === planetId);
    setSelectedVesselId(firstVessel?.id ?? null);
  };

  const handleSelectVessel = (vessel: FleetVessel) => {
    setSelectedVesselId(vessel.id);
    setSelectedObjectId(null);
    setSelectedPlanetId(resolveVesselPlanetId(vessel));
  };

  const handleSelectObject = (obj: TacticalSensorObject) => {
    setSelectedObjectId(obj.id);
    setSelectedVesselId(obj.detectedByVesselId);
    setSelectedPlanetId(obj.planetId);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let timerId: number | null = null;
    let stopped = false;
    let sweep = 0;

    const render = () => {
      sweep += allDisconnected ? 0 : 0.012;
      const w = canvas.width;
      const h = canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.51;
      const maxRx = Math.min(w * 0.43, h * 0.72);
      const maxRy = maxRx * 0.56;

      // Deep space Mass Effect tactical backdrop
      const bg = ctx.createRadialGradient(cx, cy, 14, cx, cy, maxRx * 1.45);
      bg.addColorStop(0, '#0c2340');
      bg.addColorStop(0.4, '#071428');
      bg.addColorStop(1, '#040811');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Azimuth tactical spokes
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.07)';
      ctx.lineWidth = 1;
      for (let deg = 0; deg < 360; deg += 30) {
        const rad = (deg * Math.PI) / 180;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(rad) * maxRx * 1.08, cy + Math.sin(rad) * maxRy * 1.08);
        ctx.stroke();
      }

      // Radar sweep
      if (!allDisconnected) {
        const sweepX = cx + Math.cos(sweep) * maxRx * 1.02;
        const sweepY = cy + Math.sin(sweep) * maxRy * 1.02;
        const sweepGrad = ctx.createLinearGradient(cx, cy, sweepX, sweepY);
        sweepGrad.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
        sweepGrad.addColorStop(1, 'rgba(56, 189, 248, 0.01)');
        ctx.strokeStyle = sweepGrad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(sweepX, sweepY);
        ctx.stroke();
      }

      // Sol star corona
      const sunGlow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 32);
      sunGlow.addColorStop(0, '#fff7ed');
      sunGlow.addColorStop(0.3, '#fbbf24');
      sunGlow.addColorStop(0.65, 'rgba(245, 158, 11, 0.2)');
      sunGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, 32, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();

      const planetCoords: Record<string, { x: number; y: number }> = {};

      // Draw orbits & planets
      SOLAR_PLANETS.forEach((planet) => {
        const rx = maxRx * planet.orbitRadiusRatio;
        const ry = maxRy * planet.orbitRadiusRatio;
        const isSelected = planet.id === selectedPlanetId;

        ctx.strokeStyle = isSelected
          ? 'rgba(56, 189, 248, 0.5)'
          : planet.isLucyBase
            ? 'rgba(56, 189, 248, 0.25)'
            : 'rgba(148, 163, 184, 0.14)';
        ctx.lineWidth = isSelected ? 1.5 : 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        const rad =
          (planet.angleDeg * Math.PI) / 180 +
          sweep * (0.018 / Math.max(0.28, planet.orbitRadiusRatio));
        const px = cx + Math.cos(rad) * rx;
        const py = cy + Math.sin(rad) * ry;
        planetCoords[planet.id] = { x: px, y: py };

        // Planet glow
        const pg = ctx.createRadialGradient(px, py, 1, px, py, planet.radiusPx * 2.5);
        pg.addColorStop(0, planet.glow);
        pg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(px, py, planet.radiusPx * 2.5, 0, Math.PI * 2);
        ctx.fill();

        if (planet.hasRing) {
          ctx.strokeStyle = 'rgba(252, 211, 77, 0.65)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(
            px,
            py,
            planet.radiusPx * 1.95,
            planet.radiusPx * 0.65,
            -0.35,
            0,
            Math.PI * 2
          );
          ctx.stroke();
        }

        ctx.fillStyle = planet.color;
        ctx.beginPath();
        ctx.arc(px, py, planet.radiusPx, 0, Math.PI * 2);
        ctx.fill();

        if (isSelected) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(px, py, planet.radiusPx + 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Subtle planet name directly beneath planet
        ctx.fillStyle = isSelected ? '#f8fafc' : 'rgba(148, 163, 184, 0.78)';
        ctx.font = isSelected
          ? 'bold 10px JetBrains Mono, monospace'
          : '9.5px JetBrains Mono, monospace';
        const pLabelW = ctx.measureText(planet.shortName).width;
        ctx.fillText(planet.shortName, px - pLabelW / 2, py + planet.radiusPx + 12);
      });

      const earthPos = planetCoords.earth || { x: cx, y: cy };

      // Compute exact coordinates of ALL fleet vessels first
      const vesselsByPlanet: Record<string, FleetVessel[]> = {};
      for (const vessel of vessels) {
        const pid = resolveVesselPlanetId(vessel);
        if (!vesselsByPlanet[pid]) vesselsByPlanet[pid] = [];
        vesselsByPlanet[pid].push(vessel);
      }

      const vesselCoords: Record<string, { x: number; y: number; vessel: FleetVessel }> = {};

      Object.entries(vesselsByPlanet).forEach(([pid, group]) => {
        const anchor = planetCoords[pid] || earthPos;
        const planetMeta = SOLAR_PLANETS.find((p) => p.id === pid);
        const pRadius = planetMeta?.radiusPx ?? 7;
        const outwardRad = Math.atan2(anchor.y - cy, anchor.x - cx);

        group.forEach((vessel, idx) => {
          const isLucy = vessel.id === 'vessel-lucy-01';
          const bob = allDisconnected ? 0 : Math.sin(sweep * 1.8 + idx * 1.7) * 0.05;
          let angle: number;
          let orbitDist: number;
          if (group.length === 1) {
            angle = outwardRad - 0.35 + bob;
            orbitDist = pRadius + 18;
          } else {
            // Earth sector: LUCY-01 upper-right, SOL-VANGUARD-01 lower-right cleanly spaced
            angle = idx === 0 ? -0.42 + bob : 0.62 + bob;
            orbitDist = pRadius + (idx === 0 ? 20 : 25);
          }
          const vx = anchor.x + Math.cos(angle) * orbitDist;
          const vy = anchor.y + Math.sin(angle) * (orbitDist * 0.88);
          vesselCoords[vessel.id] = { x: vx, y: vy, vessel };
        });
      });

      const lucyPos = vesselCoords['vessel-lucy-01'] || { x: earthPos.x, y: earthPos.y };

      // 1) Draw SSH + MCP Hybrid mesh links from LUCY-01 to ALL fleet vessels
      if (showSshMcpLinks && !allDisconnected) {
        ctx.save();
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.28)';
        ctx.lineWidth = 1.05;
        ctx.setLineDash([4, 5]);
        Object.values(vesselCoords).forEach(({ x, y, vessel }) => {
          if (vessel.id === 'vessel-lucy-01') return;
          ctx.beginPath();
          ctx.moveTo(lucyPos.x, lucyPos.y);
          ctx.lineTo(x, y);
          ctx.stroke();
        });
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 2) Draw translucent sensor coverage envelopes around EVERY active fleet vessel
      if (showSensorRings && !allDisconnected) {
        Object.values(vesselCoords).forEach(({ x, y, vessel }) => {
          const isFocused = vessel.id === selectedVesselId;
          const isLucy = vessel.id === 'vessel-lucy-01';
          const rangePx = Math.min(62, Math.max(30, (vessel.sensorRangeAu || 0.34) * 95));
          const pulse = (Math.sin(sweep * 2 + x * 0.02) + 1) * 0.5;
          ctx.save();
          ctx.fillStyle = isFocused
            ? 'rgba(56, 189, 248, 0.08)'
            : isLucy
              ? 'rgba(16, 185, 129, 0.07)'
              : 'rgba(56, 189, 248, 0.04)';
          ctx.beginPath();
          ctx.arc(x, y, rangePx, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = isFocused
            ? `rgba(56, 189, 248, ${0.35 + pulse * 0.2})`
            : isLucy
              ? 'rgba(52, 211, 153, 0.34)'
              : 'rgba(125, 211, 252, 0.2)';
          ctx.lineWidth = isFocused ? 1.2 : 0.8;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.arc(x, y, rangePx, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        });
      }

      // 3) Draw ALL in-range tactical sensor objects + sensor-lock tethers from their detecting fleet ship
      if (showSensorObjects) {
        sensorObjects.forEach((obj) => {
          const anchor = planetCoords[obj.planetId] || earthPos;
          const ox = anchor.x + Math.cos(obj.angleOffsetRad) * obj.orbitOffsetPx;
          const oy = anchor.y + Math.sin(obj.angleOffsetRad) * (obj.orbitOffsetPx * 0.82);
          const detector = vesselCoords[obj.detectedByVesselId];
          const isObjSelected = obj.id === selectedObjectId;
          const isInSelectedSector = obj.planetId === selectedPlanetId;

          // Dashed sensor-lock beam from detecting vessel to tracked object
          if (detector && !allDisconnected) {
            ctx.strokeStyle =
              obj.classification === 'MONITOROWANY'
                ? 'rgba(251, 191, 36, 0.45)'
                : 'rgba(34, 211, 238, 0.38)';
            ctx.lineWidth = isObjSelected ? 1.4 : 0.9;
            ctx.setLineDash([2, 3]);
            ctx.beginPath();
            ctx.moveTo(detector.x, detector.y);
            ctx.lineTo(ox, oy);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Distinct tactical symbol by classification
          const objColor = allDisconnected
            ? '#64748b'
            : obj.classification === 'MONITOROWANY'
              ? '#fbbf24'
              : obj.classification === 'PRZYJAZNY'
                ? '#22d3ee'
                : '#c084fc';

          ctx.fillStyle = objColor;
          ctx.strokeStyle = objColor;
          if (obj.classification === 'MONITOROWANY') {
            // Amber tactical triangle (NEO / asteroid / anomaly / deep signal)
            const r = isObjSelected ? 5.2 : 4.1;
            ctx.beginPath();
            ctx.moveTo(ox, oy - r);
            ctx.lineTo(ox + r * 0.92, oy + r * 0.8);
            ctx.lineTo(ox - r * 0.92, oy + r * 0.8);
            ctx.closePath();
            ctx.fill();
          } else if (obj.classification === 'PRZYJAZNY') {
            // Cyan tactical square (orbital station / lunar gateway / beacon / relay)
            const s = isObjSelected ? 4.2 : 3.2;
            ctx.fillRect(ox - s, oy - s, s * 2, s * 2);
          } else {
            // Violet hollow circle (neutral buoy / probe)
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(ox, oy, isObjSelected ? 4.5 : 3.5, 0, Math.PI * 2);
            ctx.stroke();
          }

          if (isObjSelected) {
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.arc(ox, oy, 9.5, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Render crisp compact object label when selected, in active sector, or when "Wszystkie etykiety" is on
          if (isObjSelected || isInSelectedSector || showAllObjectLabels) {
            ctx.font = isObjSelected
              ? 'bold 8.5px JetBrains Mono, monospace'
              : '8px JetBrains Mono, monospace';
            const tw = ctx.measureText(obj.callsign).width;
            const leftSide = ox < anchor.x - 1;
            const lx = leftSide ? ox - tw - 8 : ox + 8;
            const ly = oy + 2.5;
            ctx.fillStyle = 'rgba(4, 10, 22, 0.88)';
            ctx.fillRect(lx - 3, ly - 8, tw + 6, 11);
            ctx.strokeStyle =
              obj.classification === 'MONITOROWANY'
                ? 'rgba(251, 191, 36, 0.55)'
                : 'rgba(34, 211, 238, 0.45)';
            ctx.lineWidth = 0.7;
            ctx.strokeRect(lx - 3, ly - 8, tw + 6, 11);
            ctx.fillStyle = objColor;
            ctx.fillText(obj.callsign, lx, ly);
          }
        });
      }

      // 4) Draw ALL 8/8 fleet vessels & crisp callsign badges on top
      Object.values(vesselCoords).forEach(({ x: vx, y: vy, vessel }) => {
        const pid = resolveVesselPlanetId(vessel);
        const anchor = planetCoords[pid] || earthPos;
        const isLucy = vessel.id === 'vessel-lucy-01';
        const isFocused = vessel.id === selectedVesselId;

        const color =
          allDisconnected || vessel.status === 'ROZŁĄCZONY'
            ? '#f43f5e'
            : isLucy
              ? '#34d399'
              : isFocused
                ? '#38bdf8'
                : '#7dd3fc';

        // Ship diamond marker
        const size = isLucy || isFocused ? 5.2 : 4.1;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(vx, vy - size);
        ctx.lineTo(vx + size * 0.9, vy);
        ctx.lineTo(vx, vy + size);
        ctx.lineTo(vx - size * 0.9, vy);
        ctx.closePath();
        ctx.fill();

        if (isFocused) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(vx, vy, size + 4.5, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.font = isLucy || isFocused
          ? 'bold 9.5px JetBrains Mono, monospace'
          : '8.8px JetBrains Mono, monospace';
        const tag = isLucy ? 'LUCY-01 [SSH+MCP]' : vessel.callsign;
        const textW = ctx.measureText(tag).width;
        const placeLeft = vx < anchor.x - 1;
        const rawTx = placeLeft ? vx - textW - 9 : vx + 9;
        const tx = Math.max(8, Math.min(w - textW - 10, rawTx));
        const ty = Math.max(22, Math.min(h - 14, vy + 3));

        ctx.fillStyle = 'rgba(4, 10, 22, 0.88)';
        ctx.fillRect(tx - 4, ty - 9.5, textW + 8, 13);
        ctx.strokeStyle = isLucy
          ? 'rgba(52, 211, 153, 0.55)'
          : isFocused
            ? 'rgba(56, 189, 248, 0.65)'
            : 'rgba(125, 211, 252, 0.34)';
        ctx.lineWidth = 0.85;
        ctx.strokeRect(tx - 4, ty - 9.5, textW + 8, 13);

        ctx.fillStyle = isLucy ? '#6ee7b7' : isFocused ? '#f8fafc' : '#bae6fd';
        ctx.fillText(tag, tx, ty);
      });

      // Top-left & bottom tactical HUD strip
      ctx.fillStyle = 'rgba(56, 189, 248, 0.82)';
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.fillText('SEKTOR SOL · MAPA TAKTYCZNA FLOTY LUCY_01 I SENSORÓW SSH+MCP (v6.0.0)', 14, 20);

      ctx.fillStyle = allDisconnected ? 'rgba(244, 63, 94, 0.9)' : 'rgba(148, 163, 184, 0.9)';
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.fillText(
        allDisconnected
          ? 'ŁĄCZA SENSORÓW I FLOTY ROZŁĄCZONE (TRYB IZOLACJI)'
          : `FLOTA LUCY_01: ${vessels.length}/${vessels.length} JEDNOSTEK  ·  OBIEKTY W ZASIĘGU SENSORÓW: ${sensorObjects.length}  ·  SKAN SSH+MCP #${sensorGrid?.sweepCount ?? 1}`,
        14,
        h - 12
      );

      if (!stopped) {
        timerId = window.setTimeout(() => {
          if (!stopped) animId = requestAnimationFrame(render);
        }, 42);
      }
    };

    render();

    return () => {
      stopped = true;
      if (timerId !== null) window.clearTimeout(timerId);
      cancelAnimationFrame(animId);
    };
  }, [
    selectedPlanetId,
    selectedVesselId,
    selectedObjectId,
    allDisconnected,
    vessels,
    sensorObjects,
    sensorGrid?.sweepCount,
    showSensorRings,
    showSensorObjects,
    showSshMcpLinks,
    showAllObjectLabels,
  ]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Interactive Solar System Tactical Canvas + Controls */}
      <div className="lg:col-span-8 bg-[#070d18] border border-slate-800 rounded-xl overflow-hidden flex flex-col">
        {/* Tactical Sensor Layers & SSH+MCP Sweep Toolbar */}
        <div className="px-4 py-2.5 bg-[#0c1424] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowSensorRings((v) => !v)}
              className={`px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                showSensorRings
                  ? 'bg-sky-500/20 border-sky-400/60 text-sky-300 font-semibold'
                  : 'bg-[#121a2a] border-slate-700 text-slate-400'
              }`}
            >
              Zasięg sensorów
            </button>
            <button
              type="button"
              onClick={() => setShowSensorObjects((v) => !v)}
              className={`px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                showSensorObjects
                  ? 'bg-amber-500/15 border-amber-400/60 text-amber-300 font-semibold'
                  : 'bg-[#121a2a] border-slate-700 text-slate-400'
              }`}
            >
              Obiekty w zasięgu ({sensorObjects.length})
            </button>
            <button
              type="button"
              onClick={() => setShowSshMcpLinks((v) => !v)}
              className={`px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                showSshMcpLinks
                  ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300 font-semibold'
                  : 'bg-[#121a2a] border-slate-700 text-slate-400'
              }`}
            >
              Most SSH+MCP
            </button>
            <button
              type="button"
              onClick={() => setShowAllObjectLabels((v) => !v)}
              className={`px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                showAllObjectLabels
                  ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200 font-semibold'
                  : 'bg-[#121a2a] border-slate-700 text-slate-400'
              }`}
            >
              Etykiety obiektów
            </button>
          </div>
          {onScanSensors && (
            <button
              type="button"
              disabled={isScanningSensors || allDisconnected}
              onClick={onScanSensors}
              className="px-3 py-1 rounded bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              {isScanningSensors ? 'Skanowanie...' : 'Skanuj sensory SSH+MCP'}
            </button>
          )}
        </div>

        <canvas
          ref={canvasRef}
          width={960}
          height={510}
          data-testid="solar-system-map-canvas"
          className="w-full h-[380px] sm:h-[420px] block"
        />

        {/* Planet, Full 8-Unit Fleet, and 10 In-Range Sensor Object Quick-Lock Bars */}
        <div className="px-4 py-3 bg-[#0c1322] border-t border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono text-slate-400 mr-1">Sektory:</span>
            {SOLAR_PLANETS.map((planet) => (
              <button
                key={planet.id}
                type="button"
                onClick={() => handleSelectPlanet(planet.id)}
                className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors cursor-pointer ${
                  selectedPlanetId === planet.id
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'bg-[#141d31] text-slate-300 hover:bg-[#1c2842] border border-slate-800'
                }`}
              >
                {planet.name.split(' · ')[0]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
            <span className="text-[11px] font-mono text-emerald-400 mr-1">
              Cała flota Lucy_01 ({vessels.length}/{vessels.length}):
            </span>
            {vessels.map((vessel) => {
              const isSelectedShip = selectedVesselId === vessel.id && !selectedObjectId;
              return (
                <button
                  key={vessel.id}
                  type="button"
                  onClick={() => handleSelectVessel(vessel)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors cursor-pointer border ${
                    isSelectedShip
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400 font-semibold'
                      : 'bg-[#101829] text-slate-300 hover:text-cyan-300 border-slate-800'
                  }`}
                >
                  {vessel.callsign}
                </button>
              );
            })}
          </div>

          {sensorObjects.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
              <span className="text-[11px] font-mono text-amber-300 mr-1">
                Obiekty w zasięgu sensorów SSH+MCP ({sensorObjects.length}):
              </span>
              {sensorObjects.map((obj) => {
                const isSelectedObj = selectedObjectId === obj.id;
                return (
                  <button
                    key={obj.id}
                    type="button"
                    onClick={() => handleSelectObject(obj)}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors cursor-pointer border ${
                      isSelectedObj
                        ? 'bg-amber-500/25 text-amber-200 border-amber-400 font-semibold'
                        : obj.classification === 'MONITOROWANY'
                          ? 'bg-[#171825] text-amber-300/90 hover:border-amber-400/60 border-amber-500/25'
                          : 'bg-[#101a28] text-cyan-300/90 hover:border-cyan-400/60 border-cyan-500/20'
                    }`}
                  >
                    {obj.callsign}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right-Hand Sector & SSH+MCP Sensor Telemetry Inspector */}
      <div className="lg:col-span-4 bg-[#0b1220] border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3.5">
        <div className="space-y-3">
          <div className="flex items-center justify-between font-mono text-[11px]">
            <span className="text-sky-400 font-semibold">TELEMETRIA SENSORÓW SSH+MCP</span>
            <span className="text-slate-400 tabular-nums">{selectedPlanet.distanceAu}</span>
          </div>

          <div>
            <h3 className="text-base font-bold text-slate-100">{selectedPlanet.name}</h3>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{selectedPlanet.role}</p>
          </div>

          {/* SSH+MCP Live Sensor Bus Summary */}
          <div className="p-2.5 rounded-lg bg-[#0f192b] border border-emerald-500/30 font-mono text-[11px] space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-400">Magistrala sensorów</span>
              <span className={allDisconnected ? 'text-rose-400 font-semibold' : 'text-emerald-400 font-semibold'}>
                {allDisconnected ? 'ROZŁĄCZONA' : `SSH+MCP · SKAN #${sensorGrid?.sweepCount ?? 1}`}
              </span>
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              {sensorGrid?.sshSensorChannel || 'ssh://root@lucy-01.leo.orbital:22/sensor-bus'}
            </div>
            <div className="text-[10px] text-cyan-300/90">
              Pasma: {(sensorGrid?.activeBands || []).map((b) => BAND_LABEL[b] || b).join(' · ')}
            </div>
          </div>

          {/* Focused Sensor Object Card (when an object is selected) */}
          {focusedObject && (
            <div className="p-3 rounded-lg bg-[#161a29] border border-amber-400/50 space-y-1.5 font-mono text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-amber-300 font-bold">{focusedObject.callsign}</span>
                <span className="text-cyan-300">{focusedObject.classification}</span>
              </div>
              <div className="text-xs font-sans font-semibold text-slate-100">{focusedObject.name}</div>
              <p className="text-[11px] font-sans text-slate-300 leading-relaxed">
                {focusedObject.telemetryNote}
              </p>
              <div className="grid grid-cols-2 gap-1 pt-1.5 border-t border-slate-800 text-[10px] text-slate-400 tabular-nums">
                <span>Wykrył: <strong className="text-emerald-300">{focusedObject.detectedByCallsign}</strong></span>
                <span>Pasmo: <strong className="text-sky-300">{BAND_LABEL[focusedObject.sensorBand]}</strong></span>
                <span>Dystans: <strong className="text-slate-100">{focusedObject.distanceAu} AU</strong></span>
                <span>Sygnał: <strong className="text-emerald-400">{focusedObject.signalStrengthPct}%</strong></span>
              </div>
            </div>
          )}

          {/* Focused Vessel Sensor & SSH+MCP Specs (when a ship is selected and no object override) */}
          {!focusedObject && focusedVessel && (
            <div className="p-2.5 rounded-lg bg-[#101a2d] border border-sky-500/35 font-mono text-[11px] space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span className="text-sky-300 font-bold">{focusedVessel.callsign}</span>
                <span className="text-emerald-400">Zasięg: {focusedVessel.sensorRangeAu} AU</span>
              </div>
              <div className="text-[10px] text-slate-300">
                Sensory: {(focusedVessel.activeSensorBands || []).map((b) => BAND_LABEL[b] || b).join(' · ')}
              </div>
              {focusedVessel.sshMcpLink && (
                <div className="pt-1 mt-1 border-t border-slate-800 space-y-0.5 text-[10px]">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Hybryda SSH+MCP</span>
                    <span
                      className={
                        focusedVessel.sshMcpLink.status === 'CONNECTED_SSH_MCP' && !allDisconnected
                          ? 'text-emerald-400 font-semibold'
                          : 'text-rose-400 font-semibold'
                      }
                    >
                      {focusedVessel.sshMcpLink.status === 'CONNECTED_SSH_MCP' && !allDisconnected
                        ? `POŁĄCZONY · ${focusedVessel.sshMcpLink.latencyMs} ms`
                        : 'ROZŁĄCZONY'}
                    </span>
                  </div>
                  <div className="text-cyan-300/90 truncate">{focusedVessel.sshMcpLink.sshEndpoint}</div>
                  <div className="text-slate-400 truncate">{focusedVessel.sshMcpLink.mcpEndpoint}</div>
                  {focusedVessel.autonomousAgent && (
                    <div className="flex justify-between pt-1 border-t border-slate-800/70">
                      <span className="text-slate-400">Agent autonomiczny</span>
                      <span
                        className={
                          focusedVessel.autonomousAgent.status === 'AUTONOMOUS_ACTIVE' && !allDisconnected
                            ? 'text-emerald-300 font-semibold'
                            : 'text-amber-400 font-semibold'
                        }
                      >
                        {focusedVessel.autonomousAgent.status === 'AUTONOMOUS_ACTIVE' && !allDisconnected
                          ? `AKTYWNY · cykl #${focusedVessel.autonomousAgent.cycleCount}`
                          : focusedVessel.autonomousAgent.status === 'PAUSED'
                            ? 'WSTRZYMANY'
                            : 'OFFLINE'}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Sector Fleet Units & In-Range Sensor Objects */}
          <div className="space-y-1.5 font-mono text-xs border-y border-slate-800 py-2.5">
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Flota w sektorze ({sectorVessels.length})</span>
              <span className="text-sky-300 font-semibold text-right">
                {sectorVessels.length > 0 ? sectorVessels.map((v) => v.callsign).join(', ') : 'Zasięg zewnętrzny'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Obiekty w sektorze ({sectorObjects.length})</span>
              <span className="text-amber-300 font-semibold text-right">
                {sectorObjects.length > 0 ? sectorObjects.map((o) => o.callsign).join(', ') : 'Czysty sektor'}
              </span>
            </div>
          </div>

          {/* Clickable Sector Sensor Contacts List */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-200">
              Obiekty wykryte w tym sektorze ({sectorObjects.length})
            </div>
            {sectorObjects.length === 0 ? (
              <div className="text-xs text-slate-400 font-mono bg-[#11192a] border border-slate-800 rounded-lg p-2.5">
                Brak kontaktów w bezpośrednim sektorze — wybierz obiekt na pasku poniżej mapy.
              </div>
            ) : (
              <div className="space-y-1.5">
                {sectorObjects.map((obj) => (
                  <button
                    key={obj.id}
                    type="button"
                    onClick={() => handleSelectObject(obj)}
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                      selectedObjectId === obj.id
                        ? 'bg-[#172136] border-amber-400/60'
                        : 'bg-[#11192a] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="text-amber-300 font-semibold">{obj.callsign}</span>
                      <span className="text-emerald-400 tabular-nums">
                        {obj.distanceAu} AU · {obj.signalStrengthPct}%
                      </span>
                    </div>
                    <div className="text-xs text-slate-200 mt-0.5">{obj.name}</div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                      Sensor: {BAND_LABEL[obj.sensorBand]} ({obj.detectedByCallsign})
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {relatedMissions.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-xs font-semibold text-slate-300">
                Misje sektora ({relatedMissions.length})
              </div>
              {relatedMissions.slice(0, 2).map((mission) => (
                <div
                  key={mission.id}
                  className="p-2.5 rounded-lg bg-[#101828] border border-slate-800/90 space-y-0.5"
                >
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="text-sky-400 font-semibold">{mission.code}</span>
                    <span className="text-emerald-400 tabular-nums">{mission.progressPct}%</span>
                  </div>
                  <div className="text-xs font-medium text-slate-200">{mission.title}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="text-[11px] font-mono text-slate-400 pt-2 border-t border-slate-800">
          Łącze sensorowe: Sol ↔ {selectedPlanet.shortName} (SSH+MCP Lucy_01)
        </div>
      </div>
    </div>
  );
};
