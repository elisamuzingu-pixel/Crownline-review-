import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { BoardTheme, MoveClassification, PieceColor, PieceType } from '../types/chess';
import { ChessPieceSvg } from './ChessPieces';
import { SquareClassificationBadge } from './ClassificationBadge';

export interface BoardArrow {
  from: string;
  to: string;
  color: string;
  opacity?: number;
  width?: number;
}

export interface BoardPopupBubble {
  square: string;
  text: string;
  tone: 'correct' | 'error';
}

export interface CapturedPieceAnim {
  type: PieceType;
  color: PieceColor;
  square: string;
}

interface ChessBoardProps {
  fen: string;
  flipped: boolean;
  theme: BoardTheme;
  lastMove?: { from: string; to: string } | null;
  capturedPiece?: CapturedPieceAnim | null;
  animateMove?: boolean;
  animationDurationMs?: number;
  moveAnimationKey?: string | number;
  classification?: MoveClassification | null;
  classificationSquare?: string | null;
  arrows?: BoardArrow[];
  boardBubble?: BoardPopupBubble | null;
  allowMoves: boolean;
  onMove?: (from: string, to: string, promotion?: PieceType) => boolean;
  onTapArrowDestination?: (square: string) => void;
}

interface TrackedPiece {
  id: number;
  type: PieceType;
  color: PieceColor;
  square: string;
}

const THEME_PALETTES: Record<
  BoardTheme,
  { light: string; dark: string; lastMove: string; coordLight: string; coordDark: string }
