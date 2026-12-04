import React, { useMemo, useRef } from 'react';
import { evalToWhiteWinProb, formatEvalDisplay } from '../services/gameAnalyzer';
import type { AnalyzedMove } from '../types/chess';
import { CLASSIFICATION_META } from './ClassificationBadge';

interface EvalGraphProps {
  moves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
  height?: number;
}

export const EvalGraph: React.FC<EvalGraphProps> = ({
  moves,
  currentPly,
  onSelectPly,
  height = 84,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const width = 400;

  const points = useMemo(() => {
    const arr = [
      {
        ply: 0,
        whitePct: 50,
        label: 'Start',
        classification: null as AnalyzedMove['classification'] | null,
      },
    ];
    for (const m of moves) {
      arr.push({
        ply: m.ply,
        whitePct: evalToWhiteWinProb(m.evalAfter) * 100,
        label: `${m.moveNumber}${m.color === 'w' ? '.' : '...'} ${m.san} (${formatEvalDisplay(m.evalAfter)})`,
        classification: m.classification,
      });
    }
    return arr;
  }, [moves]);

  const coords = useMemo(() => {
    const count = Math.max(1, points.length - 1);
    return points.map((p, idx) => {
      const x = (idx / count) * width;
      const y = height - 4 - (p.whitePct / 100) * (height - 8);
      return { ...p, x, y };
    });
  }, [points, height]);

  const linePath = useMemo(() => {
    if (coords.length === 0) return '';
    return coords
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');
  }, [coords]);

  const areaPath = useMemo(() => {
    if (coords.length === 0) return '';
    const last = coords[coords.length - 1];
    const first = coords[0];
    return `${linePath} L ${last.x.toFixed(1)} ${height} L ${first.x.toFixed(1)} ${height} Z`;
  }, [linePath, coords, height]);

  const activePoint = coords[Math.min(currentPly, coords.length - 1)] || coords[0];

  const handlePointerInteract = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current || coords.length <= 1) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetPly = Math.round(relX * (coords.length - 1));
    if (Number.isFinite(targetPly)) {
      onSelectPly(targetPly);
    }
  };

  return (
    <div className="relative w-full overflow-hidden rounded-lg bg-[#3C3A37] select-none">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="block w-full cursor-pointer touch-none"
        style={{ height }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          handlePointerInteract(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) handlePointerInteract(e);
        }}
        role="img"
        aria-label="Evaluation graph across moves"
      >
        {/* Black advantage backdrop */}
        <rect x="0" y="0" width={width} height={height} fill="#3C3A37" />
        {/* White advantage fill matching photo */}
        <path d={areaPath} fill="#F5F4F1" />
        {/* Equality midline */}
        <line
          x1="0"
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="#7A7671"
          strokeOpacity="0.6"
          strokeWidth="1"
        />

        {/* Key moment dots on curve (Brilliant, Great, Mistake, Miss, Blunder) */}
        {coords.map((pt) => {
          if (
            pt.classification !== 'blunder' &&
            pt.classification !== 'mistake' &&
            pt.classification !== 'brilliant' &&
            pt.classification !== 'great' &&
            pt.classification !== 'miss'
          ) {
            return null;
          }
          const color = CLASSIFICATION_META[pt.classification].color;
          return (
            <circle
              key={pt.ply}
              cx={pt.x}
              cy={pt.y}
              r={3.2}
              fill={color}
              stroke="#262421"
              strokeWidth="0.9"
            />
          );
        })}

        {/* Active playhead line */}
        {activePoint && currentPly > 0 && (
          <g>
            <line
              x1={activePoint.x}
              y1="0"
              x2={activePoint.x}
              y2={height}
              stroke="#81B64C"
              strokeWidth="1.75"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r={4}
              fill="#81B64C"
              stroke="#262421"
              strokeWidth="1.3"
            />
          </g>
        )}
      </svg>
    </div>
  );
};
