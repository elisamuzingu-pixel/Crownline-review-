import React, { useMemo } from 'react';
import { Chess } from 'chess.js';
import type { MoveClassification, PieceColor } from '../types/chess';
import { ChessPieceSvg } from './ChessPieces';
import { ClassificationCircleIcon } from './ClassificationBadge';

interface MiniChessBoardProps {
  fen: string;
  flipped?: boolean;
  highlightSquares?: [string, string];
  classification?: MoveClassification;
  sizeClass?: string;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export const MiniChessBoard: React.FC<MiniChessBoardProps> = ({
  fen,
  flipped = false,
  highlightSquares,
  classification,
  sizeClass = 'h-16 w-16',
}) => {
  const boardMatrix = useMemo(() => {
    try {
      return new Chess(fen).board();
    } catch {
      return new Chess().board();
    }
  }, [fen]);

  const displayRows = flipped ? [...RANKS].reverse() : RANKS;
  const displayCols = flipped ? [...FILES].reverse() : FILES;
  const highlightSet = new Set(highlightSquares || []);
  const isBlunderTint =
    classification === 'blunder' || classification === 'miss' || classification === 'mistake';

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-lg border shadow-sm ${sizeClass} ${
        isBlunderTint ? 'border-rose-500/60' : 'border-white/12'
      }`}
    >
      <div className="grid h-full w-full grid-cols-8 grid-rows-8">
        {displayRows.map((rank) =>
          displayCols.map((file) => {
            const sq = `${file}${rank}`;
            const fIdx = FILES.indexOf(file);
            const rIdx = RANKS.indexOf(rank);
            const isLight = (fIdx + rIdx) % 2 === 0;
            const piece = boardMatrix[rIdx][fIdx];
            const isHighlighted = highlightSet.has(sq);

            return (
              <div
                key={sq}
                className="relative flex items-center justify-center"
                style={{
                  backgroundColor: isLight ? '#EEEED2' : '#769656',
                }}
              >
                {isHighlighted && (
                  <div
                    className="absolute inset-0"
                    style={{
                      backgroundColor: isBlunderTint
                        ? 'rgba(239, 68, 68, 0.45)'
                        : 'rgba(246, 246, 105, 0.55)',
                    }}
                  />
                )}
                {piece && (
                  <div className="relative z-10 h-[86%] w-[86%]">
                    <ChessPieceSvg
                      type={piece.type}
                      color={piece.color as PieceColor}
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {classification && (
        <div className="absolute right-0.5 bottom-0.5 z-20 drop-shadow-sm">
          <ClassificationCircleIcon type={classification} size={18} />
        </div>
      )}
    </div>
  );
};