> = {
  sage: {
    light: '#EEEED2',
    dark: '#769656',
    lastMove: 'rgba(246, 180, 56, 0.50)',
    coordLight: '#769656',
    coordDark: '#EEEED2',
  },
  walnut: {
    light: '#F0D9B5',
    dark: '#B58863',
    lastMove: 'rgba(255, 224, 96, 0.48)',
    coordLight: '#B58863',
    coordDark: '#F0D9B5',
  },
  slate: {
    light: '#DEE3E6',
    dark: '#697B8E',
    lastMove: 'rgba(56, 189, 248, 0.42)',
    coordLight: '#697B8E',
    coordDark: '#DEE3E6',
  },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareToGridPos(sq: string, flipped: boolean): { col: number; row: number } {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  const col = flipped ? 7 - fileIdx : fileIdx;
  const row = flipped ? 7 - rankIdx : rankIdx;
  return { col, row };
}

function squareToCoords(sq: string, flipped: boolean): { x: number; y: number } {
  const { col, row } = squareToGridPos(sq, flipped);
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

function reconcileTrackedPieces(
  prevPieces: TrackedPiece[],
  newChess: Chess,
  lastMove: { from: string; to: string } | null,
  allowSlide: boolean,
  nextIdStart: number
): {
  pieces: TrackedPiece[];
  isSingleMove: boolean;
  captured: CapturedPieceAnim | null;
  nextId: number;
} {
  const board = newChess.board();
  const newMap = new Map<string, { type: PieceType; color: PieceColor }>();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell) {
        newMap.set(`${FILES[c]}${RANKS[r]}`, { type: cell.type, color: cell.color });
      }
    }
  }

  const prevMap = new Map<string, TrackedPiece>();
  for (const p of prevPieces) {
    prevMap.set(p.square, p);
  }

  // Try exact single-move reconciliation so ONLY the moved piece (and rook on castling) updates transform
  if (
    allowSlide &&
    lastMove &&
    lastMove.from.length >= 2 &&
    lastMove.to.length >= 2 &&
    lastMove.from !== lastMove.to &&
    prevPieces.length > 0
  ) {
    const movedFrom = prevMap.get(lastMove.from);
    const movedToNew = newMap.get(lastMove.to);

    if (movedFrom && movedToNew && movedFrom.color === movedToNew.color) {
      const fromFileIdx = FILES.indexOf(lastMove.from[0]);
      const toFileIdx = FILES.indexOf(lastMove.to[0]);
      const isCastle =
        movedFrom.type === 'k' &&
        Math.abs(toFileIdx - fromFileIdx) === 2 &&
        lastMove.from[1] === lastMove.to[1];

      let rookFrom = '';
      let rookTo = '';
      let castleValid = !isCastle;

      if (isCastle) {
        const rk = lastMove.from[1];
        rookFrom = toFileIdx > fromFileIdx ? `h${rk}` : `a${rk}`;
        rookTo = toFileIdx > fromFileIdx ? `f${rk}` : `d${rk}`;
        const rookPrev = prevMap.get(rookFrom);
        const rookNew = newMap.get(rookTo);
        castleValid = Boolean(
          rookPrev &&
            rookNew &&
            rookPrev.type === 'r' &&
            rookNew.type === 'r' &&
            rookPrev.color === movedFrom.color &&
            rookNew.color === movedFrom.color
        );
      }

      if (castleValid) {
        const directCapture = prevMap.get(lastMove.to);
        let captured: CapturedPieceAnim | null = null;
        if (directCapture && directCapture.color !== movedFrom.color) {
          captured = {
            type: directCapture.type,
            color: directCapture.color,
            square: directCapture.square,
          };
        } else if (
          !directCapture &&
          movedFrom.type === 'p' &&
          lastMove.from[0] !== lastMove.to[0]
        ) {
          const epSq = `${lastMove.to[0]}${lastMove.from[1]}`;
          const epPiece = prevMap.get(epSq);
          if (epPiece && epPiece.type === 'p' && epPiece.color !== movedFrom.color) {
            captured = {
              type: epPiece.type,
              color: epPiece.color,
              square: epPiece.square,
            };
          }
        }

        const expectedCount = prevPieces.length - (captured ? 1 : 0);
        if (newMap.size === expectedCount) {
          const ignored = new Set<string>([lastMove.from, lastMove.to]);
          if (isCastle) {
            ignored.add(rookFrom);
            ignored.add(rookTo);
          }
          if (captured) ignored.add(captured.square);

          let allRestMatch = !newMap.has(lastMove.from);
          if (isCastle && newMap.has(rookFrom)) allRestMatch = false;
          if (captured && captured.square !== lastMove.to && newMap.has(captured.square)) {
            allRestMatch = false;
          }

          if (allRestMatch) {
            for (const [sq, np] of newMap.entries()) {
              if (ignored.has(sq)) continue;
              const pp = prevMap.get(sq);
              if (!pp || pp.type !== np.type || pp.color !== np.color) {
                allRestMatch = false;
                break;
              }
            }
          }

          if (allRestMatch) {
            const nextPieces: TrackedPiece[] = [];
            for (const p of prevPieces) {
              if (p.square === lastMove.from) {
                nextPieces.push({
                  id: p.id,
                  type: movedToNew.type,
                  color: movedToNew.color,
                  square: lastMove.to,
                });
              } else if (isCastle && p.square === rookFrom) {
                nextPieces.push({
                  ...p,
                  square: rookTo,
                });
              } else if (captured && p.square === captured.square) {
                // Captured piece removed from active board (rendered transiently via capturedAnim)
                continue;
              } else {
                // Keep exact object reference so memoized PieceSprite skips re-render
                nextPieces.push(p);
              }
            }
            return {
              pieces: nextPieces,
              isSingleMove: true,
              captured,
              nextId: nextIdStart,
            };
          }
        }
      }
    }
  }

  // Fallback for initial load, board flip, or multi-ply jumps: snap cleanly with zero transition
  let nextId = nextIdStart;
  const matchedPieces: TrackedPiece[] = [];
  for (const [sq, np] of newMap.entries()) {
    const existing = prevMap.get(sq);
    if (existing && existing.type === np.type && existing.color === np.color) {
      matchedPieces.push(existing);
    } else {
      matchedPieces.push({
        id: nextId++,
        type: np.type,
        color: np.color,
        square: sq,
      });
    }
  }

  return {
    pieces: matchedPieces,
    isSingleMove: false,
    captured: null,
    nextId,
  };
}

interface PieceSpriteProps {
  type: PieceType;
  color: PieceColor;
  col: number;
  row: number;
  transitionMs: number;
  isDragged: boolean;
}

const PieceSprite = memo<PieceSpriteProps>(
  ({ type, color, col, row, transitionMs, isDragged }) => (
    <div
      className="absolute top-0 left-0 flex items-center justify-center will-change-transform"
      style={{
        width: '12.5%',
        height: '12.5%',
        transform: `translate3d(${col * 100}%, ${row * 100}%, 0)`,
        transition: transitionMs > 0 ? `transform ${transitionMs}ms ease-out` : 'none',
        opacity: isDragged ? 0 : 1,
      }}
    >
      <div className="h-[84%] w-[84%]">
        <ChessPieceSvg type={type} color={color} />
      </div>
    </div>
  )
);
PieceSprite.displayName = 'PieceSprite';

