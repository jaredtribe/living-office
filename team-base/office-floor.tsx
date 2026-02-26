'use client';

import { useMemo, useState, useRef, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import './office.css';

/* ------------------------------------------------------------------ */
/* Types                                                                */
/* ------------------------------------------------------------------ */
interface InstanceData {
  id: string;
  status: string;
  createdAt: string;
}

interface OfficeFloorProps {
  instances: InstanceData[];
  phoneNumber: string;
}

interface DeskLayout extends InstanceData {
  index: number;
  x: number;
  y: number;
}

/* ------------------------------------------------------------------ */
/* Employee names                                                       */
/* ------------------------------------------------------------------ */
const EMPLOYEE_NAMES = [
  'Samantha', 'Theodore', 'Ada', 'Grace', 'Atlas',
  'Nova', 'Iris', 'Felix', 'Luna', 'Oscar',
  'Maya', 'Leo', 'Aria', 'Sage', 'River',
  'Quinn', 'Ember', 'Jasper', 'Cleo', 'Orion',
  'Zara', 'Kai', 'Wren', 'Juno', 'Milo',
  'Lyra', 'Ezra', 'Nora', 'Hugo', 'Ivy',
];

function getEmployeeName(index: number): string {
  return EMPLOYEE_NAMES[index % EMPLOYEE_NAMES.length];
}

/* ------------------------------------------------------------------ */
/* Layout constants                                                     */
/* ------------------------------------------------------------------ */
const DESK_W = 110;
const DESK_SURFACE_H = 52;
const CHAIR_R = 9;
const LABEL_H = 20;
const DESK_CELL_H = DESK_SURFACE_H + CHAIR_R * 2 + LABEL_H + 16;
const DESK_CELL_W = DESK_W + 10; // collision box slightly wider than desk

const CEO_W = 210;
const CEO_H = 160;

const FLOOR_PAD = 80;
const WALL_INSET = 6; // wall offset from FLOOR_PAD
const EXTRA_MARGIN = 80; // extra space around content inside walls
const COL_GAP = 60;
const ROW_GAP = 70;
const CEO_DESK_GAP = 50;

/* ------------------------------------------------------------------ */
/* Compute grid layout                                                  */
/* ------------------------------------------------------------------ */
function computeLayout(instances: InstanceData[]) {
  const allItems = instances.length + 1;
  const cols = Math.max(3, Math.ceil(Math.sqrt(allItems * 2)));
  const deskRows = Math.ceil(allItems / cols);

  const ceoX = FLOOR_PAD;
  const ceoY = FLOOR_PAD;

  const desksStartX = ceoX + CEO_W + CEO_DESK_GAP;
  const desksStartY = FLOOR_PAD;
  const deskRowW = cols * DESK_W + (cols - 1) * COL_GAP;

  const desks: DeskLayout[] = instances.map((inst, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    return {
      ...inst,
      index: i,
      x: desksStartX + col * (DESK_W + COL_GAP),
      y: desksStartY + row * (DESK_CELL_H + ROW_GAP),
    };
  });

  const hireCol = instances.length % cols;
  const hireRow = Math.floor(instances.length / cols);
  const hire = {
    x: desksStartX + hireCol * (DESK_W + COL_GAP),
    y: desksStartY + hireRow * (DESK_CELL_H + ROW_GAP),
  };

  const deskAreaRight = desksStartX + deskRowW;
  const ceoAreaRight = ceoX + CEO_W;
  const floorW = Math.max(deskAreaRight, ceoAreaRight) + FLOOR_PAD + EXTRA_MARGIN;

  const deskAreaBottom = desksStartY + deskRows * (DESK_CELL_H + ROW_GAP) - ROW_GAP;
  const ceoAreaBottom = ceoY + CEO_H + 50;
  const floorH = Math.max(deskAreaBottom, ceoAreaBottom) + FLOOR_PAD + EXTRA_MARGIN;

  return { ceoX, ceoY, desks, hire, floorW, floorH };
}

/* ------------------------------------------------------------------ */
/* Collision detection                                                  */
/* ------------------------------------------------------------------ */
function boxesOverlap(
  ax: number, ay: number, aw: number, ah: number,
  bx: number, by: number, bw: number, bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function wouldOverlap(
  id: string,
  newX: number,
  newY: number,
  positions: Record<string, { x: number; y: number }>,
  desks: DeskLayout[],
  hire: { x: number; y: number },
  ceoX: number,
  ceoY: number,
): boolean {
  // Check against CEO office
  if (boxesOverlap(newX, newY, DESK_CELL_W, DESK_CELL_H, ceoX, ceoY, CEO_W, CEO_H + 50)) {
    return true;
  }

  // Check against hire desk
  if (boxesOverlap(newX, newY, DESK_CELL_W, DESK_CELL_H, hire.x, hire.y, DESK_CELL_W, DESK_CELL_H)) {
    return true;
  }

  // Check against other employee desks
  for (const desk of desks) {
    if (desk.id === id) continue;
    const pos = positions[desk.id] || { x: desk.x, y: desk.y };
    if (boxesOverlap(newX, newY, DESK_CELL_W, DESK_CELL_H, pos.x, pos.y, DESK_CELL_W, DESK_CELL_H)) {
      return true;
    }
  }

  return false;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

/** Round to 4 decimal places — prevents hydration mismatch from FP precision diffs between Node.js and browser */
const r = (n: number) => Math.round(n * 10000) / 10000;

/* ------------------------------------------------------------------ */
/* SVG Sub-components                                                   */
/* ------------------------------------------------------------------ */

function SvgDefs() {
  return (
    <defs>
      <filter id="desk-hover-glow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#c65a43" floodOpacity="0.35" />
      </filter>
      <filter id="desk-drag-glow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="2" stdDeviation="6" floodColor="#2d2520" floodOpacity="0.25" />
      </filter>
      <filter id="monitor-glow-green" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="0" dy="0" stdDeviation="3" floodColor="#4ade80" floodOpacity="0.5" />
      </filter>
      <filter id="monitor-glow-amber" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="0" dy="0" stdDeviation="3" floodColor="#f59e0b" floodOpacity="0.4" />
      </filter>
      <radialGradient id="plant-pot-gradient" cx="50%" cy="30%">
        <stop offset="0%" stopColor="#c4a882" />
        <stop offset="100%" stopColor="#a88a65" />
      </radialGradient>
      <radialGradient id="table-gradient" cx="45%" cy="40%">
        <stop offset="0%" stopColor="#d8c4a8" />
        <stop offset="60%" stopColor="#c4a882" />
        <stop offset="100%" stopColor="#b89a72" />
      </radialGradient>
    </defs>
  );
}

/* Potted plant — pot with stem and leaves that sway */
function PottedPlant({ cx, cy, scale = 1 }: { cx: number; cy: number; scale?: number }) {
  const s = scale;
  return (
    <g transform={`translate(${cx}, ${cy})`}>
      {/* Pot */}
      <path d={`M${-5*s},${0} L${-6*s},${8*s} Q${-6*s},${10*s} ${-4*s},${10*s} L${4*s},${10*s} Q${6*s},${10*s} ${6*s},${8*s} L${5*s},${0} Z`} fill="url(#plant-pot-gradient)" stroke="#a88a65" strokeWidth={0.8} />
      <ellipse cx={0} cy={-1*s} rx={6*s} ry={2*s} fill="#6b5d3a" />
      {/* Stem */}
      <line x1={0} y1={-1*s} x2={0} y2={-12*s} stroke="#5a8a4b" strokeWidth={1.5*s} strokeLinecap="round" />
      {/* Leaves — each sways gently */}
      <ellipse cx={-6*s} cy={-10*s} rx={5*s} ry={2.5*s} fill="#6aaa5b" stroke="#4a8a3b" strokeWidth={0.5} transform={`rotate(-30, ${-6*s}, ${-10*s})`}>
        <animateTransform attributeName="transform" type="rotate" values="-30 ${-6*s} ${-10*s};-26 ${-6*s} ${-10*s};-30 ${-6*s} ${-10*s}" dur="4s" repeatCount="indefinite" />
      </ellipse>
      <ellipse cx={5*s} cy={-11*s} rx={5*s} ry={2.2*s} fill="#7aaa6b" stroke="#4a8a3b" strokeWidth={0.5} transform={`rotate(25, ${5*s}, ${-11*s})`}>
        <animateTransform attributeName="transform" type="rotate" values="25 ${5*s} ${-11*s};29 ${5*s} ${-11*s};25 ${5*s} ${-11*s}" dur="3.5s" repeatCount="indefinite" />
      </ellipse>
      <ellipse cx={-2*s} cy={-14*s} rx={4*s} ry={2*s} fill="#5a9a4b" stroke="#3a7a2b" strokeWidth={0.5} transform={`rotate(-10, ${-2*s}, ${-14*s})`}>
        <animateTransform attributeName="transform" type="rotate" values="-10 ${-2*s} ${-14*s};-6 ${-2*s} ${-14*s};-10 ${-2*s} ${-14*s}" dur="5s" repeatCount="indefinite" />
      </ellipse>
      <ellipse cx={3*s} cy={-15*s} rx={3.5*s} ry={1.8*s} fill="#6aaa5b" stroke="#4a8a3b" strokeWidth={0.5} transform={`rotate(15, ${3*s}, ${-15*s})`}>
        <animateTransform attributeName="transform" type="rotate" values="15 ${3*s} ${-15*s};19 ${3*s} ${-15*s};15 ${3*s} ${-15*s}" dur="4.5s" repeatCount="indefinite" />
      </ellipse>
    </g>
  );
}

/* Meeting area — round table with evenly-spaced chairs */
function MeetingArea({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g transform={`translate(${cx}, ${cy})`}>
      {/* Table shadow */}
      <ellipse cx={2} cy={3} rx={24} ry={24} fill="rgba(45,37,32,0.08)" />
      {/* Table */}
      <circle cx={0} cy={0} r={22} fill="url(#table-gradient)" stroke="#a88a65" strokeWidth={1.5} />
      <circle cx={0} cy={0} r={15} fill="none" stroke="rgba(168,138,101,0.3)" strokeWidth={0.5} />
      {/* Coffee cups on table */}
      <circle cx={-6} cy={-5} r={2.5} fill="#F2E8E3" stroke="#d4ccc6" strokeWidth={0.5} />
      <circle cx={8} cy={3} r={2.5} fill="#F2E8E3" stroke="#d4ccc6" strokeWidth={0.5} />
      {/* Chairs — evenly spaced around table */}
      {[0, 72, 144, 216, 288].map((angle) => {
        const rad = (angle * Math.PI) / 180;
        const chairX = r(Math.cos(rad) * 34);
        const chairY = r(Math.sin(rad) * 34);
        const backR = 10;
        const spread = 1.0;
        const x1 = r(chairX + Math.cos(rad - spread) * backR);
        const y1 = r(chairY + Math.sin(rad - spread) * backR);
        const x2 = r(chairX + Math.cos(rad + spread) * backR);
        const y2 = r(chairY + Math.sin(rad + spread) * backR);
        return (
          <g key={angle}>
            <circle cx={chairX} cy={chairY} r={7} fill="#5a4f46" stroke="#4a3f38" strokeWidth={1.5} />
            <path
              d={`M${x1},${y1} A${backR},${backR} 0 0,1 ${x2},${y2}`}
              fill="none" stroke="#4a3f38" strokeWidth={2} strokeLinecap="round"
            />
          </g>
        );
      })}
      {/* Label */}
      <text x={0} y={52} textAnchor="middle" fontFamily="DM Sans, sans-serif" fontSize={7} fill="#9b8a82" letterSpacing="0.08em">MEETING</text>
    </g>
  );
}

function CeoOffice({ x, y, phoneNumber, empCount }: { x: number; y: number; phoneNumber: string; empCount: number }) {
  const cx = x + CEO_W / 2;
  return (
    <g>
      <rect x={x} y={y} width={CEO_W} height={CEO_H} rx={4} fill="#ded0c6" />
      <line x1={x} y1={y} x2={x + CEO_W} y2={y} stroke="rgba(198,90,67,0.25)" strokeWidth={2.5} />
      <line x1={x} y1={y} x2={x} y2={y + CEO_H} stroke="rgba(198,90,67,0.25)" strokeWidth={2.5} />
      <line x1={x + CEO_W} y1={y} x2={x + CEO_W} y2={y + CEO_H} stroke="rgba(198,90,67,0.25)" strokeWidth={2.5} />
      <rect x={cx - 18} y={y + CEO_H - 1} width={36} height={3} fill="#e8ddd5" />

      <rect x={cx - 60} y={y + 28} width={120} height={52} rx={3} fill="#c4a882" stroke="#a88a65" strokeWidth={1.5} />
      {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110].map(offset => (
        <line key={offset} x1={cx - 60 + offset} y1={y + 29} x2={cx - 60 + offset} y2={y + 79} stroke="rgba(139,111,94,0.08)" strokeWidth={1} />
      ))}

      <rect x={cx - 24} y={y + 34} width={48} height={18} rx={2} fill="#1a3a1a" filter="url(#monitor-glow-green)" />
      <rect x={cx - 22} y={y + 36} width={44} height={14} rx={1} fill="none" stroke="#4ade80" strokeWidth={0.5}>
        <animate attributeName="opacity" values="0.5;0.2;0.5" dur="1.5s" repeatCount="indefinite" />
      </rect>

      <rect x={cx - 20} y={y + 65} width={40} height={11} rx={1.5} fill="#d4ccc6" stroke="#bbb4ad" strokeWidth={0.5} />
      <circle cx={cx + 36} cy={y + 38} r={4} fill="#8b6f5e" stroke="#6b5d54" strokeWidth={1.5} />

      <rect x={x + 10} y={y + 12} width={18} height={4} rx={1} fill="#c65a43" opacity={0.65} />
      <rect x={x + 10} y={y + 18} width={18} height={4} rx={1} fill="#b69972" opacity={0.65} />
      <rect x={x + 10} y={y + 24} width={18} height={4} rx={1} fill="#8b6f5e" opacity={0.65} />
      <rect x={x + 10} y={y + 30} width={18} height={4} rx={1} fill="#5a8a4b" opacity={0.65} />

      <PottedPlant cx={x + CEO_W - 22} cy={y + CEO_H - 14} scale={0.9} />
      <circle cx={cx} cy={y + CEO_H - 22} r={9} fill="#5a4f46" stroke="#4a3f38" strokeWidth={2} />

      <text x={cx} y={y + CEO_H + 16} textAnchor="middle" fontFamily="DM Sans, sans-serif" fontSize={9} fontWeight={600} letterSpacing="0.2em" fill="#c65a43">CEO</text>
      <text x={cx} y={y + CEO_H + 28} textAnchor="middle" fontFamily="DM Mono, monospace" fontSize={8} fill="#6b5d54" letterSpacing="0.03em">{phoneNumber}</text>
      <text x={cx} y={y + CEO_H + 39} textAnchor="middle" fontFamily="DM Sans, sans-serif" fontSize={8} fontWeight={300} fill="#6b5d54" letterSpacing="0.04em">{empCount} employee{empCount !== 1 ? 's' : ''}</text>
    </g>
  );
}

function EmployeeDesk({
  x, y, name, desk, isDragging, isHovered,
  onMouseEnter, onMouseLeave, onMouseDown,
}: {
  x: number;
  y: number;
  name: string;
  desk: DeskLayout;
  isDragging: boolean;
  isHovered: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onMouseDown: (e: React.MouseEvent) => void;
}) {
  const isRunning = desk.status === 'running';
  const isStarting = desk.status === 'starting';
  const cx = x + DESK_W / 2;
  const chairY = y + DESK_SURFACE_H + CHAIR_R + 3;
  const labelY = chairY + CHAIR_R + 14;
  const glowFilter = isDragging ? 'url(#desk-drag-glow)' : isHovered ? 'url(#desk-hover-glow)' : undefined;

  return (
    <g
      className={`employee-desk ${isDragging ? 'employee-desk-dragging' : ''}`}
      data-desk-id={desk.id}
      style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
      filter={glowFilter}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onMouseDown={onMouseDown}
    >
      {/* Desk surface */}
      <rect x={x} y={y} width={DESK_W} height={DESK_SURFACE_H} rx={3} fill="#c4a882" stroke="#a88a65" strokeWidth={1.5} />
      {[0, 8, 16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96, 104].map(offset => (
        <line key={offset} x1={x + offset} y1={y + 1} x2={x + offset} y2={y + DESK_SURFACE_H - 1} stroke="rgba(139,111,94,0.07)" strokeWidth={1} />
      ))}

      {/* Monitor — screen color shows status */}
      <rect
        x={cx - 18} y={y + 6} width={36} height={14} rx={2}
        fill={isRunning ? '#0f2b0f' : isStarting ? '#2b1f05' : '#1a1816'}
        filter={isRunning ? 'url(#monitor-glow-green)' : isStarting ? 'url(#monitor-glow-amber)' : undefined}
      />
      {isRunning && (
        <>
          {/* Active screen — green content lines */}
          <rect x={cx - 14} y={y + 9} width={20} height={1.5} rx={0.5} fill="#4ade80" opacity={0.7} />
          <rect x={cx - 14} y={y + 12.5} width={14} height={1.5} rx={0.5} fill="#4ade80" opacity={0.5} />
          <rect x={cx - 14} y={y + 16} width={18} height={1.5} rx={0.5} fill="#4ade80" opacity={0.35} />
          {/* Cursor blink */}
          <rect x={cx + 5} y={y + 16} width={1.5} height={1.5} fill="#4ade80">
            <animate attributeName="opacity" values="1;0;1" dur="1s" repeatCount="indefinite" />
          </rect>
          {/* Screen glow pulse */}
          <rect x={cx - 16} y={y + 8} width={32} height={10} rx={1} fill="none" stroke="#4ade80" strokeWidth={0.4}>
            <animate attributeName="opacity" values="0.4;0.15;0.4" dur="2s" repeatCount="indefinite" />
          </rect>
        </>
      )}
      {isStarting && (
        <>
          {/* Loading screen — amber spinner dots */}
          <circle cx={cx - 6} cy={y + 13} r={1.2} fill="#f59e0b">
            <animate attributeName="opacity" values="1;0.2;1" dur="1.2s" begin="0s" repeatCount="indefinite" />
          </circle>
          <circle cx={cx} cy={y + 13} r={1.2} fill="#f59e0b">
            <animate attributeName="opacity" values="1;0.2;1" dur="1.2s" begin="0.3s" repeatCount="indefinite" />
          </circle>
          <circle cx={cx + 6} cy={y + 13} r={1.2} fill="#f59e0b">
            <animate attributeName="opacity" values="1;0.2;1" dur="1.2s" begin="0.6s" repeatCount="indefinite" />
          </circle>
          <rect x={cx - 16} y={y + 8} width={32} height={10} rx={1} fill="none" stroke="#f59e0b" strokeWidth={0.4}>
            <animate attributeName="opacity" values="0.3;0.1;0.3" dur="2s" repeatCount="indefinite" />
          </rect>
        </>
      )}
      {!isRunning && !isStarting && (
        /* Off screen — just dark, no glow */
        <rect x={cx - 16} y={y + 8} width={32} height={10} rx={1} fill="none" stroke="rgba(155,138,130,0.15)" strokeWidth={0.3} />
      )}

      <rect x={cx - 15} y={y + DESK_SURFACE_H - 16} width={30} height={8} rx={1.5} fill="#d4ccc6" stroke="#bbb4ad" strokeWidth={0.5} />
      <rect x={x + DESK_W - 22} y={y + DESK_SURFACE_H - 18} width={6} height={9} rx={3} fill="#d4ccc6" stroke="#bbb4ad" strokeWidth={0.5} />

      {/* Chair */}
      <circle cx={cx} cy={chairY} r={CHAIR_R} fill="#5a4f46" stroke="#4a3f38" strokeWidth={2} />

      {/* Name — centered under desk */}
      <text x={cx} y={labelY + 3.5} fontFamily="DM Sans, sans-serif" fontSize={9} fontWeight={400} letterSpacing="0.04em" fill="#2d2520" textAnchor="middle">
        {name}
      </text>
    </g>
  );
}

function HireGhostDesk({ x, y, onClick }: { x: number; y: number; onClick: () => void }) {
  const cx = x + DESK_W / 2;
  const chairY = y + DESK_SURFACE_H + CHAIR_R + 3;
  const labelY = chairY + CHAIR_R + 14;

  return (
    <g className="hire-desk-group" style={{ cursor: 'pointer' }} onClick={onClick}>
      <rect x={x} y={y} width={DESK_W} height={DESK_SURFACE_H} rx={3} fill="rgba(198,90,67,0.04)" stroke="rgba(198,90,67,0.35)" strokeWidth={2} strokeDasharray="6 4" />
      <rect x={cx - 18} y={y + 8} width={36} height={14} rx={2} fill="none" stroke="rgba(198,90,67,0.25)" strokeWidth={1.5} strokeDasharray="4 3" />
      <rect x={cx - 15} y={y + DESK_SURFACE_H - 16} width={30} height={8} rx={1.5} fill="none" stroke="rgba(198,90,67,0.2)" strokeWidth={1.5} strokeDasharray="4 3" />
      <circle cx={cx} cy={chairY} r={CHAIR_R} fill="none" stroke="rgba(198,90,67,0.25)" strokeWidth={2} strokeDasharray="4 3" />
      <text x={cx} y={labelY + 2} textAnchor="middle" fontFamily="DM Sans, sans-serif" fontSize={20} fontWeight={300} fill="#c65a43">+</text>
      <text x={cx} y={labelY + 16} textAnchor="middle" fontFamily="DM Sans, sans-serif" fontSize={10} fontWeight={500} letterSpacing="0.14em" fill="#c65a43">HIRE</text>
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Main Component                                                       */
/* ------------------------------------------------------------------ */
export function OfficeFloor({ instances, phoneNumber }: OfficeFloorProps) {
  const router = useRouter();
  const layout = useMemo(() => computeLayout(instances), [instances]);
  const svgRef = useRef<SVGSVGElement>(null);

  const [hoveredDesk, setHoveredDesk] = useState<string | null>(null);
  const [selectedDesk, setSelectedDesk] = useState<string | null>(null);

  // Dragged desk positions (overrides grid layout)
  const [deskPositions, setDeskPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [dragState, setDragState] = useState<{
    id: string;
    offsetX: number;
    offsetY: number;
    startPos: { x: number; y: number };
    moved: boolean;
  } | null>(null);

  // Convert screen coordinates to SVG user space
  const screenToSvg = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const svgPt = pt.matrixTransform(ctm.inverse());
    return { x: svgPt.x, y: svgPt.y };
  }, []);

  // Get current position of a desk (dragged position or grid default)
  const getDeskPos = useCallback((desk: DeskLayout) => {
    return deskPositions[desk.id] || { x: desk.x, y: desk.y };
  }, [deskPositions]);

  // Start drag on mousedown
  const handleDeskMouseDown = useCallback((deskId: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent pan
    const svgPt = screenToSvg(e.clientX, e.clientY);
    const desk = layout.desks.find(d => d.id === deskId);
    if (!desk) return;
    const pos = getDeskPos(desk);
    setDragState({
      id: deskId,
      offsetX: svgPt.x - pos.x,
      offsetY: svgPt.y - pos.y,
      startPos: { x: pos.x, y: pos.y },
      moved: false,
    });
  }, [screenToSvg, getDeskPos, layout.desks]);

  // Drag move + drag end (window listeners)
  useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: MouseEvent) => {
      const svgPt = screenToSvg(e.clientX, e.clientY);
      let newX = svgPt.x - dragState.offsetX;
      let newY = svgPt.y - dragState.offsetY;

      // Mark as moved once past threshold
      if (!dragState.moved) {
        const dx = Math.abs(newX - dragState.startPos.x);
        const dy = Math.abs(newY - dragState.startPos.y);
        if (dx > 5 || dy > 5) {
          setDragState(prev => prev ? { ...prev, moved: true } : null);
        } else {
          return; // Don't move yet
        }
      }

      // Clamp within building walls
      const wallLeft = FLOOR_PAD - WALL_INSET + 4;
      const wallTop = FLOOR_PAD - WALL_INSET + 4;
      const wallRight = layout.floorW - FLOOR_PAD + WALL_INSET - 4 - DESK_W;
      const wallBottom = layout.floorH - FLOOR_PAD + WALL_INSET - 4 - DESK_CELL_H;
      newX = Math.max(wallLeft, Math.min(newX, wallRight));
      newY = Math.max(wallTop, Math.min(newY, wallBottom));

      setDeskPositions(prev => ({
        ...prev,
        [dragState.id]: { x: newX, y: newY },
      }));
    };

    const handleUp = () => {
      if (dragState.moved) {
        // Check collision — revert if overlapping
        const currentPos = deskPositions[dragState.id] || dragState.startPos;
        const overlaps = wouldOverlap(
          dragState.id, currentPos.x, currentPos.y,
          deskPositions, layout.desks, layout.hire,
          layout.ceoX, layout.ceoY,
        );
        if (overlaps) {
          // Snap back to start position
          setDeskPositions(prev => ({
            ...prev,
            [dragState.id]: dragState.startPos,
          }));
        }
      } else {
        // It was a click (didn't move past threshold) — open detail card
        setSelectedDesk(dragState.id);
      }
      setDragState(null);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [dragState, screenToSvg, deskPositions, layout]);

  const selected = selectedDesk ? instances.find(i => i.id === selectedDesk) : null;
  const selectedIndex = selectedDesk ? layout.desks.findIndex(d => d.id === selectedDesk) : -1;

  return (
    <div className="office-wrap">
      {/* Header */}
      <div className="office-header">
        <h1 className="office-title">
          OS<sup>1</sup>
        </h1>
        <span className="office-title-center">The Office</span>
        <button
          type="button"
          className="office-hire-btn"
          onClick={() => router.push('/?hire=true')}
        >
          + Hire
        </button>
      </div>

      {/* SVG viewport with pan/zoom */}
      <div className="office-viewport">
        <TransformWrapper
          initialScale={1}
          minScale={0.3}
          maxScale={3}
          centerOnInit
          wheel={{ step: 0.1 }}
          pinch={{ step: 5 }}
          panning={{ velocityDisabled: false, disabled: !!dragState }}
          doubleClick={{ mode: 'reset' }}
        >
          <TransformComponent
            wrapperStyle={{ width: '100%', height: '100%', cursor: dragState ? 'grabbing' : 'grab' }}
            contentStyle={{ width: layout.floorW, height: layout.floorH }}
          >
            <svg
              ref={svgRef}
              width={layout.floorW}
              height={layout.floorH}
              viewBox={`0 0 ${layout.floorW} ${layout.floorH}`}
              style={{ background: '#e8ddd5' }}
            >
              <SvgDefs />

              {/* Building walls */}
              <rect
                x={FLOOR_PAD - WALL_INSET} y={FLOOR_PAD - WALL_INSET}
                width={layout.floorW - FLOOR_PAD * 2 + WALL_INSET * 2}
                height={layout.floorH - FLOOR_PAD * 2 + WALL_INSET * 2}
                fill="none" stroke="rgba(45,37,32,0.35)" strokeWidth={2} rx={3}
              />

              {/* Subtle floor tile grid */}
              {Array.from({ length: Math.ceil((layout.floorW - FLOOR_PAD * 2) / 60) + 1 }).map((_, i) => {
                const lx = FLOOR_PAD + i * 60;
                return lx < layout.floorW - FLOOR_PAD ? (
                  <line key={`vg${i}`} x1={lx} y1={FLOOR_PAD} x2={lx} y2={layout.floorH - FLOOR_PAD} stroke="rgba(45,37,32,0.04)" strokeWidth={1} />
                ) : null;
              })}
              {Array.from({ length: Math.ceil((layout.floorH - FLOOR_PAD * 2) / 60) + 1 }).map((_, i) => {
                const ly = FLOOR_PAD + i * 60;
                return ly < layout.floorH - FLOOR_PAD ? (
                  <line key={`hg${i}`} x1={FLOOR_PAD} y1={ly} x2={layout.floorW - FLOOR_PAD} y2={ly} stroke="rgba(45,37,32,0.04)" strokeWidth={1} />
                ) : null;
              })}

              {/* CEO Corner Office */}
              <CeoOffice x={layout.ceoX} y={layout.ceoY} phoneNumber={phoneNumber} empCount={instances.length} />

              {/* Employee desks */}
              {layout.desks.map((desk) => {
                const pos = getDeskPos(desk);
                return (
                  <EmployeeDesk
                    key={desk.id}
                    x={pos.x}
                    y={pos.y}
                    name={getEmployeeName(desk.index)}
                    desk={desk}
                    isDragging={dragState?.id === desk.id && dragState.moved}
                    isHovered={hoveredDesk === desk.id && !dragState}
                    onMouseEnter={() => !dragState && setHoveredDesk(desk.id)}
                    onMouseLeave={() => setHoveredDesk(null)}
                    onMouseDown={(e) => handleDeskMouseDown(desk.id, e)}
                  />
                );
              })}

              {/* Hire ghost desk */}
              <HireGhostDesk x={layout.hire.x} y={layout.hire.y} onClick={() => router.push('/?hire=true')} />

              {/* Decorative potted plants in corners */}
              <PottedPlant cx={FLOOR_PAD + 14} cy={layout.floorH - FLOOR_PAD - 8} scale={1.1} />
              <PottedPlant cx={layout.floorW - FLOOR_PAD - 16} cy={FLOOR_PAD + 18} scale={0.9} />

              {/* Water cooler with animated bubble */}
              <g transform={`translate(${layout.ceoX + CEO_W + 16}, ${layout.ceoY + CEO_H - 30})`}>
                <rect x={0} y={0} width={12} height={18} rx={2} fill="#94b8d0" stroke="#7a9eb4" strokeWidth={1} />
                <rect x={2} y={-4} width={8} height={6} rx={2} fill="#c8dce8" stroke="#7a9eb4" strokeWidth={1} />
                {/* Water bubble animation */}
                <circle cx={6} cy={8} r={1} fill="#c8dce8">
                  <animate attributeName="cy" values="12;4;12" dur="3s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0;0.8;0" dur="3s" repeatCount="indefinite" />
                </circle>
                <circle cx={4} cy={10} r={0.8} fill="#c8dce8">
                  <animate attributeName="cy" values="14;6;14" dur="4s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0;0.6;0" dur="4s" repeatCount="indefinite" />
                </circle>
              </g>

              {/* Meeting area (bottom-right) */}
              <MeetingArea cx={layout.floorW - FLOOR_PAD - 55} cy={layout.floorH - FLOOR_PAD - 50} />

              {/* Printer (bottom wall, offset from plant) */}
              <g transform={`translate(${FLOOR_PAD + 50}, ${layout.floorH - FLOOR_PAD - 34})`}>
                <rect x={0} y={0} width={28} height={20} rx={2} fill="#d4ccc6" stroke="#bbb4ad" strokeWidth={1.5} />
                <rect x={3} y={3} width={22} height={8} rx={1} fill="#e8ddd5" stroke="#ccc2b8" strokeWidth={0.5} />
                <rect x={8} y={14} width={12} height={4} rx={1} fill="#bbb4ad" />
                <circle cx={22} cy={15} r={1.5} fill="#4ade80">
                  <animate attributeName="opacity" values="1;0.3;1" dur="3s" repeatCount="indefinite" />
                </circle>
                {/* Paper coming out animation */}
                <rect x={6} y={-2} width={16} height={3} rx={0.5} fill="#F2E8E3" stroke="#d4ccc6" strokeWidth={0.3}>
                  <animate attributeName="y" values="-1;-4;-1" dur="8s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0;0.7;0" dur="8s" repeatCount="indefinite" />
                </rect>
                <text x={14} y={30} textAnchor="middle" fontFamily="DM Sans, sans-serif" fontSize={7} fill="#9b8a82" letterSpacing="0.08em">PRINTER</text>
              </g>

              {/* CEO office rug */}
              <rect
                x={layout.ceoX + 15} y={layout.ceoY + 20}
                width={CEO_W - 30} height={CEO_H - 40}
                rx={4} fill="rgba(198,90,67,0.06)" stroke="rgba(198,90,67,0.1)" strokeWidth={1}
              />

              {/* Animated clock on the wall (above content, on wall border) */}
              <g transform={`translate(${layout.floorW / 2}, ${FLOOR_PAD - WALL_INSET - 22})`}>
                <circle cx={0} cy={0} r={10} fill="#F2E8E3" stroke="#bbb4ad" strokeWidth={1.5} />
                {/* Hour marks */}
                {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
                  const inner = 7.5, outer = 9;
                  const rad = (deg * Math.PI) / 180;
                  return <line key={deg} x1={r(Math.sin(rad)*inner)} y1={r(-Math.cos(rad)*inner)} x2={r(Math.sin(rad)*outer)} y2={r(-Math.cos(rad)*outer)} stroke="#6b5d54" strokeWidth={deg % 90 === 0 ? 1 : 0.5} />;
                })}
                {/* Minute hand — rotates */}
                <line x1={0} y1={0} x2={0} y2={-7} stroke="#6b5d54" strokeWidth={0.8} strokeLinecap="round">
                  <animateTransform attributeName="transform" type="rotate" from="0 0 0" to="360 0 0" dur="60s" repeatCount="indefinite" />
                </line>
                {/* Hour hand — rotates slowly */}
                <line x1={0} y1={0} x2={0} y2={-5} stroke="#2d2520" strokeWidth={1.2} strokeLinecap="round">
                  <animateTransform attributeName="transform" type="rotate" from="0 0 0" to="360 0 0" dur="720s" repeatCount="indefinite" />
                </line>
                <circle cx={0} cy={0} r={1} fill="#c65a43" />
              </g>
            </svg>
          </TransformComponent>
        </TransformWrapper>
      </div>

      {/* Detail card overlay */}
      {selectedDesk && selected && (
        <div className="desk-detail-backdrop" onClick={() => setSelectedDesk(null)}>
          <div className="desk-detail-card" onClick={(e) => e.stopPropagation()}>
            <button className="detail-close" onClick={() => setSelectedDesk(null)}>&times;</button>
            <h3 className="detail-name">{getEmployeeName(selectedIndex)}</h3>
            <div className="detail-status">
              <span className={`detail-dot detail-dot-${selected.status}`} />
              <span>{selected.status === 'running' ? 'Online' : selected.status === 'starting' ? 'Starting up...' : 'Offline'}</span>
            </div>
            <p className="detail-task">
              {selected.status === 'running' ? 'Working on assigned tasks' : selected.status === 'starting' ? 'Initializing workspace...' : 'Workspace stopped'}
            </p>
            <button
              className="detail-open-btn"
              onClick={() => router.push(`/workspace/${selected.id}`)}
            >
              Open Workspace
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
