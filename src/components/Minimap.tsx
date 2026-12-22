import { AISLES } from '../data/catalog';
import {
  CHECKOUT_LANES,
  GONDOLA_Z_MAX,
  GONDOLA_Z_MIN,
  INNER_RACK_XS,
  LEFT_WALL_RACK_X,
  RIGHT_WALL_RACK_X,
  STORE_BOUNDS,
} from '../game/layout';
import type { NavTarget, PlayerMapState } from '../types/store';

interface MinimapProps {
  mapState: PlayerMapState;
  navTarget: NavTarget | null;
  onSelectAisle: (aisleId: number) => void;
}

const SVG_W = 228;
const SVG_H = 188;

function worldToMap(wx: number, wz: number) {
  const nx = (wx - STORE_BOUNDS.minX) / (STORE_BOUNDS.maxX - STORE_BOUNDS.minX);
  const nz = (wz - STORE_BOUNDS.minZ) / (STORE_BOUNDS.maxZ - STORE_BOUNDS.minZ);
  return {
    x: 8 + nx * (SVG_W - 16),
    y: 8 + nz * (SVG_H - 16),
  };
}

export function Minimap({ mapState, navTarget, onSelectAisle }: MinimapProps) {
  const p = worldToMap(mapState.x, mapState.z);
  // heading 0 = +Z (down on map), PI = -Z (up on map)
  const deg = (mapState.heading * 180) / Math.PI;

  const routePoints =
    mapState.route.length >= 2
      ? mapState.route
          .map((pt) => {
            const mp = worldToMap(pt.x, pt.z);
            return `${mp.x.toFixed(1)},${mp.y.toFixed(1)}`;
          })
          .join(' ')
      : '';

  const goalPoint = navTarget ? worldToMap(navTarget.x, navTarget.z) : null;

  return (
    <div
      className="pointer-events-auto rounded-lg border border-black/10 overflow-hidden shadow-md"
      style={{ background: 'rgba(250, 249, 246, 0.94)', width: SVG_W }}
    >
      <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-black/8">
        <span className="font-display text-[11px] font-semibold text-[#182026] tracking-tight">
          Store Map
        </span>
        <span className="text-[11px] text-[#5B6670] font-mono-nums">
          {mapState.currentAisleId ? `Aisle ${mapState.currentAisleId}` : 'Concourse'}
        </span>
      </div>

      <svg
        width={SVG_W}
        height={SVG_H}
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className="block"
      >
        {/* Floor background */}
        <rect
          x="6"
          y="6"
          width={SVG_W - 12}
          height={SVG_H - 12}
          rx="4"
          fill="#EDEBE5"
          stroke="#CFCAC0"
          strokeWidth="1"
        />

        {/* Gondola shelf racks */}
        {[LEFT_WALL_RACK_X, ...INNER_RACK_XS, RIGHT_WALL_RACK_X].map((rx) => {
          const top = worldToMap(rx - 0.55, GONDOLA_Z_MIN);
          const bot = worldToMap(rx + 0.55, GONDOLA_Z_MAX);
          return (
            <rect
              key={rx}
              x={top.x}
              y={top.y}
              width={Math.max(3, bot.x - top.x)}
              height={bot.y - top.y}
              rx="1"
              fill="#9AA3AC"
            />
          );
        })}

        {/* Clickable Aisle labels 1..10 */}
        {AISLES.map((aisle) => {
          const pos = worldToMap(aisle.corridorX, -3.0);
          const isTarget = navTarget?.aisleId === aisle.id;
          const isCurrent = mapState.currentAisleId === aisle.id;
          return (
            <g
              key={aisle.id}
              onClick={() => onSelectAisle(aisle.id)}
              style={{ cursor: 'pointer' }}
            >
              <rect
                x={pos.x - 6}
                y={pos.y - 32}
                width={12}
                height={64}
                fill={
                  isTarget
                    ? 'rgba(16, 185, 129, 0.28)'
                    : isCurrent
                      ? 'rgba(26, 77, 62, 0.14)'
                      : 'transparent'
                }
              />
              <text
                x={pos.x}
                y={pos.y + 3}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
                fill={isTarget ? '#065F46' : aisle.signBg}
              >
                {aisle.id}
              </text>
            </g>
          );
        })}

        {/* Checkout counters */}
        {CHECKOUT_LANES.map((lane) => {
          const tl = worldToMap(lane.x - 0.75, lane.z - 1.8);
          const br = worldToMap(lane.x + 0.75, lane.z + 1.8);
          return (
            <rect
              key={lane.id}
              x={tl.x}
              y={tl.y}
              width={Math.max(4, br.x - tl.x)}
              height={br.y - tl.y}
              rx="1"
              fill="#1A4D3E"
              opacity="0.72"
            />
          );
        })}

        {/* Entrance & Exit ticks */}
        <text
          x={worldToMap(11.5, 18.6).x}
          y={SVG_H - 9}
          textAnchor="middle"
          fontSize="7.5"
          fontWeight="700"
          fill="#1A4D3E"
        >
          IN
        </text>
        <text
          x={worldToMap(-11.5, 18.6).x}
          y={SVG_H - 9}
          textAnchor="middle"
          fontSize="7.5"
          fontWeight="700"
          fill="#64748B"
        >
          OUT
        </text>

        {/* Guided navigation route polyline */}
        {routePoints && (
          <polyline
            points={routePoints}
            fill="none"
            stroke="#059669"
            strokeWidth="2.2"
            strokeDasharray="4 3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Active destination marker */}
        {goalPoint && (
          <circle
            cx={goalPoint.x}
            cy={goalPoint.y}
            r="4.2"
            fill="#10B981"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
        )}

        {/* Live player directional arrow */}
        <g transform={`translate(${p.x}, ${p.y}) rotate(${-deg})`}>
          <path d="M 0 6.5 L -4.5 -4.5 L 0 -2 L 4.5 -4.5 Z" fill="#C96A2B" stroke="#FFFFFF" strokeWidth="1" />
        </g>
      </svg>
    </div>
  );
}