interface BoardGridProps {
  flipped: boolean;
  palette: {
    light: string;
    dark: string;
    lastMove: string;
    coordLight: string;
    coordDark: string;
  };
  lastMove: { from: string; to: string } | null | undefined;
  selectedSquare: Square | null;
  checkSquare: string | null;
  legalTargets: Map<string, boolean>;
  arrowTargets: Set<string>;
  allowMoves: boolean;
  onSquareTap: (sq: Square) => void;
  onSquarePointerDown: (e: React.PointerEvent, sq: Square) => void;
}

const BoardGridSquares = memo<BoardGridProps>(
  ({
    flipped,
    palette,
    lastMove,
    selectedSquare,
    checkSquare,
    legalTargets,
    arrowTargets,
    allowMoves,
    onSquareTap,
    onSquarePointerDown,
  }) => {
    const displayRows = flipped ? [...RANKS].reverse() : RANKS;
    const displayCols = flipped ? [...FILES].reverse() : FILES;

    return (
      <div className="grid h-full w-full grid-cols-8 grid-rows-8">
        {displayRows.map((rank, rIdx) =>
          displayCols.map((file, cIdx) => {
            const sq = `${file}${rank}` as Square;
            const fileIdx = FILES.indexOf(file);
            const rankIdx = RANKS.indexOf(rank);
            const isLight = (fileIdx + rankIdx) % 2 === 0;
            const bgColor = isLight ? palette.light : palette.dark;
            const coordColor = isLight ? palette.coordLight : palette.coordDark;

            const isLastMove = lastMove && (lastMove.from === sq || lastMove.to === sq);
            const isSelected = selectedSquare === sq;
            const isLegalTarget = legalTargets.has(sq);
            const isLegalCapture = legalTargets.get(sq) === true;
            const isCheck = checkSquare === sq;

            return (
              <div
                key={sq}
                onClick={() => onSquareTap(sq)}
                onPointerDown={(e) => onSquarePointerDown(e, sq)}
                className={`relative flex items-center justify-center ${
                  allowMoves || arrowTargets.has(sq) ? 'cursor-pointer' : 'cursor-default'
                }`}
                style={{ backgroundColor: bgColor }}
              >
                {(isLastMove || isSelected) && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundColor: isSelected
                        ? 'rgba(229, 169, 60, 0.55)'
                        : palette.lastMove,
                    }}
                  />
                )}

                {isCheck && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(239,68,68,0.85) 0%, rgba(239,68,68,0.35) 55%, transparent 78%)',
                    }}
                  />
                )}

                {cIdx === 0 && (
                  <span
                    className="pointer-events-none absolute top-0.5 left-1 text-[9px] font-bold leading-none font-mono"
                    style={{ color: coordColor }}
                  >
                    {rank}
                  </span>
                )}

                {rIdx === 7 && (
                  <span
                    className="pointer-events-none absolute right-1 bottom-0.5 text-[9px] font-bold leading-none font-mono"
                    style={{ color: coordColor }}
                  >
                    {file}
                  </span>
                )}

                {isLegalTarget && !isLegalCapture && (
                  <div className="pointer-events-none absolute z-20 h-[28%] w-[28%] rounded-full bg-black/25" />
                )}
                {isLegalTarget && isLegalCapture && (
                  <div className="pointer-events-none absolute inset-1 z-20 rounded-full border-[4px] border-black/25" />
                )}
              </div>
            );
          })
        )}
      </div>
    );
  }
);
BoardGridSquares.displayName = 'BoardGridSquares';

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  flipped,
  theme,
  lastMove,
  animateMove = false,
  animationDurationMs = 200,
  classification,
  classificationSquare,
  arrows = [],
  boardBubble = null,
  allowMoves,
  onMove,
  onTapArrowDestination,
}) => {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const dragDropSnapRef = useRef(false);

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: PieceColor;
  } | null>(null);
  const [dragState, setDragState] = useState<{
    from: Square;
    piece: { type: PieceType; color: PieceColor };
    x: number;
    y: number;
    started: boolean;
  } | null>(null);

  const palette = THEME_PALETTES[theme];

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const [boardState, setBoardState] = useState(() => {
    const initial = reconcileTrackedPieces([], chess, null, false, 1);
    return {
      fen,
      flipped,
      pieces: initial.pieces,
      nextId: initial.nextId,
      slideActive: false,
      capturedAnim: null as (CapturedPieceAnim & { key: number }) | null,
      captureCounter: 0,
    };
  });

  // Synchronously reconcile tracked pieces when FEN or orientation changes (no extra frame/flicker)
  if (boardState.fen !== fen || boardState.flipped !== flipped) {
    const didFlip = boardState.flipped !== flipped;
    const allowSlide = animateMove && !didFlip && !dragDropSnapRef.current;
    const res = reconcileTrackedPieces(
      boardState.pieces,
      chess,
      lastMove ?? null,
      allowSlide,
      boardState.nextId
    );
    const nextCapCounter = res.captured
      ? boardState.captureCounter + 1
      : boardState.captureCounter;

    setBoardState({
      fen,
      flipped,
      pieces: res.pieces,
      nextId: res.nextId,
      slideActive: res.isSingleMove,
      capturedAnim: res.captured ? { ...res.captured, key: nextCapCounter } : null,
      captureCounter: nextCapCounter,
    });
  }

  useEffect(() => {
    dragDropSnapRef.current = false;
  }, [fen]);

  useEffect(() => {
    if (!boardState.capturedAnim) return;
    const capKey = boardState.capturedAnim.key;
    const timer = window.setTimeout(() => {
      setBoardState((prev) =>
        prev.capturedAnim?.key === capKey ? { ...prev, capturedAnim: null } : prev
      );
    }, 240);
    return () => window.clearTimeout(timer);
  }, [boardState.capturedAnim]);

  const checkSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const boardMatrix = chess.board();
    const turn = chess.turn();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = boardMatrix[r][c];
        if (piece && piece.type === 'k' && piece.color === turn) {
          return `${FILES[c]}${RANKS[r]}`;
        }
      }
    }
    return null;
  }, [chess]);

  const legalTargets = useMemo(() => {
    if (!allowMoves || !selectedSquare) return new Map<string, boolean>();
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    const map = new Map<string, boolean>();
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [allowMoves, selectedSquare, chess]);

  const arrowTargets = useMemo(() => {
    const set = new Set<string>();
    for (const a of arrows) set.add(a.to);
    return set;
  }, [arrows]);

  const tryExecuteMove = (from: Square, to: Square) => {
    if (!onMove) return false;
    const movingPiece = chess.get(from);
    if (!movingPiece) return false;

    const legal = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (legal.length === 0) return false;

    if (legal.some((m) => Boolean(m.promotion))) {
      setPendingPromotion({ from, to, color: movingPiece.color });
      setSelectedSquare(null);
      return true;
    }

    const ok = onMove(from, to);
    setSelectedSquare(null);
    return ok;
  };

  const getSquareFromPointer = (clientX: number, clientY: number): Square | null => {
    if (!boardRef.current) return null;
    const rect = boardRef.current.getBoundingClientRect();
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    if (relX < 0 || relY < 0 || relX > rect.width || relY > rect.height) return null;

    const col = Math.min(7, Math.max(0, Math.floor((relX / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor((relY / rect.height) * 8)));
    const file = FILES[flipped ? 7 - col : col];
    const rank = RANKS[flipped ? 7 - row : row];
    return `${file}${rank}` as Square;
  };

  const handleSquareTapRef = useRef<(sq: Square) => void>(() => {});
  handleSquareTapRef.current = (sq: Square) => {
    if (!allowMoves) {
      if (arrowTargets.has(sq) && onTapArrowDestination) {
        onTapArrowDestination(sq);
      }
      return;
    }

    if (selectedSquare === sq) {
      setSelectedSquare(null);
      return;
    }

    if (selectedSquare && legalTargets.has(sq)) {
      tryExecuteMove(selectedSquare, sq);
      return;
    }

    const occupant = chess.get(sq);
    if (occupant && occupant.color === chess.turn()) {
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const handlePointerDownRef = useRef<(e: React.PointerEvent, sq: Square) => void>(() => {});
  handlePointerDownRef.current = (e: React.PointerEvent, sq: Square) => {
    if (!allowMoves) return;
    const occupant = chess.get(sq);
    if (!occupant || occupant.color !== chess.turn()) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setDragState({
      from: sq,
      piece: { type: occupant.type, color: occupant.color },
      x: e.clientX,
      y: e.clientY,
      started: false,
    });
  };

  const stableSquareTap = useRef((sq: Square) => handleSquareTapRef.current(sq)).current;
  const stablePointerDown = useRef((e: React.PointerEvent, sq: Square) =>
    handlePointerDownRef.current(e, sq)
  ).current;

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragState) return;
    const dist = Math.hypot(e.clientX - dragState.x, e.clientY - dragState.y);
    if (dragState.started || dist > 6) {
      setDragState((prev) =>
        prev
          ? {
              ...prev,
              x: e.clientX,
              y: e.clientY,
              started: true,
            }
          : null
      );
      if (selectedSquare !== dragState.from) {
        setSelectedSquare(dragState.from);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragState) return;
    if (dragState.started) {
      const targetSq = getSquareFromPointer(e.clientX, e.clientY);
      if (targetSq && targetSq !== dragState.from) {
        dragDropSnapRef.current = true;
        const ok = tryExecuteMove(dragState.from, targetSq);
        if (!ok) {
          dragDropSnapRef.current = false;
        }
      }
    }
    setDragState(null);
  };

  const transitionMs = boardState.slideActive ? animationDurationMs : 0;
  const badgePos =
    classification && classificationSquare && !allowMoves
      ? squareToGridPos(classificationSquare, flipped)
      : null;

  return (
    <div
      ref={boardRef}
      className="relative aspect-square w-full overflow-hidden rounded-none sm:rounded-md select-none touch-manipulation"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => setDragState(null)}
    >
      {/* Layer z-0: Static 8x8 Board Grid (no pieces inside grid cells) */}
      <BoardGridSquares
        flipped={flipped}
        palette={palette}
        lastMove={lastMove}
        selectedSquare={selectedSquare}
        checkSquare={checkSquare}
        legalTargets={legalTargets}
        arrowTargets={arrowTargets}
        allowMoves={allowMoves}
        onSquareTap={stableSquareTap}
        onSquarePointerDown={stablePointerDown}
      />

      {/* Layer z-10: SVG Arrows Overlay (BELOW pieces z-20 & icons z-30) */}
      {arrows.length > 0 && (
        <svg
          viewBox="0 0 800 800"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
        >
          {arrows.map((arrow, idx) => {
            if (!arrow.from || !arrow.to || arrow.from.length < 2 || arrow.to.length < 2) {
              return null;
            }
            const start = squareToCoords(arrow.from, flipped);
            const end = squareToCoords(arrow.to, flipped);
            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const len = Math.hypot(dx, dy);
            if (len < 1) return null;

            const ux = dx / len;
            const uy = dy / len;
            const px = -uy;
            const py = ux;

            const shaftWidth = arrow.width ?? 15;
            const halfW = shaftWidth / 2;
            const headLen = Math.max(30, shaftWidth * 2.25);
            const headHalf = Math.max(21, shaftWidth * 1.48);

            const tailDist = 10;
            const stopBeforeCenter = Math.min(28, len * 0.28);
            const tipDist = Math.max(tailDist + headLen + 6, len - stopBeforeCenter);
            const baseDist = tipDist - headLen;

            const sx = start.x + ux * tailDist;
            const sy = start.y + uy * tailDist;
            const bx = start.x + ux * baseDist;
            const by = start.y + uy * baseDist;
            const tx = start.x + ux * tipDist;
            const ty = start.y + uy * tipDist;

            const pathD = [
              `M ${sx + px * halfW} ${sy + py * halfW}`,
              `A ${halfW} ${halfW} 0 0 0 ${sx - px * halfW} ${sy - py * halfW}`,
              `L ${bx - px * halfW} ${by - py * halfW}`,
              `L ${bx - px * headHalf} ${by - py * headHalf}`,
              `L ${tx} ${ty}`,
              `L ${bx + px * headHalf} ${by + py * headHalf}`,
              `L ${bx + px * halfW} ${by + py * halfW}`,
              'Z',
            ].join(' ');

            return (
              <path
                key={`${arrow.from}-${arrow.to}-${idx}`}
                d={pathD}
                fill={arrow.color}
                fillOpacity={arrow.opacity ?? 0.9}
              />
            );
          })}
        </svg>
      )}

      {/* Layer z-20: Persistent GPU-Transformed Piece Sprites (CSS translate3d + transition) */}
      <div className="pointer-events-none absolute inset-0 z-20">
        {boardState.capturedAnim && (() => {
          const capPos = squareToGridPos(boardState.capturedAnim.square, flipped);
          return (
            <div
              key={`cap-${boardState.capturedAnim.key}`}
              className="animate-capture-pop absolute top-0 left-0 flex items-center justify-center"
              style={{
                width: '12.5%',
                height: '12.5%',
                transform: `translate3d(${capPos.col * 100}%, ${capPos.row * 100}%, 0)`,
              }}
            >
              <div className="h-[84%] w-[84%]">
                <ChessPieceSvg
                  type={boardState.capturedAnim.type}
                  color={boardState.capturedAnim.color}
                />
              </div>
            </div>
          );
        })()}

        {boardState.pieces.map((p) => {
          const pos = squareToGridPos(p.square, flipped);
          const isDragged = Boolean(dragState?.started && dragState.from === p.square);
          return (
            <PieceSprite
              key={p.id}
              type={p.type}
              color={p.color}
              col={pos.col}
              row={pos.row}
              transitionMs={transitionMs}
              isDragged={isDragged}
            />
          );
        })}
      </div>

      {/* Layer z-30: Destination Square Move Classification Badge */}
      {classification && badgePos && (
        <div
          className="pointer-events-none absolute z-30"
          style={{
            left: `${badgePos.col * 12.5}%`,
            top: `${badgePos.row * 12.5}%`,
            width: '12.5%',
            height: '12.5%',
          }}
        >
          <SquareClassificationBadge
            type={classification}
            horizontalEdge={badgePos.col === 7 ? 'left' : 'right'}
            verticalEdge={badgePos.row === 0 ? 'bottom' : 'top'}
          />
        </div>
      )}

      {/* Layer z-40: Transient On-Board Retry Popup Bubble */}
      {boardBubble && boardBubble.square.length >= 2 && (() => {
        const coords = squareToCoords(boardBubble.square, flipped);
        const leftPct = Math.max(16, Math.min(84, (coords.x / 800) * 100));
        const showBelow = coords.y < 180;
        const topPct = showBelow
          ? ((coords.y + 42) / 800) * 100
          : ((coords.y - 44) / 800) * 100;

        return (
          <div
            className={`pointer-events-none absolute z-40 -translate-x-1/2 ${
              showBelow ? '' : '-translate-y-full'
            }`}
            style={{ left: `${leftPct}%`, top: `${topPct}%` }}
          >
            <div
              className={`rounded-xl px-2.5 py-1 text-xs font-bold shadow-lg whitespace-nowrap ring-2 ring-[#262421] ${
                boardBubble.tone === 'correct'
                  ? 'bg-[#81B64C] text-white'
                  : 'bg-[#EB5E49] text-white'
              }`}
            >
              {boardBubble.text}
            </div>
          </div>
        );
      })()}

      {/* Layer z-50: Floating Dragged Piece */}
      {dragState?.started && (
        <div
          className="pointer-events-none fixed z-50 h-14 w-14 -translate-x-1/2 -translate-y-1/2 scale-110"
          style={{ left: dragState.x, top: dragState.y }}
        >
          <ChessPieceSvg type={dragState.piece.type} color={dragState.piece.color} />
        </div>
      )}

      {/* Promotion Picker Overlay */}
      {pendingPromotion && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-xs">
          <div className="flex items-center gap-2 rounded-2xl border border-white/15 bg-[#312E2B] p-3 shadow-2xl">
            {(['q', 'r', 'b', 'n'] as PieceType[]).map((promo) => (
              <button
                key={promo}
                type="button"
                onClick={() => {
                  onMove?.(pendingPromotion.from, pendingPromotion.to, promo);
                  setPendingPromotion(null);
                }}
                className="flex h-14 w-14 items-center justify-center rounded-xl border border-white/10 bg-[#3C3A37] p-2 hover:bg-[#484541] active:scale-95 transition-transform"
              >
                <ChessPieceSvg type={promo} color={pendingPromotion.color} />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="ml-1 px-2.5 py-2 text-xs font-medium text-slate-400 hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
