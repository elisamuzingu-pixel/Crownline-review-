import React from 'react';
import { evalToWhiteWinProb, formatEvalDisplay } from '../services/gameAnalyzer';
import type { EngineEval } from '../types/chess';

interface EvalBarProps {
  evaluation: EngineEval;
  flipped: boolean;
  orientation: 'vertical' | 'horizontal';
  onClick?: () => void;
}

export const EvalBar: React.FC<EvalBarProps> = ({
  evaluation,
  flipped,
  orientation,
  onClick,
}) => {
  const whitePct = Math.max(5, Math.min(95, evalToWhiteWinProb(evaluation) * 100));
  const label = formatEvalDisplay(evaluation);
  const whiteWinning =
    evaluation.type === 'mate' ? evaluation.value > 0 : evaluation.value >= 0;

  if (orientation === 'horizontal') {
    // Matches the screenshots:
    // When flipped (Black on bottom, like the photos), Dark is on left & White fills from the right.
    // When unflipped (White on bottom), White fills from the left & Dark is on the right.
    const whiteOnLeft = !flipped;
    const blackPct = 100 - whitePct;
    const Wrapper = onClick ? 'button' : 'div';

    return (
      <Wrapper
        {...(onClick
          ? {
              type: 'button' as const,
              onClick,
              title: 'Tap to view Evaluation Graph',
              'aria-label': 'Evaluation bar. Tap to view Evaluation Graph.',
            }
          : {})}
        className={`relative flex h-6 w-full overflow-hidden bg-[#403D39] select-none ${
          onClick ? 'cursor-pointer' : ''
        }`}
      >
        {whiteOnLeft ? (
          <>
            <div
              className="h-full bg-white transition-[width] duration-300 ease-out"
              style={{ width: `${whitePct}%` }}
            />
            <div
              className="h-full bg-[#403D39] transition-[width] duration-300 ease-out"
              style={{ width: `${blackPct}%` }}
            />
          </>
        ) : (
          <>
            <div
              className="h-full bg-[#403D39] transition-[width] duration-300 ease-out"
              style={{ width: `${blackPct}%` }}
            />
            <div
              className="h-full bg-white transition-[width] duration-300 ease-out"
              style={{ width: `${whitePct}%` }}
            />
          </>
        )}

        <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-2.5 text-[11px] font-bold font-mono tabular-nums">
          <span className={whiteOnLeft ? 'text-[#262421]' : 'text-white'}>
            {whiteOnLeft ? (whiteWinning ? label : '') : !whiteWinning ? label : ''}
          </span>
          <span className={whiteOnLeft ? 'text-white' : 'text-[#262421]'}>
            {whiteOnLeft ? (!whiteWinning ? label : '') : whiteWinning ? label : ''}
          </span>
        </div>
      </Wrapper>
    );
  }

  // Vertical bar on left edge of board
  const Wrapper = onClick ? 'button' : 'div';
  const topIsWhite = !flipped;

  return (
    <Wrapper
      {...(onClick
        ? {
            type: 'button' as const,
            onClick,
            title: 'Tap to view Evaluation Graph',
            'aria-label': 'Evaluation bar. Tap to view Evaluation Graph.',
          }
        : {})}
      className={`relative flex h-full w-6 shrink-0 flex-col overflow-hidden rounded-sm border border-white/10 bg-[#403D39] select-none ${
        onClick ? 'cursor-pointer hover:border-white/25 transition-colors' : ''
      }`}
    >
      {topIsWhite ? (
        <>
          <div
            className="w-full bg-white transition-[height] duration-300 ease-out"
            style={{ height: `${whitePct}%` }}
          />
          <div
            className="w-full bg-[#403D39] transition-[height] duration-300 ease-out"
            style={{ height: `${100 - whitePct}%` }}
          />
        </>
      ) : (
        <>
          <div
            className="w-full bg-[#403D39] transition-[height] duration-300 ease-out"
            style={{ height: `${100 - whitePct}%` }}
          />
          <div
            className="w-full bg-white transition-[height] duration-300 ease-out"
            style={{ height: `${whitePct}%` }}
          />
        </>
      )}

      <span
        className={`pointer-events-none absolute top-1 left-0 right-0 text-center text-[9px] font-bold font-mono tabular-nums leading-none tracking-tighter ${
          topIsWhite ? 'text-[#262421]' : 'text-white'
        }`}
      >
        {label}
      </span>
    </Wrapper>
  );
};
