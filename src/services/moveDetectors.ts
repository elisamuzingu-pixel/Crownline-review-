import { Chess, type Square } from 'chess.js';
import type {
  EngineEval,
  MoveClassification,
  PieceColor,
  PieceType,
} from '../types/chess';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

export const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

export const PIECE_NAMES: Record<PieceType, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

export interface AttackSource {
  square: Square;
  piece: PieceType;
  color: PieceColor;
}

export interface SquareAttackInfo {
  w: AttackSource[];
  b: AttackSource[];
}

export type AttackMap = Record<Square, SquareAttackInfo>;

export interface PinOrSkewer {
  kind: 'absolute_pin' | 'relative_pin' | 'skewer';
  attackerSquare: Square;
  attackerPiece: PieceType;
  frontSquare: Square;
  frontPiece: PieceType;
  backSquare: Square;
  backPiece: PieceType;
}

export interface ForkMotif {
  attackerSquare: Square;
  attackerPiece: PieceType;
  undefendedCount: number;
  targets: { square: Square; piece: PieceType; defended: boolean }[];
}

export interface DiscoveredMotif {
  isCheck: boolean;
  unblockedSquare: Square;
  unblockedPiece: PieceType;
  targetSquare: Square;
  targetPiece: PieceType;
  targetDefended: boolean;
}

export interface HangingMotif {
  square: Square;
  piece: PieceType;
  attackersCount: number;
  defendersCount: number;
}

export interface RefutationResult {
  hungPiece: PieceType | null;
  hungSquare: Square | null;
  netMaterialLost: number;
  opponentTactic:
    | 'fork'
    | 'pin'
    | 'skewer'
    | 'discovered attack'
    | 'double check'
    | 'back-rank'
    | null;
}

export interface CandidateTacticMove {
  uci: string;
  san: string;
  fenAfter: string;
  motifLabel: string;
  motifKind:
    | 'double check'
    | 'double attack'
    | 'back-rank strike'
    | 'fork'
    | 'discovered check'
    | 'discovered attack'
    | 'skewer'
    | 'pin'
    | 'winning capture';
  hasUndefendedTarget: boolean;
  priorityScore: number;
  report: DetectorReport;
}

export interface TwoLineComparison {
  bestLineTacticLabel: string | null;
  bestLineClause: string | null;
  bestLineIsTactical: boolean;
  bestLinePositionalReason: string | null;
  yourLineOppReplySan: string | null;
  yourLineThreatClause: string | null;
}

export interface DetectorReport {
  // 1. Material
  hangingOwnPieces: HangingMotif[];
  pvHungPiece: { piece: PieceType; square: Square; netLoss: number } | null;
  isSacrificeCandidate: boolean;
  sacrificeOpensKing: boolean;
  wonMaterial: boolean;
  // 2. Mate
  missedMateIn: number | null;
  foundMateIn: number | null;
  blunderedMateIn: number | null;
  // 3. Tactics
  forks: ForkMotif[];
  pins: PinOrSkewer[];
  skewers: PinOrSkewer[];
  discovered: DiscoveredMotif[];
  isDoubleAttack: boolean;
  isDoubleCheck: boolean;
  isBackRank: boolean;
  tacticVerified?: boolean;
  allowsOpponentTactic:
    | 'fork'
    | 'pin'
    | 'skewer'
    | 'discovered attack'
    | 'double check'
    | 'back-rank'
    | null;
  // 4. Pawn structure
  createdDoubledPawn: boolean;
  createdIsolatedPawn: boolean;
  createdBackwardPawn: boolean;
  weakenedKingShield: boolean;
  weaknessSquare: Square | null;
  // 5. King safety
  kingDangerDelta: number;
  castled: boolean;
  kingExposed: boolean;
  // 6. Opening development
  developedMinorPiece: boolean;
  undevelopedMinorCount: number;
  controlsCenter: boolean;
  movedSamePieceTwice: boolean;
  queenOutEarly: boolean;
  flankPawnNoDev: boolean;
  // 7. Endgame
  isEndgame: boolean;
  pushedPassedPawn: boolean;
  passedPawnSquare: Square | null;
  kingActivated: boolean;
  kingTooPassive: boolean;
  rookOn7th: boolean;
  hasOpposition: boolean;
  // Summary tags
  tags: string[];
}

function sqCoords(sq: string): { f: number; r: number } {
  return {
    f: FILES.indexOf(sq[0] as (typeof FILES)[number]),
    r: RANKS.indexOf(sq[1] as (typeof RANKS)[number]),
  };
}

function coordsToSq(f: number, r: number): Square | null {
  if (f < 0 || f > 7 || r < 0 || r > 7) return null;
  return `${FILES[f]}${RANKS[r]}` as Square;
}

export function evalToMoverCp(ev: EngineEval, color: PieceColor): number {
  const mult = color === 'w' ? 1 : -1;
  if (ev.type === 'mate') {
    const abs = Math.max(1, Math.abs(ev.value));
    const mag = 10000 - abs * 10;
    return (ev.value > 0 ? mag : -mag) * mult;
  }
  return ev.value * mult;
}

function pickVariant(options: readonly string[], seed: number): string {
  if (options.length === 0) return '';
  const idx = Math.abs(seed) % options.length;
  return options[idx];
}

const DIAG_DIRS: readonly [number, number][] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

const ORTHO_DIRS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const KNIGHT_JUMPS: readonly [number, number][] = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];

const KING_STEPS: readonly [number, number][] = [
  [1, 1],
  [1, 0],
  [1, -1],
  [0, 1],
  [0, -1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

/**
 * Builds an explicit 64-square Attack Map for both colors in one pass.
 */
export function buildAttackMap(chess: Chess): AttackMap {
  const map = {} as AttackMap;
  for (const f of FILES) {
    for (const r of RANKS) {
      map[`${f}${r}` as Square] = { w: [], b: [] };
    }
  }

  const board = chess.board();
  for (let rIdx = 0; rIdx < 8; rIdx++) {
    for (let fIdx = 0; fIdx < 8; fIdx++) {
      const cell = board[rIdx][fIdx];
      if (!cell) continue;

      const src: AttackSource = {
        square: cell.square,
        piece: cell.type,
        color: cell.color,
      };
      const { f, r } = sqCoords(cell.square);

      if (cell.type === 'p') {
        const dir = cell.color === 'w' ? 1 : -1;
        for (const df of [-1, 1]) {
          const targetSq = coordsToSq(f + df, r + dir);
          if (targetSq) map[targetSq][cell.color].push(src);
        }
      } else if (cell.type === 'n') {
        for (const [df, dr] of KNIGHT_JUMPS) {
          const targetSq = coordsToSq(f + df, r + dr);
          if (targetSq) map[targetSq][cell.color].push(src);
        }
      } else if (cell.type === 'k') {
        for (const [df, dr] of KING_STEPS) {
          const targetSq = coordsToSq(f + df, r + dr);
          if (targetSq) map[targetSq][cell.color].push(src);
        }
      } else {
        const dirs =
          cell.type === 'b'
            ? DIAG_DIRS
            : cell.type === 'r'
            ? ORTHO_DIRS
            : [...DIAG_DIRS, ...ORTHO_DIRS];

        for (const [df, dr] of dirs) {
          for (let step = 1; step < 8; step++) {
            const targetSq = coordsToSq(f + df * step, r + dr * step);
            if (!targetSq) break;
            map[targetSq][cell.color].push(src);
            if (chess.get(targetSq)) break;
          }
        }
      }
    }
  }

  return map;
}

export function countMaterialForSide(chess: Chess, color: PieceColor): number {
  let total = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.color === color && cell.type !== 'k') {
        total += PIECE_VALUES[cell.type];
      }
    }
  }
  return total;
}

export function countNonKingPiecesFromBoard(chess: Chess): number {
  let count = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.type !== 'k') count++;
    }
  }
  return count;
}

function findKingSquare(chess: Chess, color: PieceColor): Square | null {
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.color === color && cell.type === 'k') {
        return cell.square;
      }
    }
  }
  return null;
}

/**
 * B & C) Pure ray-casting detector for Pins & Skewers created by `moverColor`'s sliding pieces.
 * Fixed:
 * - Excludes mere pawns as front pinned pieces
 * - Relative pin requires `backVal > attackerVal || !backDefended` (Queen does NOT pin Bishop to defended Rook!)
 * - Rejects fake pins where `frontOpp` can profitably capture an undefended or higher-value `attacker`
 */
function detectPinsAndSkewersRaw(
  chess: Chess,
  map: AttackMap,
  moverColor: PieceColor
): { pins: PinOrSkewer[]; skewers: PinOrSkewer[] } {
  const pins: PinOrSkewer[] = [];
  const skewers: PinOrSkewer[] = [];
  const oppColor: PieceColor = moverColor === 'w' ? 'b' : 'w';

  const board = chess.board();
  for (let rIdx = 0; rIdx < 8; rIdx++) {
    for (let fIdx = 0; fIdx < 8; fIdx++) {
      const piece = board[rIdx][fIdx];
      if (!piece || piece.color !== moverColor) continue;
      if (piece.type !== 'b' && piece.type !== 'r' && piece.type !== 'q') continue;

      const dirs =
        piece.type === 'b'
          ? DIAG_DIRS
          : piece.type === 'r'
          ? ORTHO_DIRS
          : [...DIAG_DIRS, ...ORTHO_DIRS];

      const attackerSq = piece.square;
      const attackerVal = PIECE_VALUES[piece.type];
      const attackerDefended = map[attackerSq][moverColor].length > 0;
      const start = sqCoords(attackerSq);

      for (const [df, dr] of dirs) {
        let firstOpp: { sq: Square; type: PieceType } | null = null;
        let secondOpp: { sq: Square; type: PieceType } | null = null;
        let blockedByOwn = false;

        for (let step = 1; step < 8; step++) {
          const sq = coordsToSq(start.f + df * step, start.r + dr * step);
          if (!sq) break;
          const occ = chess.get(sq);
          if (!occ) continue;

          if (occ.color === moverColor) {
            if (!firstOpp) blockedByOwn = true;
            break;
          }

          if (!firstOpp) {
            firstOpp = { sq, type: occ.type };
          } else {
            secondOpp = { sq, type: occ.type };
            break;
          }
        }

        if (blockedByOwn || !firstOpp || !secondOpp) continue;

        const frontVal = PIECE_VALUES[firstOpp.type];
        const backVal = PIECE_VALUES[secondOpp.type];
        const backDefended = map[secondOpp.sq][oppColor].length > 0;
        const frontAttacksAttacker = map[attackerSq][oppColor].some(
          (a) => a.square === firstOpp!.sq
        );

        // If front piece can profitably capture the attacker, it isn't pinned
        const frontCanTakeAttackerProfitably =
          frontAttacksAttacker &&
          secondOpp.type !== 'k' &&
          (!attackerDefended || attackerVal > frontVal);

        // Absolute pin: non-pawn front piece pinned to King
        if (secondOpp.type === 'k' && firstOpp.type !== 'p') {
          if (frontAttacksAttacker && !attackerDefended) {
            continue;
          }
          pins.push({
            kind: 'absolute_pin',
            attackerSquare: attackerSq,
            attackerPiece: piece.type,
            frontSquare: firstOpp.sq,
            frontPiece: firstOpp.type,
            backSquare: secondOpp.sq,
            backPiece: secondOpp.type,
          });
        } else if (
          firstOpp.type !== 'p' &&
          backVal > frontVal &&
          backVal >= 5 &&
          frontVal >= 3 &&
          (backVal > attackerVal || !backDefended) &&
          !frontCanTakeAttackerProfitably
        ) {
          pins.push({
            kind: 'relative_pin',
            attackerSquare: attackerSq,
            attackerPiece: piece.type,
            frontSquare: firstOpp.sq,
            frontPiece: firstOpp.type,
            backSquare: secondOpp.sq,
            backPiece: secondOpp.type,
          });
        } else if (
          (firstOpp.type === 'k' ||
            firstOpp.type === 'q' ||
            (firstOpp.type === 'r' && attackerVal <= 3)) &&
          backVal >= 3 &&
          frontVal > backVal
        ) {
          skewers.push({
            kind: 'skewer',
            attackerSquare: attackerSq,
            attackerPiece: piece.type,
            frontSquare: firstOpp.sq,
            frontPiece: firstOpp.type,
            backSquare: secondOpp.sq,
            backPiece: secondOpp.type,
          });
        }
      }
    }
  }

  return { pins, skewers };
}

function detectNewPinsAndSkewers(
  chessBefore: Chess,
  mapBefore: AttackMap,
  chessAfter: Chess,
  mapAfter: AttackMap,
  moverColor: PieceColor
): { pins: PinOrSkewer[]; skewers: PinOrSkewer[] } {
  const before = detectPinsAndSkewersRaw(chessBefore, mapBefore, moverColor);
  const after = detectPinsAndSkewersRaw(chessAfter, mapAfter, moverColor);

  const sameMotif = (a: PinOrSkewer, b: PinOrSkewer) =>
    a.kind === b.kind &&
    a.attackerSquare === b.attackerSquare &&
    a.frontSquare === b.frontSquare &&
    a.backSquare === b.backSquare;

  return {
    pins: after.pins.filter((p) => !before.pins.some((bp) => sameMotif(p, bp))),
    skewers: after.skewers.filter((s) => !before.skewers.some((bs) => sameMotif(s, bs))),
  };
}

/**
 * Checks if `targetSq` (or any defender of `targetSq` for `defenderColor`) is currently pinned
 * to a King or Queen by the opposing color.
 */
function findPinExploitOnSquare(
  chess: Chess,
  map: AttackMap,
  targetSq: Square,
  defenderColor: PieceColor
): { pinnedPiece: PieceType; pinnedSquare: Square; backPiece: PieceType } | null {
  const oppColor: PieceColor = defenderColor === 'w' ? 'b' : 'w';
  const { pins } = detectPinsAndSkewersRaw(chess, map, oppColor);

  // 1. Target itself is pinned
  const directPin = pins.find((p) => p.frontSquare === targetSq);
  if (directPin) {
    return {
      pinnedPiece: directPin.frontPiece,
      pinnedSquare: directPin.frontSquare,
      backPiece: directPin.backPiece,
    };
  }

  // 2. A defender of `targetSq` is pinned to King or Queen
  const defenders = map[targetSq][defenderColor];
  for (const def of defenders) {
    const defPin = pins.find((p) => p.frontSquare === def.square);
    if (defPin) {
      return {
        pinnedPiece: defPin.frontPiece,
        pinnedSquare: defPin.frontSquare,
        backPiece: defPin.backPiece,
      };
    }
  }

  return null;
}

/**
 * A) Fork Detector using the 64-square AttackMap.
 */
function detectForksFromBoard(
  chess: Chess,
  attackMap: AttackMap,
  moverColor: PieceColor,
  onlySquare?: Square
): ForkMotif[] {
  const oppColor: PieceColor = moverColor === 'w' ? 'b' : 'w';
  const targetsByAttacker = new Map<
    Square,
    {
      attackerPiece: PieceType;
      targets: { square: Square; piece: PieceType; defended: boolean }[];
    }
  >();

  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== oppColor || cell.type === 'p') continue;
      const defended = attackMap[cell.square][oppColor].length > 0;
      const attackers = attackMap[cell.square][moverColor];

      for (const att of attackers) {
        if (onlySquare && att.square !== onlySquare) continue;
        const credible =
          cell.type === 'k' ||
          !defended ||
          PIECE_VALUES[cell.type] > PIECE_VALUES[att.piece] ||
          (PIECE_VALUES[cell.type] >= 3 && PIECE_VALUES[att.piece] <= 3);
        if (!credible) continue;

        let entry = targetsByAttacker.get(att.square);
        if (!entry) {
          entry = { attackerPiece: att.piece, targets: [] };
          targetsByAttacker.set(att.square, entry);
        }
        entry.targets.push({
          square: cell.square,
          piece: cell.type,
          defended,
        });
      }
    }
  }

  const forks: ForkMotif[] = [];

  for (const [attackerSquare, entry] of targetsByAttacker.entries()) {
    if (entry.targets.length < 2) continue;

    const sortedTargets = [...entry.targets].sort((a, b) => {
      const score = (t: { piece: PieceType; defended: boolean }) =>
        (t.piece === 'k' ? 1000 : 0) +
        PIECE_VALUES[t.piece] * 10 +
        (!t.defended ? 5 : 0);
      return score(b) - score(a);
    });

    const hasKing = sortedTargets.some((t) => t.piece === 'k');
    const undefendedCount = sortedTargets.filter((t) => !t.defended).length;
    const totalVal = sortedTargets.reduce((sum, t) => sum + PIECE_VALUES[t.piece], 0);

    const meetsValueThreshold =
      hasKing ||
      totalVal >= 8 ||
      (entry.attackerPiece === 'p' && totalVal >= 6) ||
      (undefendedCount >= 2 && totalVal >= 6);

    if (!meetsValueThreshold) continue;

    const remaining = sortedTargets.slice(1);
    const hasProfitableSecondTarget = remaining.some(
      (t) =>
        !t.defended || PIECE_VALUES[t.piece] > PIECE_VALUES[entry.attackerPiece]
    );
    if (!hasProfitableSecondTarget) continue;

    forks.push({
      attackerSquare,
      attackerPiece: entry.attackerPiece,
      undefendedCount,
      targets: sortedTargets,
    });
  }

  return forks.sort((a, b) => {
    const scoreFork = (f: ForkMotif) =>
      (f.targets.some((t) => t.piece === 'k') ? 100 : 0) +
      f.undefendedCount * 20 +
      f.targets.reduce((acc, t) => acc + PIECE_VALUES[t.piece], 0);
    return scoreFork(b) - scoreFork(a);
  });
}

function detectNewForks(
  chessBefore: Chess,
  mapBefore: AttackMap,
  chessAfter: Chess,
  mapAfter: AttackMap,
  movedTo: Square,
  moverColor: PieceColor
): ForkMotif[] {
  const forksBefore = detectForksFromBoard(chessBefore, mapBefore, moverColor);
  const forksAfter = detectForksFromBoard(chessAfter, mapAfter, moverColor);

  return forksAfter.filter((fa) => {
    if (fa.attackerSquare === movedTo) return true;
    const prev = forksBefore.find((fb) => fb.attackerSquare === fa.attackerSquare);
    if (!prev) return true;
    return fa.targets.some(
      (t) => !prev.targets.some((pt) => pt.square === t.square)
    );
  });
}

/**
 * D) Discovered Attack & Discovered Check Detector using BEFORE and AFTER Attack Maps.
 */
function detectDiscoveredAttacks(
  mapBefore: AttackMap,
  chessAfter: Chess,
  mapAfter: AttackMap,
  movedFrom: Square,
  movedTo: Square,
  movedPiece: PieceType,
  moverColor: PieceColor
): DiscoveredMotif[] {
  const oppColor: PieceColor = moverColor === 'w' ? 'b' : 'w';
  const discovered: DiscoveredMotif[] = [];

  const isCastle =
    movedPiece === 'k' &&
    Math.abs(sqCoords(movedFrom).f - sqCoords(movedTo).f) === 2;
  let castledRookTo: Square | null = null;
  if (isCastle) {
    const rank = moverColor === 'w' ? '1' : '8';
    castledRookTo =
      movedTo[0] === 'g' ? (`f${rank}` as Square) : (`d${rank}` as Square);
  }

  for (const row of chessAfter.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== oppColor || cell.type === 'p') continue;

      const attackersAfter = mapAfter[cell.square][moverColor];
      const attackersBefore = mapBefore[cell.square][moverColor];
      const targetDefended = mapAfter[cell.square][oppColor].length > 0;

      for (const att of attackersAfter) {
        if (
          att.square === movedTo ||
          att.square === movedFrom ||
          att.square === castledRookTo
        ) {
          continue;
        }
        const existedBefore = attackersBefore.some(
          (b) => b.square === att.square && b.piece === att.piece
        );
        if (existedBefore) continue;

        if (att.piece === 'b' || att.piece === 'r' || att.piece === 'q') {
          if (
            cell.type === 'k' ||
            !targetDefended ||
            PIECE_VALUES[cell.type] > PIECE_VALUES[att.piece]
          ) {
            discovered.push({
              isCheck: cell.type === 'k',
              unblockedSquare: att.square,
              unblockedPiece: att.piece,
              targetSquare: cell.square,
              targetPiece: cell.type,
              targetDefended,
            });
          }
        }
      }
    }
  }

  return discovered.sort((a, b) => {
    const scoreDisc = (d: DiscoveredMotif) =>
      (d.isCheck ? 1000 : 0) +
      (!d.targetDefended ? 20 : 0) +
      PIECE_VALUES[d.targetPiece];
    return scoreDisc(b) - scoreDisc(a);
  });
}

function detectBackRankMotif(
  chessAfter: Chess,
  movedTo: Square,
  moverColor: PieceColor
): boolean {
  const moverPiece = chessAfter.get(movedTo);
  if (!moverPiece || (moverPiece.type !== 'r' && moverPiece.type !== 'q')) {
    return false;
  }
  const oppColor: PieceColor = moverColor === 'w' ? 'b' : 'w';
  const oppBackRank = oppColor === 'w' ? '1' : '8';
  const oppShieldRank = oppColor === 'w' ? '2' : '7';
  const oppKingSq = findKingSquare(chessAfter, oppColor);
  if (!oppKingSq || oppKingSq[1] !== oppBackRank || movedTo[1] !== oppBackRank) {
    return false;
  }
  if (!chessAfter.inCheck()) return false;

  const { f } = sqCoords(oppKingSq);
  let boxedInPawns = 0;
  for (let df = -1; df <= 1; df++) {
    const fIdx = f + df;
    if (fIdx < 0 || fIdx > 7) continue;
    const shieldSq = `${FILES[fIdx]}${oppShieldRank}` as Square;
    const occ = chessAfter.get(shieldSq);
    if (occ && occ.color === oppColor && occ.type === 'p') boxedInPawns++;
  }
  return boxedInPawns >= 2;
}

/**
 * 1. Material PV Detector: Simulates Stockfish's best refutation PV from `fenAfter` (first 4 plies)
 */
export function inspectOpponentRefutationLine(
  fenAfter: string,
  oppPvUci: string[] | undefined,
  moverColor: PieceColor
): RefutationResult {
  const empty: RefutationResult = {
    hungPiece: null,
    hungSquare: null,
    netMaterialLost: 0,
    opponentTactic: null,
  };
  if (!oppPvUci || oppPvUci.length === 0) return empty;

  try {
    const oppColor: PieceColor = moverColor === 'w' ? 'b' : 'w';
    const sim = new Chess(fenAfter);
    const maxPlies = Math.min(4, oppPvUci.length);

    let oppGain = 0;
    let moverRecapture = 0;
    let firstLostPiece: { piece: PieceType; square: Square } | null = null;
    let oppTactic: RefutationResult['opponentTactic'] = null;

    for (let i = 0; i < maxPlies; i++) {
      const uci = oppPvUci[i];
      if (!uci || uci.length < 4) break;
      const beforeChess = new Chess(sim.fen());
      const mv = sim.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: uci.length > 4 ? (uci[4] as PieceType) : undefined,
      });
      if (!mv) break;

      if (i === 0 && mv.color === oppColor) {
        const mapBefore = buildAttackMap(beforeChess);
        const mapAfter = buildAttackMap(sim);
        const oppForks = detectNewForks(
          beforeChess,
          mapBefore,
          sim,
          mapAfter,
          mv.to,
          oppColor
        );
        const { pins, skewers } = detectNewPinsAndSkewers(
          beforeChess,
          mapBefore,
          sim,
          mapAfter,
          oppColor
        );
        const oppDisc = detectDiscoveredAttacks(
          mapBefore,
          sim,
          mapAfter,
          mv.from,
          mv.to,
          mv.piece,
          oppColor
        );
        const oppBackRank = detectBackRankMotif(sim, mv.to, oppColor);
        const moverKingSq = findKingSquare(sim, moverColor);
        const oppDoubleCheck = Boolean(
          moverKingSq && mapAfter[moverKingSq][oppColor].length >= 2
        );

        if (oppDoubleCheck) oppTactic = 'double check';
        else if (oppBackRank) oppTactic = 'back-rank';
        else if (oppForks.length > 0) oppTactic = 'fork';
        else if (oppDisc.length > 0) oppTactic = 'discovered attack';
        else if (skewers.length > 0) oppTactic = 'skewer';
        else if (pins.length > 0) oppTactic = 'pin';
      }

      if (mv.color === oppColor && mv.captured) {
        const val = PIECE_VALUES[mv.captured];
        oppGain += val;
        if (!firstLostPiece || val > PIECE_VALUES[firstLostPiece.piece]) {
          firstLostPiece = { piece: mv.captured, square: mv.to };
        }
      } else if (mv.color === moverColor && mv.captured) {
        moverRecapture += PIECE_VALUES[mv.captured];
      }
    }

    const netLoss = oppGain - moverRecapture;
    if (netLoss >= 2 && firstLostPiece) {
      return {
        hungPiece: firstLostPiece.piece,
        hungSquare: firstLostPiece.square,
        netMaterialLost: netLoss,
        opponentTactic: oppTactic,
      };
    }

    return {
      hungPiece: null,
      hungSquare: null,
      netMaterialLost: Math.max(0, netLoss),
      opponentTactic: oppTactic,
    };
  } catch {
    return empty;
  }
}

export function computePvNetMaterialGain(
  fen: string,
  pvUci: string[] | undefined,
  moverColor: PieceColor
): number {
  if (!pvUci || pvUci.length === 0) return 0;
  try {
    const sim = new Chess(fen);
    let moverCapture = 0;
    let oppCapture = 0;
    const maxPlies = Math.min(4, pvUci.length);
    for (let i = 0; i < maxPlies; i++) {
      const uci = pvUci[i];
      if (!uci || uci.length < 4) break;
      const mv = sim.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: uci.length > 4 ? (uci[4] as PieceType) : undefined,
      });
      if (!mv) break;
      if (mv.captured) {
        if (mv.color === moverColor) moverCapture += PIECE_VALUES[mv.captured];
        else oppCapture += PIECE_VALUES[mv.captured];
      }
    }
    return moverCapture - oppCapture;
  } catch {
    return 0;
  }
}

function detectHangingPieces(
  chessAfter: Chess,
  mapAfter: AttackMap,
  color: PieceColor
): HangingMotif[] {
  const oppColor: PieceColor = color === 'w' ? 'b' : 'w';
  const hanging: HangingMotif[] = [];

  for (const row of chessAfter.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== color || cell.type === 'k' || cell.type === 'p') {
        continue;
      }
      const attackers = mapAfter[cell.square][oppColor];
      if (attackers.length === 0) continue;

      const defenders = mapAfter[cell.square][color];
      let minAttackerVal = 99;
      for (const att of attackers) {
        minAttackerVal = Math.min(minAttackerVal, PIECE_VALUES[att.piece]);
      }

      if (defenders.length === 0 || minAttackerVal < PIECE_VALUES[cell.type]) {
        hanging.push({
          square: cell.square,
          piece: cell.type,
          attackersCount: attackers.length,
          defendersCount: defenders.length,
        });
      }
    }
  }

  return hanging.sort((a, b) => PIECE_VALUES[b.piece] - PIECE_VALUES[a.piece]);
}

function getPawnFileCounts(chess: Chess, color: PieceColor): number[] {
  const counts = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.color === color && cell.type === 'p') {
        const f = FILES.indexOf(cell.square[0] as (typeof FILES)[number]);
        if (f >= 0) counts[f]++;
      }
    }
  }
  return counts;
}

function findDoubledSquares(chess: Chess, color: PieceColor): Square[] {
  const byFile: Square[][] = [[], [], [], [], [], [], [], []];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.color === color && cell.type === 'p') {
        const f = FILES.indexOf(cell.square[0] as (typeof FILES)[number]);
        if (f >= 0) byFile[f].push(cell.square);
      }
    }
  }
  const out: Square[] = [];
  for (const arr of byFile) {
    if (arr.length >= 2) out.push(arr[arr.length - 1]);
  }
  return out;
}

function findIsolatedSquares(chess: Chess, color: PieceColor): Square[] {
  const counts = getPawnFileCounts(chess, color);
  const out: Square[] = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.color === color && cell.type === 'p') {
        const f = FILES.indexOf(cell.square[0] as (typeof FILES)[number]);
        const left = f > 0 ? counts[f - 1] : 0;
        const right = f < 7 ? counts[f + 1] : 0;
        if (left === 0 && right === 0) out.push(cell.square);
      }
    }
  }
  return out;
}

function findBackwardSquares(chess: Chess, color: PieceColor): Square[] {
  const myPawns: { sq: Square; f: number; r: number }[] = [];
  const oppPawns: { f: number; r: number }[] = [];

  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.type !== 'p') continue;
      const { f, r } = sqCoords(cell.square);
      if (cell.color === color) myPawns.push({ sq: cell.square, f, r });
      else oppPawns.push({ f, r });
    }
  }

  const backward: Square[] = [];
  const dir = color === 'w' ? 1 : -1;

  for (const p of myPawns) {
    const hasSupport = myPawns.some(
      (other) =>
        Math.abs(other.f - p.f) === 1 &&
        (color === 'w' ? other.r <= p.r : other.r >= p.r)
    );
    if (hasSupport) continue;

    const stopR = p.r + dir;
    if (stopR < 0 || stopR > 7) continue;
    const stopControlledByOppPawn = oppPawns.some(
      (op) => Math.abs(op.f - p.f) === 1 && op.r === stopR + dir
    );
    if (stopControlledByOppPawn) {
      backward.push(p.sq);
    }
  }
  return backward;
}

function computeKingDanger(
  chess: Chess,
  map: AttackMap,
  color: PieceColor
): number {
  const kSq = findKingSquare(chess, color);
  if (!kSq) return 0;
  const oppColor: PieceColor = color === 'w' ? 'b' : 'w';
  const { f, r } = sqCoords(kSq);

  let attackers = 0;
  let defenders = 0;

  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      const sq = coordsToSq(f + df, r + dr);
      if (!sq) continue;
      attackers += map[sq][oppColor].length;
      defenders += map[sq][color].length;
    }
  }
  return attackers - defenders;
}

function isPassedPawn(chess: Chess, sq: Square, color: PieceColor): boolean {
  const oppColor: PieceColor = color === 'w' ? 'b' : 'w';
  const { f, r } = sqCoords(sq);
  const dir = color === 'w' ? 1 : -1;

  for (let step = r + dir; step >= 0 && step <= 7; step += dir) {
    for (let df = -1; df <= 1; df++) {
      const checkSq = coordsToSq(f + df, step);
      if (!checkSq) continue;
      const occ = chess.get(checkSq);
      if (occ && occ.color === oppColor && occ.type === 'p') {
        return false;
      }
    }
  }
  return true;
}

function countUndevelopedMinors(chess: Chess, color: PieceColor): number {
  const backRank = color === 'w' ? '1' : '8';
  const startSquares: Square[] = [
    `b${backRank}`,
    `c${backRank}`,
    `f${backRank}`,
    `g${backRank}`,
  ] as Square[];
  let count = 0;
  for (const sq of startSquares) {
    const occ = chess.get(sq);
    if (occ && occ.color === color && (occ.type === 'n' || occ.type === 'b')) {
      count++;
    }
  }
  return count;
}

/**
 * Runs all 7 detectors on a single move transition (`fenBefore` -> `fenAfter`).
 */
export function runAllMoveDetectors(params: {
  fenBefore: string;
  fenAfter: string;
  from: Square;
  to: Square;
  piece: PieceType;
  color: PieceColor;
  captured?: PieceType;
  ply: number;
  evalBefore: EngineEval;
  evalAfter: EngineEval;
  bestEval: EngineEval;
  oppBestLineUci?: string[];
  previousMovedSquares?: Square[];
  precomputedBefore?: { chess: Chess; map: AttackMap };
  precomputedAfter?: { chess: Chess; map: AttackMap };
}): DetectorReport {
  const {
    fenBefore,
    fenAfter,
    from,
    to,
    piece,
    color,
    captured,
    ply,
    evalBefore,
    evalAfter,
    bestEval,
    oppBestLineUci,
    previousMovedSquares = [],
    precomputedBefore,
    precomputedAfter,
  } = params;

  const chessBefore = precomputedBefore?.chess ?? new Chess(fenBefore);
  const mapBefore = precomputedBefore?.map ?? buildAttackMap(chessBefore);
  const chessAfter = precomputedAfter?.chess ?? new Chess(fenAfter);
  const mapAfter = precomputedAfter?.map ?? buildAttackMap(chessAfter);
  const oppColor: PieceColor = color === 'w' ? 'b' : 'w';

  // 1. Material & Sacrifice Detector
  const hangingOwnPieces = detectHangingPieces(chessAfter, mapAfter, color);
  const pvRefutation = inspectOpponentRefutationLine(fenAfter, oppBestLineUci, color);
  const pvHungPiece =
    pvRefutation.hungPiece && pvRefutation.hungSquare
      ? {
          piece: pvRefutation.hungPiece,
          square: pvRefutation.hungSquare,
          netLoss: pvRefutation.netMaterialLost,
        }
      : null;

  const movedPieceHanging = hangingOwnPieces.some((h) => h.square === to);
  const matDiffBefore =
    countMaterialForSide(chessBefore, color) -
    countMaterialForSide(chessBefore, oppColor);
  const matDiffAfter =
    countMaterialForSide(chessAfter, color) -
    countMaterialForSide(chessAfter, oppColor);

  const isSacrificeCandidate =
    !chessAfter.isCheckmate() &&
    ((movedPieceHanging &&
      PIECE_VALUES[piece] >= 3 &&
      (!captured || PIECE_VALUES[captured] < PIECE_VALUES[piece])) ||
      (hangingOwnPieces.some((h) => PIECE_VALUES[h.piece] >= 3) && !captured));

  const oppKingSq = findKingSquare(chessAfter, oppColor);
  const sacrificeOpensKing = Boolean(
    isSacrificeCandidate &&
      oppKingSq &&
      Math.abs(sqCoords(to).f - sqCoords(oppKingSq).f) <= 2 &&
      Math.abs(sqCoords(to).r - sqCoords(oppKingSq).r) <= 2
  );

  const wonMaterial = matDiffAfter > matDiffBefore;

  // 2. Mate Detector
  const bestIsMoverMate =
    bestEval.type === 'mate' &&
    ((color === 'w' && bestEval.value > 0) || (color === 'b' && bestEval.value < 0));
  const afterIsMoverMate =
    evalAfter.type === 'mate' &&
    ((color === 'w' && evalAfter.value > 0) || (color === 'b' && evalAfter.value < 0));
  const afterIsOppMate =
    evalAfter.type === 'mate' &&
    ((color === 'w' && evalAfter.value < 0) || (color === 'b' && evalAfter.value > 0));
  const bestIsOppMate =
    bestEval.type === 'mate' &&
    ((color === 'w' && bestEval.value < 0) || (color === 'b' && bestEval.value > 0));
  const beforeIsOppMate =
    evalBefore.type === 'mate' &&
    ((color === 'w' && evalBefore.value < 0) || (color === 'b' && evalBefore.value > 0));

  const missedMateIn =
    bestIsMoverMate && !afterIsMoverMate ? Math.abs(bestEval.value) : null;
  const foundMateIn =
    afterIsMoverMate && !chessAfter.isCheckmate()
      ? Math.abs(evalAfter.value)
      : chessAfter.isCheckmate()
      ? 1
      : null;
  const blunderedMateIn =
    afterIsOppMate && !bestIsOppMate && !beforeIsOppMate
      ? Math.abs(evalAfter.value)
      : null;

  // 3. Tactics Detector
  const forks = detectNewForks(
    chessBefore,
    mapBefore,
    chessAfter,
    mapAfter,
    to,
    color
  );
  const { pins, skewers } = detectNewPinsAndSkewers(
    chessBefore,
    mapBefore,
    chessAfter,
    mapAfter,
    color
  );
  const discovered = detectDiscoveredAttacks(
    mapBefore,
    chessAfter,
    mapAfter,
    from,
    to,
    piece,
    color
  );
  const isBackRank = detectBackRankMotif(chessAfter, to, color);

  let movedPieceAttacksTarget = false;
  for (const row of chessAfter.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== oppColor || cell.type === 'p') continue;
      const attackedByMoved = mapAfter[cell.square][color].some(
        (a) => a.square === to
      );
      if (!attackedByMoved) continue;
      const defended = mapAfter[cell.square][oppColor].length > 0;
      if (
        cell.type === 'k' ||
        !defended ||
        PIECE_VALUES[cell.type] >= 5 ||
        PIECE_VALUES[cell.type] > PIECE_VALUES[piece]
      ) {
        movedPieceAttacksTarget = true;
        break;
      }
    }
    if (movedPieceAttacksTarget) break;
  }

  const oppKingAttackers = oppKingSq ? mapAfter[oppKingSq][color] : [];
  const isDoubleCheck = oppKingAttackers.length >= 2;
  const isDoubleAttack = discovered.length > 0 && movedPieceAttacksTarget;

  // 4. Pawn Structure Detector
  const doubledBefore = findDoubledSquares(chessBefore, color);
  const doubledAfter = findDoubledSquares(chessAfter, color);
  const newDoubledSq =
    doubledAfter.length > doubledBefore.length
      ? doubledAfter.find((s) => !doubledBefore.includes(s)) || doubledAfter[0]
      : null;
  const createdDoubledPawn = doubledAfter.length > doubledBefore.length;

  const isoBefore = findIsolatedSquares(chessBefore, color);
  const isoAfter = findIsolatedSquares(chessAfter, color);
  const newIsoSq =
    isoAfter.length > isoBefore.length
      ? isoAfter.find((s) => !isoBefore.includes(s)) || isoAfter[0]
      : null;
  const createdIsolatedPawn = isoAfter.length > isoBefore.length;

  const backBefore = findBackwardSquares(chessBefore, color);
  const backAfter = findBackwardSquares(chessAfter, color);
  const newBackSq =
    backAfter.length > backBefore.length
      ? backAfter.find((s) => !backBefore.includes(s)) || backAfter[0]
      : null;
  const createdBackwardPawn = backAfter.length > backBefore.length;

  const kSqAfter = findKingSquare(chessAfter, color);
  let weakenedKingShield = false;
  if (piece === 'p' && kSqAfter) {
    const kFile = kSqAfter[0];
    const homeRank = color === 'w' ? '2' : '7';
    if (
      from[1] === homeRank &&
      (kFile === 'g' || kFile === 'h' || kFile === 'a' || kFile === 'b') &&
      Math.abs(
        FILES.indexOf(from[0] as (typeof FILES)[number]) -
          FILES.indexOf(kFile as (typeof FILES)[number])
      ) <= 1
    ) {
      weakenedKingShield = true;
    }
  }

  const weaknessSquare = weakenedKingShield
    ? to
    : newDoubledSq || newIsoSq || newBackSq || null;

  // 5. King Safety Detector
  const dangerBefore = computeKingDanger(chessBefore, mapBefore, color);
  const dangerAfter = computeKingDanger(chessAfter, mapAfter, color);
  const kingDangerDelta = dangerAfter - dangerBefore;
  const castled =
    piece === 'k' && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === 2;
  const nonKingCount = countNonKingPiecesFromBoard(chessAfter);
  const isEndgame =
    nonKingCount <= 10 || (nonKingCount <= 12 && !fenAfter.toLowerCase().includes('q'));
  const kingExposed =
    !isEndgame && (kingDangerDelta >= 2 || (weakenedKingShield && dangerAfter >= 1));

  // 6. Opening Development / Center Detector
  const isOpening = ply <= 22 && !isEndgame;
  const homeRank = color === 'w' ? '1' : '8';
  const undevelopedMinorCount = countUndevelopedMinors(chessAfter, color);
  const developedMinorPiece =
    isOpening && (piece === 'n' || piece === 'b') && from[1] === homeRank;
  const centerSquares: Square[] = ['e4', 'd4', 'e5', 'd5'];
  const controlsCenter =
    isOpening &&
    centerSquares.some(
      (csq) => to === csq || mapAfter[csq][color].some((a) => a.square === to)
    );
  const movedSamePieceTwice =
    isOpening &&
    !captured &&
    undevelopedMinorCount >= 2 &&
    previousMovedSquares.includes(from);
  const queenOutEarly =
    isOpening &&
    ply <= 16 &&
    piece === 'q' &&
    from[1] === homeRank &&
    undevelopedMinorCount >= 2;
  const flankPawnNoDev =
    isOpening &&
    ply >= 6 &&
    piece === 'p' &&
    (to[0] === 'a' || to[0] === 'h') &&
    undevelopedMinorCount >= 2;

  // 7. Endgame Detector
  const pushedPassedPawn =
    isEndgame && piece === 'p' && isPassedPawn(chessAfter, to, color);
  const passedPawnSquare = pushedPassedPawn ? to : null;

  const distFromCenter = (sq: Square) => {
    const { f, r } = sqCoords(sq);
    return Math.abs(f - 3.5) + Math.abs(r - 3.5);
  };
  let kingActivated = false;
  let kingTooPassive = false;
  if (isEndgame && piece === 'k') {
    const dBefore = distFromCenter(from);
    const dAfter = distFromCenter(to);
    if (dAfter < dBefore) kingActivated = true;
    else if (dAfter > dBefore && dAfter >= 3) kingTooPassive = true;
  }

  const target7thRank = color === 'w' ? '7' : '2';
  const rookOn7th = isEndgame && piece === 'r' && to[1] === target7thRank;

  let hasOpposition = false;
  if (isEndgame && piece === 'k') {
    const myK = findKingSquare(chessAfter, color);
    const oppK = findKingSquare(chessAfter, oppColor);
    if (myK && oppK) {
      const c1 = sqCoords(myK);
      const c2 = sqCoords(oppK);
      const df = Math.abs(c1.f - c2.f);
      const dr = Math.abs(c1.r - c2.r);
      if ((df === 0 && dr === 2) || (dr === 0 && df === 2)) {
        hasOpposition = true;
      }
    }
  }

  const tags: string[] = [];
  if (foundMateIn !== null)
    tags.push(foundMateIn === 1 ? 'Checkmate' : `Mate in ${foundMateIn}`);
  if (missedMateIn !== null) tags.push(`Missed Mate in ${missedMateIn}`);
  if (blunderedMateIn !== null) tags.push(`Allows Mate in ${blunderedMateIn}`);
  if (isDoubleCheck) tags.push('Double Check');
  else if (isDoubleAttack) tags.push('Double Attack');
  if (isBackRank) tags.push('Back-Rank');
  if (forks.length > 0) tags.push('Fork');
  if (discovered.length > 0) {
    tags.push(discovered.some((d) => d.isCheck) ? 'Discovered Check' : 'Discovered Attack');
  }
  if (skewers.length > 0) tags.push('Skewer');
  if (pins.length > 0) {
    tags.push(pins[0].kind === 'absolute_pin' ? 'Absolute Pin' : 'Pin');
  }
  if (castled) tags.push('Castled');
  if (kingExposed) tags.push('King Exposed');
  if (createdDoubledPawn) tags.push('Doubled Pawns');
  if (createdIsolatedPawn) tags.push('Isolated Pawn');
  if (createdBackwardPawn) tags.push('Backward Pawn');
  if (pushedPassedPawn) tags.push('Passed Pawn');
  if (rookOn7th) tags.push('Rook on 7th');
  if (kingActivated) tags.push('King Activity');
  if (hasOpposition) tags.push('Opposition');

  return {
    hangingOwnPieces,
    pvHungPiece,
    isSacrificeCandidate,
    sacrificeOpensKing,
    wonMaterial,
    missedMateIn,
    foundMateIn,
    blunderedMateIn,
    forks,
    pins,
    skewers,
    discovered,
    isDoubleAttack,
    isDoubleCheck,
    isBackRank,
    tacticVerified: true,
    allowsOpponentTactic: pvRefutation.opponentTactic,
    createdDoubledPawn,
    createdIsolatedPawn,
    createdBackwardPawn,
    weakenedKingShield,
    weaknessSquare,
    kingDangerDelta,
    castled,
    kingExposed,
    developedMinorPiece,
    undevelopedMinorCount,
    controlsCenter,
    movedSamePieceTwice,
    queenOutEarly,
    flankPawnNoDev,
    isEndgame,
    pushedPassedPawn,
    passedPawnSquare,
    kingActivated,
    kingTooPassive,
    rookOn7th,
    hasOpposition,
    tags: Array.from(new Set(tags)).slice(0, 4),
  };
}

function classifyReportTactic(
  report: DetectorReport,
  capturedPiece?: PieceType
): {
  hasTactic: boolean;
  motifLabel: string | null;
  motifKind: CandidateTacticMove['motifKind'] | null;
  hasUndefendedTarget: boolean;
  priorityScore: number;
} {
  if (report.isDoubleCheck) {
    return {
      hasTactic: true,
      motifLabel: 'double check',
      motifKind: 'double check',
      hasUndefendedTarget: true,
      priorityScore: 100,
    };
  }
  if (report.isBackRank) {
    return {
      hasTactic: true,
      motifLabel: 'back-rank strike',
      motifKind: 'back-rank strike',
      hasUndefendedTarget: true,
      priorityScore: 95,
    };
  }
  if (report.isDoubleAttack) {
    return {
      hasTactic: true,
      motifLabel: 'double attack',
      motifKind: 'double attack',
      hasUndefendedTarget: report.discovered.some((d) => !d.targetDefended),
      priorityScore: 92,
    };
  }
  if (report.forks.length > 0) {
    const f = report.forks[0];
    return {
      hasTactic: true,
      motifLabel: 'fork',
      motifKind: 'fork',
      hasUndefendedTarget: f.undefendedCount > 0 || f.targets.some((t) => t.piece === 'k'),
      priorityScore: 85 + f.undefendedCount * 5,
    };
  }
  if (report.discovered.length > 0) {
    const hasCheck = report.discovered.some((d) => d.isCheck);
    return {
      hasTactic: true,
      motifLabel: hasCheck ? 'discovered check' : 'discovered attack',
      motifKind: hasCheck ? 'discovered check' : 'discovered attack',
      hasUndefendedTarget: hasCheck || report.discovered.some((d) => !d.targetDefended),
      priorityScore: hasCheck ? 88 : 80,
    };
  }
  if (report.skewers.length > 0) {
    return {
      hasTactic: true,
      motifLabel: 'skewer',
      motifKind: 'skewer',
      hasUndefendedTarget: true,
      priorityScore: 76,
    };
  }
  if (report.pins.length > 0) {
    const isAbs = report.pins[0].kind === 'absolute_pin';
    return {
      hasTactic: true,
      motifLabel: 'pin',
      motifKind: 'pin',
      hasUndefendedTarget: isAbs,
      priorityScore: isAbs ? 68 : 60,
    };
  }
  if (capturedPiece && PIECE_VALUES[capturedPiece] >= 3) {
    return {
      hasTactic: true,
      motifLabel: `winning capture of the ${PIECE_NAMES[capturedPiece]}`,
      motifKind: 'winning capture',
      hasUndefendedTarget: true,
      priorityScore: 50 + PIECE_VALUES[capturedPiece],
    };
  }
  return {
    hasTactic: false,
    motifLabel: null,
    motifKind: null,
    hasUndefendedTarget: false,
    priorityScore: 0,
  };
}

/**
 * Step 3 (Geometry Pass): Scans every legal move across all tactical detectors.
 */
export function scanAllLegalCandidateTactics(params: {
  fenBefore: string;
  playedUci: string;
  color: PieceColor;
  ply: number;
  evalBefore: EngineEval;
  bestEval: EngineEval;
}): CandidateTacticMove[] {
  const { fenBefore, playedUci, color, ply, evalBefore, bestEval } = params;
  const chessBefore = new Chess(fenBefore);
  const mapBefore = buildAttackMap(chessBefore);
  const legalMoves = chessBefore.moves({ verbose: true });
  const candidates: CandidateTacticMove[] = [];

  for (const mv of legalMoves) {
    const uci = `${mv.from}${mv.to}${mv.promotion || ''}`;
    if (uci === playedUci) continue;

    const chessAfter = new Chess(fenBefore);
    const applied = chessAfter.move({
      from: mv.from,
      to: mv.to,
      promotion: mv.promotion,
    });
    if (!applied) continue;

    const mapAfter = buildAttackMap(chessAfter);
    const report = runAllMoveDetectors({
      fenBefore,
      fenAfter: chessAfter.fen(),
      from: mv.from,
      to: mv.to,
      piece: mv.piece,
      color,
      captured: mv.captured,
      ply,
      evalBefore,
      evalAfter: bestEval,
      bestEval,
      precomputedBefore: { chess: chessBefore, map: mapBefore },
      precomputedAfter: { chess: chessAfter, map: mapAfter },
    });

    const summary = classifyReportTactic(report, mv.captured);
    if (summary.hasTactic && summary.motifLabel && summary.motifKind) {
      candidates.push({
        uci,
        san: mv.san,
        fenAfter: chessAfter.fen(),
        motifLabel: summary.motifLabel,
        motifKind: summary.motifKind,
        hasUndefendedTarget: summary.hasUndefendedTarget,
        priorityScore: summary.priorityScore,
        report,
      });
    }
  }

  return candidates.sort((a, b) => b.priorityScore - a.priorityScore);
}

export function inspectBestMoveTactic(params: {
  fenBefore: string;
  bestMoveUci: string;
  color: PieceColor;
  ply: number;
  evalBefore: EngineEval;
  bestEval: EngineEval;
}): {
  hasTactic: boolean;
  motifLabel: string | null;
  bestReport: DetectorReport | null;
  bestCapturedPiece: PieceType | null;
} {
  const { fenBefore, bestMoveUci, color, ply, evalBefore, bestEval } = params;
  if (!bestMoveUci || bestMoveUci.length < 4) {
    return {
      hasTactic: false,
      motifLabel: null,
      bestReport: null,
      bestCapturedPiece: null,
    };
  }

  try {
    const chess = new Chess(fenBefore);
    const mv = chess.move({
      from: bestMoveUci.slice(0, 2) as Square,
      to: bestMoveUci.slice(2, 4) as Square,
      promotion: bestMoveUci.length > 4 ? (bestMoveUci[4] as PieceType) : undefined,
    });
    if (!mv) {
      return {
        hasTactic: false,
        motifLabel: null,
        bestReport: null,
        bestCapturedPiece: null,
      };
    }

    const report = runAllMoveDetectors({
      fenBefore,
      fenAfter: chess.fen(),
      from: mv.from,
      to: mv.to,
      piece: mv.piece,
      color,
      captured: mv.captured,
      ply,
      evalBefore,
      evalAfter: bestEval,
      bestEval,
    });

    const summary = classifyReportTactic(report, mv.captured);
    return {
      hasTactic: summary.hasTactic,
      motifLabel: summary.motifLabel,
      bestReport: report,
      bestCapturedPiece: mv.captured || null,
    };
  } catch {
    return {
      hasTactic: false,
      motifLabel: null,
      bestReport: null,
      bestCapturedPiece: null,
    };
  }
}

function formatForkTargetsText(fork: ForkMotif): string {
  return fork.targets
    .slice(0, 2)
    .map((t) => PIECE_NAMES[t.piece])
    .join(' and ');
}

function formatCoachEvalShort(ev: EngineEval): string {
  if (ev.type === 'mate') {
    const abs = Math.abs(ev.value);
    if (abs === 0) return '#';
    return ev.value > 0 ? `#${abs}` : `-#${abs}`;
  }
  const pawns = ev.value / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}

function getFileOpenStatus(
  chess: Chess,
  fileChar: string,
  color: PieceColor
): 'open' | 'half-open' | null {
  const oppColor: PieceColor = color === 'w' ? 'b' : 'w';
  let ownPawns = 0;
  let oppPawns = 0;
  for (const r of RANKS) {
    const p = chess.get(`${fileChar}${r}` as Square);
    if (p && p.type === 'p') {
      if (p.color === color) ownPawns++;
      else if (p.color === oppColor) oppPawns++;
    }
  }
  if (ownPawns === 0 && oppPawns === 0) return 'open';
  if (ownPawns === 0 && oppPawns > 0) return 'half-open';
  return null;
}

function findDirectSquareTargets(
  chess: Chess,
  map: AttackMap,
  fromSq: Square,
  attackerColor: PieceColor,
  targetColor: PieceColor
): { square: Square; type: PieceType; undefended: boolean; value: number }[] {
  const results: { square: Square; type: PieceType; undefended: boolean; value: number }[] = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== targetColor || cell.type === 'k') continue;
      const hitByAttacker = map[cell.square][attackerColor].some(
        (s) => s.square === fromSq
      );
      if (!hitByAttacker) continue;
      const defended = map[cell.square][targetColor].length > 0;
      if (cell.type === 'p' && defended) continue;
      results.push({
        square: cell.square,
        type: cell.type,
        undefended: !defended,
        value: PIECE_VALUES[cell.type],
      });
    }
  }
  return results.sort((a, b) => {
    const scoreA = a.value * 10 + (a.undefended ? 6 : 0);
    const scoreB = b.value * 10 + (b.undefended ? 6 : 0);
    return scoreB - scoreA;
  });
}

function describeEvalTier(cp: number): string {
  if (cp >= 300) return 'winning by a lot';
  if (cp >= 120) return 'clearly ahead';
  if (cp >= 45) return 'slightly better';
  if (cp > -45) return 'equal';
  if (cp > -120) return 'slightly worse';
  if (cp > -300) return 'in trouble';
  return 'losing';
}

function buildEvalStory(
  evalBefore: EngineEval | undefined,
  evalAfter: EngineEval,
  color: PieceColor
): string | undefined {
  if (!evalBefore) return undefined;
  const beforeCp = evalToMoverCp(evalBefore, color);
  const afterCp = evalToMoverCp(evalAfter, color);
  const fromTier = describeEvalTier(beforeCp);
  const toTier = describeEvalTier(afterCp);
  if (fromTier === toTier) return undefined;
  if (toTier === 'equal') {
    return `You were ${fromTier}, now it's equal.`;
  }
  return `You were ${fromTier}, now you're ${
    toTier === 'slightly better' ? 'only slightly better' : toTier
  }.`;
}

function describePositionalReason(params: {
  chessBefore: Chess | null;
  chessAfterBest: Chess | null;
  mv0: ReturnType<Chess['move']> | null;
  bestMoveSan: string;
  bestPiece: PieceType | null;
  bestReport: DetectorReport | null;
  color: PieceColor;
  ply: number;
}): string | null {
  const { chessBefore, chessAfterBest, mv0, bestReport, color } = params;
  const oppColor: PieceColor = color === 'w' ? 'b' : 'w';

  if (bestReport?.castled) {
    return `castling to safety`;
  }
  if (bestReport?.pushedPassedPawn && bestReport.passedPawnSquare) {
    return `pushing the passed pawn`;
  }
  if (bestReport?.rookOn7th) {
    return `invading the 7th rank`;
  }
  if (bestReport?.kingActivated) {
    return `activating your king`;
  }

  if (chessBefore && chessAfterBest && mv0) {
    const mapBefore = buildAttackMap(chessBefore);
    const mapAfterBest = buildAttackMap(chessAfterBest);

    // 1. Rescues a piece that was attacked on its old square
    if (mv0.piece !== 'k' && mv0.piece !== 'p') {
      const attackersBefore = mapBefore[mv0.from][oppColor].length;
      const defendersBefore = mapBefore[mv0.from][color].length;
      const attackedBefore =
        attackersBefore > defendersBefore ||
        mapBefore[mv0.from][oppColor].some(
          (a) => PIECE_VALUES[a.piece] < PIECE_VALUES[mv0.piece]
        );
      if (attackedBefore && mapAfterBest[mv0.to][oppColor].length <= mapAfterBest[mv0.to][color].length) {
        return `saving your ${PIECE_NAMES[mv0.piece]}`;
      }
    }

    // 2. Defends an attacked friendly piece
    for (const row of chessBefore.board()) {
      for (const cell of row) {
        if (!cell || cell.color !== color || cell.type === 'k' || cell.square === mv0.from) continue;
        const wasAttacked = mapBefore[cell.square][oppColor].length > 0;
        const nowDefendedByMv0 = mapAfterBest[cell.square][color].some(
          (s) => s.square === mv0.to
        );
        if (wasAttacked && nowDefendedByMv0 && (cell.type !== 'p' || mapBefore[cell.square][color].length === 0)) {
          return `defending ${cell.square}`;
        }
      }
    }

    // 3. Pawn capture that opens a file
    if (mv0.piece === 'p' && mv0.captured) {
      const openedFrom = getFileOpenStatus(chessAfterBest, mv0.from[0], color);
      if (openedFrom) {
        return `opening the ${mv0.from[0]}-file`;
      }
    }

    // 4. Claims an open or half-open file with a rook or queen
    if (mv0.piece === 'r' || mv0.piece === 'q') {
      const fileStatus = getFileOpenStatus(chessAfterBest, mv0.to[0], color);
      if (fileStatus) {
        return `taking the ${mv0.to[0]}-file`;
      }
    }

    // 5. Directly targets an enemy piece or undefended pawn
    const directTargets = findDirectSquareTargets(
      chessAfterBest,
      mapAfterBest,
      mv0.to,
      color,
      oppColor
    );
    if (directTargets.length > 0 && mv0.piece !== 'k') {
      const t = directTargets[0];
      return `hitting ${t.square}`;
    }
  }

  if (bestReport?.developedMinorPiece && mv0) {
    return `developing to ${mv0.to}`;
  }
  if (mv0 && ['e4', 'd4', 'c4', 'e5', 'd5', 'c5'].includes(mv0.to)) {
    return `claiming the center`;
  }
  return null;
}

/**
 * Step 2 + 3 Core Engine: Compares TWO lines side by side:
 * 1. Best line PV (starting from `fenBefore` with `bestMove` + opponent reply + follow-up)
 * 2. Your line PV (starting from `fenAfter` with opponent's best reply + continuation)
 */
export function analyzeTwoLinesTactics(params: {
  fenBefore: string;
  fenAfter: string;
  playedSan: string;
  color: PieceColor;
  ply: number;
  bestMoveUci: string;
  bestMoveSan: string;
  bestLinePvUci: string[] | undefined;
  yourLinePvUci: string[] | undefined;
  bestEval: EngineEval;
  evalAfter: EngineEval;
  bestReport: DetectorReport | null;
}): TwoLineComparison {
  const {
    fenBefore,
    fenAfter,
    color,
    ply,
    bestMoveUci,
    bestMoveSan,
    bestLinePvUci,
    yourLinePvUci,
    bestEval,
    evalAfter,
    bestReport,
  } = params;
  const oppColor: PieceColor = color === 'w' ? 'b' : 'w';
  const cpGainAvailable = evalToMoverCp(bestEval, color) - evalToMoverCp(evalAfter, color);

  // === LINE 1: Inspect Best Move PV (moves 0, 1, 2, 3) ===
  let bestLineTacticLabel: string | null = null;
  let bestLineClause: string | null = null;
  let bestLineIsTactical = false;
  let bestPiece: PieceType | null = null;
  let mv0ForReason: ReturnType<Chess['move']> | null = null;
  let chessBeforeForReason: Chess | null = null;
  let chessAfterBestForReason: Chess | null = null;

  try {
    const pvUci = bestLinePvUci && bestLinePvUci.length > 0 ? bestLinePvUci : [bestMoveUci];
    chessBeforeForReason = new Chess(fenBefore);
    const simBest = new Chess(fenBefore);
    const mv0 =
      pvUci[0] && pvUci[0].length >= 4
        ? simBest.move({
            from: pvUci[0].slice(0, 2) as Square,
            to: pvUci[0].slice(2, 4) as Square,
            promotion: pvUci[0].length > 4 ? (pvUci[0][4] as PieceType) : undefined,
          })
        : null;

    if (mv0) {
      mv0ForReason = mv0;
      chessAfterBestForReason = new Chess(simBest.fen());
      bestPiece = mv0.piece;
      const m0IsCheck = simBest.inCheck();
      const m0IsMate = simBest.isCheckmate();

      let mv1: ReturnType<Chess['move']> | null = null;
      let mv2: ReturnType<Chess['move']> | null = null;
      if (pvUci[1] && pvUci[1].length >= 4) {
        try {
          mv1 = simBest.move({
            from: pvUci[1].slice(0, 2) as Square,
            to: pvUci[1].slice(2, 4) as Square,
            promotion: pvUci[1].length > 4 ? (pvUci[1][4] as PieceType) : undefined,
          });
        } catch {
          mv1 = null;
        }
      }
      const afterMv1Check = mv1 ? simBest.inCheck() : false;
      let mv2GivesCheck = false;
      let mv2IsMate = false;
      let mv2Report: DetectorReport | null = null;
      if (mv1 && pvUci[2] && pvUci[2].length >= 4) {
        const fenBeforeMv2 = simBest.fen();
        try {
          mv2 = simBest.move({
            from: pvUci[2].slice(0, 2) as Square,
            to: pvUci[2].slice(2, 4) as Square,
            promotion: pvUci[2].length > 4 ? (pvUci[2][4] as PieceType) : undefined,
          });
          if (mv2) {
            mv2GivesCheck = simBest.inCheck();
            mv2IsMate = simBest.isCheckmate();
            mv2Report = runAllMoveDetectors({
              fenBefore: fenBeforeMv2,
              fenAfter: simBest.fen(),
              from: mv2.from,
              to: mv2.to,
              piece: mv2.piece,
              color,
              captured: mv2.captured,
              ply: ply + 2,
              evalBefore: bestEval,
              evalAfter: bestEval,
              bestEval,
            });
          }
        } catch {
          mv2 = null;
        }
      }

      const bestIsMate =
        bestEval.type === 'mate' &&
        ((color === 'w' && bestEval.value > 0) || (color === 'b' && bestEval.value < 0));
      const pvGain = computePvNetMaterialGain(fenBefore, pvUci, color);

      if (m0IsMate || bestIsMate) {
        const mateN = m0IsMate ? 1 : Math.abs(bestEval.value);
        bestLineIsTactical = true;
        bestLineTacticLabel = mateN === 1 ? 'checkmate' : `mate in ${mateN}`;
        bestLineClause =
          mateN === 1
            ? `You had checkmate with ${bestMoveSan}!`
            : `You had mate in ${mateN} with ${bestMoveSan}!`;
      } else if (mv0.captured && m0IsCheck && (mv1?.captured || mv2GivesCheck || mv2?.captured)) {
        bestLineIsTactical = true;
        if (mv2Report && mv2Report.forks.length > 0) {
          bestLineTacticLabel = 'fork';
          bestLineClause = `You missed ${bestMoveSan}, setting up a ${mv2!.san} fork.`;
        } else if (mv2IsMate) {
          bestLineTacticLabel = 'mate tactic';
          bestLineClause = `You missed ${bestMoveSan}, opening the king for mate.`;
        } else {
          bestLineTacticLabel = 'attraction sacrifice';
          bestLineClause = `You missed ${bestMoveSan}, forcing the king and winning material.`;
        }
      } else if (bestReport?.isDoubleCheck) {
        bestLineIsTactical = true;
        bestLineTacticLabel = 'double check';
        bestLineClause = `You missed a double check with ${bestMoveSan}.`;
      } else if (bestReport && bestReport.forks.length > 0 && (cpGainAvailable >= 110 || pvGain >= 2)) {
        bestLineIsTactical = true;
        bestLineTacticLabel = 'fork';
        bestLineClause = `You missed ${bestMoveSan}, forking the ${formatForkTargetsText(bestReport.forks[0])}.`;
      } else if (bestReport?.isBackRank && (cpGainAvailable >= 120 || pvGain >= 2)) {
        bestLineIsTactical = true;
        bestLineTacticLabel = 'back-rank strike';
        bestLineClause = `You missed ${bestMoveSan} on the back rank.`;
      } else if (bestReport && bestReport.discovered.length > 0 && (cpGainAvailable >= 110 || pvGain >= 2)) {
        const disc = bestReport.discovered[0];
        bestLineIsTactical = true;
        bestLineTacticLabel = disc.isCheck ? 'discovered check' : 'discovered attack';
        bestLineClause = disc.isCheck
          ? `You missed ${bestMoveSan}, unleashing a discovered check.`
          : `You missed ${bestMoveSan}, discovering an attack on the ${PIECE_NAMES[disc.targetPiece]}.`;
      } else if (bestReport && bestReport.skewers.length > 0 && (cpGainAvailable >= 110 || pvGain >= 2)) {
        const sk = bestReport.skewers[0];
        bestLineIsTactical = true;
        bestLineTacticLabel = 'skewer';
        bestLineClause = `You missed ${bestMoveSan}, skewering the ${PIECE_NAMES[sk.frontPiece]}.`;
      } else if (
        mv1 &&
        mv2 &&
        (mv0.captured || bestReport?.pins.length) &&
        mv1.to === mv0.to &&
        (mv2.captured && PIECE_VALUES[mv2.captured] >= 3 || (mv2Report && mv2Report.forks.length > 0))
      ) {
        bestLineIsTactical = true;
        bestLineTacticLabel = 'deflection';
        bestLineClause =
          mv2Report && mv2Report.forks.length > 0
            ? `You missed ${bestMoveSan}, setting up the ${mv2.san} fork.`
            : `You missed ${bestMoveSan}, deflecting a defender to win a ${PIECE_NAMES[mv2.captured!]}.`;
      } else if (bestReport && bestReport.pins.length > 0 && (cpGainAvailable >= 120 || pvGain >= 2)) {
        const pin = bestReport.pins[0];
        bestLineIsTactical = true;
        bestLineTacticLabel = 'pin';
        bestLineClause =
          pin.kind === 'absolute_pin'
            ? `You missed ${bestMoveSan}, pinning the ${PIECE_NAMES[pin.frontPiece]} to the king.`
            : `You missed ${bestMoveSan}, pinning the ${PIECE_NAMES[pin.frontPiece]}.`;
      } else if (mv0.captured && (PIECE_VALUES[mv0.captured] >= 3 || pvGain >= 1) && cpGainAvailable >= 95) {
        bestLineIsTactical = true;
        bestLineTacticLabel = `winning capture`;
        bestLineClause = `${bestMoveSan} wins a ${PIECE_NAMES[mv0.captured]}.`;
      } else if (m0IsCheck && (pvGain >= 1 || cpGainAvailable >= 120)) {
        bestLineIsTactical = true;
        bestLineTacticLabel = 'check';
        bestLineClause = !afterMv1Check
          ? `${bestMoveSan}+ keeps the king under fire.`
          : `${bestMoveSan}+ starts a forcing attack.`;
      }
    }
  } catch {
    // ignore invalid PV
  }

  const bestLinePositionalReason = describePositionalReason({
    chessBefore: chessBeforeForReason,
    chessAfterBest: chessAfterBestForReason,
    mv0: mv0ForReason,
    bestMoveSan,
    bestPiece,
    bestReport,
    color,
    ply,
  });

  // === LINE 2: Inspect Your Move's Refutation PV (opponent's best reply!) ===
  let yourLineOppReplySan: string | null = null;
  let yourLineThreatClause: string | null = null;

  try {
    if (yourLinePvUci && yourLinePvUci.length > 0 && yourLinePvUci[0].length >= 4) {
      const chessAfter = new Chess(fenAfter);
      const mapAfter = buildAttackMap(chessAfter);
      const uci0 = yourLinePvUci[0];
      const opp0 = chessAfter.move({
        from: uci0.slice(0, 2) as Square,
        to: uci0.slice(2, 4) as Square,
        promotion: uci0.length > 4 ? (uci0[4] as PieceType) : undefined,
      });

      if (opp0) {
        yourLineOppReplySan = opp0.san;
        const chessAfterOpp = chessAfter;
        const mapAfterOpp = buildAttackMap(chessAfterOpp);
        const oppIsCheck = chessAfterOpp.inCheck();
        const oppIsMate = chessAfterOpp.isCheckmate();
        const oppEvalIsMate =
          evalAfter.type === 'mate' &&
          ((color === 'w' && evalAfter.value < 0) || (color === 'b' && evalAfter.value > 0));

        // Inspect opponent's follow-up move in PV
        let yourReply1: ReturnType<Chess['move']> | null = null;
        let opp2: ReturnType<Chess['move']> | null = null;
        let opp2GivesCheck = false;
        let opp2IsMate = false;
        if (yourLinePvUci.length >= 3 && yourLinePvUci[1].length >= 4 && yourLinePvUci[2].length >= 4) {
          try {
            const simRef = new Chess(chessAfterOpp.fen());
            yourReply1 = simRef.move({
              from: yourLinePvUci[1].slice(0, 2) as Square,
              to: yourLinePvUci[1].slice(2, 4) as Square,
              promotion:
                yourLinePvUci[1].length > 4
                  ? (yourLinePvUci[1][4] as PieceType)
                  : undefined,
            });
            if (yourReply1) {
              opp2 = simRef.move({
                from: yourLinePvUci[2].slice(0, 2) as Square,
                to: yourLinePvUci[2].slice(2, 4) as Square,
                promotion:
                  yourLinePvUci[2].length > 4
                    ? (yourLinePvUci[2][4] as PieceType)
                    : undefined,
              });
              if (opp2) {
                opp2GivesCheck = simRef.inCheck();
                opp2IsMate = simRef.isCheckmate();
              }
            }
          } catch {
            yourReply1 = null;
            opp2 = null;
          }
        }

        const oppNetGain = computePvNetMaterialGain(fenAfter, yourLinePvUci, oppColor);
        const pvRef = inspectOpponentRefutationLine(fenAfter, yourLinePvUci, color);

        const pinExploitBeforeOpp = opp0.captured
          ? findPinExploitOnSquare(new Chess(fenAfter), mapAfter, opp0.to, color)
          : null;

        const oppForks = detectNewForks(
          new Chess(fenAfter),
          mapAfter,
          chessAfterOpp,
          mapAfterOpp,
          opp0.to,
          oppColor
        );
        const { pins: oppPins, skewers: oppSkewers } = detectNewPinsAndSkewers(
          new Chess(fenAfter),
          mapAfter,
          chessAfterOpp,
          mapAfterOpp,
          oppColor
        );
        const oppDisc = detectDiscoveredAttacks(
          mapAfter,
          chessAfterOpp,
          mapAfterOpp,
          opp0.from,
          opp0.to,
          opp0.piece,
          oppColor
        );

        const directTargets = findDirectSquareTargets(
          chessAfterOpp,
          mapAfterOpp,
          opp0.to,
          oppColor,
          color
        );

        if (oppIsMate || oppEvalIsMate) {
          const mateIn = oppIsMate ? 1 : Math.abs(evalAfter.value);
          yourLineThreatClause =
            mateIn === 1
              ? `${opp0.san} delivers checkmate!`
              : `${opp0.san} forces mate in ${mateIn}.`;
        } else if (opp0.captured && pinExploitBeforeOpp) {
          yourLineThreatClause = `${opp0.san} wins your ${PIECE_NAMES[opp0.captured]} via the pin.`;
        } else if (oppIsCheck && (pvRef.hungPiece || oppNetGain >= 1)) {
          const lostName = pvRef.hungPiece
            ? `your ${PIECE_NAMES[pvRef.hungPiece]}`
            : opp0.captured
            ? `your ${PIECE_NAMES[opp0.captured]}`
            : `material`;
          yourLineThreatClause = `${opp0.san}+ wins ${lostName}.`;
        } else if (opp0.captured && (oppNetGain >= 1 || PIECE_VALUES[opp0.captured] >= 3)) {
          yourLineThreatClause = `${opp0.san} wins your ${PIECE_NAMES[opp0.captured]}.`;
        } else if (oppForks.length > 0 && oppNetGain >= 2) {
          yourLineThreatClause = `${opp0.san} forks your ${formatForkTargetsText(oppForks[0])}.`;
        } else if (oppDisc.length > 0 && oppNetGain >= 2) {
          yourLineThreatClause = `${opp0.san} uncovers an attack on your ${PIECE_NAMES[oppDisc[0].targetPiece]}.`;
        } else if (oppSkewers.length > 0 && oppNetGain >= 2) {
          yourLineThreatClause = `${opp0.san} skewers your ${PIECE_NAMES[oppSkewers[0].frontPiece]}.`;
        } else if (oppPins.length > 0 && oppNetGain >= 2) {
          yourLineThreatClause = `${opp0.san} pins your ${PIECE_NAMES[oppPins[0].frontPiece]}.`;
        } else if (pvRef.hungPiece && pvRef.hungSquare) {
          yourLineThreatClause = `${opp0.san} wins your ${PIECE_NAMES[pvRef.hungPiece]} on ${pvRef.hungSquare}.`;
        } else if (opp0.captured) {
          yourLineThreatClause = `Allows ${opp0.san}, winning a ${PIECE_NAMES[opp0.captured]}.`;
        } else if (oppIsCheck) {
          yourLineThreatClause = `${opp0.san}+ forces your king to move.`;
        } else if (opp2IsMate && yourReply1 && opp2) {
          yourLineThreatClause = `${opp0.san} threatens mate with ${opp2.san}.`;
        } else if (
          directTargets.length >= 2 &&
          (directTargets[0].type !== 'p' || directTargets[0].undefended)
        ) {
          const t0 = directTargets[0];
          const t1 = directTargets[1];
          yourLineThreatClause = `${opp0.san} hits your ${PIECE_NAMES[t0.type]} and ${t1.square}.`;
        } else if (directTargets.length === 1) {
          const t0 = directTargets[0];
          yourLineThreatClause = `${opp0.san} attacks your ${PIECE_NAMES[t0.type]} on ${t0.square}.`;
        } else if (opp2 && opp2.captured && yourReply1 && PIECE_VALUES[opp2.captured] >= 1) {
          yourLineThreatClause = `Allows ${opp0.san}, targeting ${opp2.to}.`;
        } else if (opp2 && opp2GivesCheck && yourReply1) {
          yourLineThreatClause = `Allows ${opp0.san}, preparing ${opp2.san}+.`;
        } else if (opp0.piece === 'r' || opp0.piece === 'q') {
          const fileStatus = getFileOpenStatus(chessAfterOpp, opp0.to[0], oppColor);
          yourLineThreatClause = fileStatus
            ? `${opp0.san} takes the ${opp0.to[0]}-file.`
            : `Allows ${opp0.san}.`;
        } else if (opp0.san === 'O-O' || opp0.san === 'O-O-O') {
          yourLineThreatClause = `Lets your opponent castle safely.`;
        } else {
          yourLineThreatClause = `Allows ${opp0.san}.`;
        }
      }
    }
  } catch {
    // ignore invalid opponent PV
  }

  return {
    bestLineTacticLabel,
    bestLineClause,
    bestLineIsTactical,
    bestLinePositionalReason,
    yourLineOppReplySan,
    yourLineThreatClause,
  };
}

/**
 * Step 3: Prioritized, varied Coach commentary combining 2-Line PV Tactics + 7 Detectors.
 */
export function buildPrioritizedCoachCommentary(params: {
  san: string;
  piece: PieceType;
  color: PieceColor;
  toSquare: Square;
  ply: number;
  bestMoveSan: string;
  missedMoveSan?: string;
  classification: MoveClassification;
  playedReport: DetectorReport;
  bestMoveReport: DetectorReport | null;
  missedTacticLabel: string | null;
  twoLine?: TwoLineComparison | null;
  evalBefore?: EngineEval;
  evalAfter: EngineEval;
  winDropPct?: number;
}): {
  headline: string;
  explanation: string;
  bestReason?: string;
  evalSummary?: string;
  details?: string;
} {
  const {
    san,
    piece,
    color,
    toSquare,
    ply,
    bestMoveSan,
    missedMoveSan,
    classification,
    playedReport,
    missedTacticLabel,
    twoLine,
    evalBefore,
    evalAfter,
  } = params;
  const pieceName = PIECE_NAMES[piece];
  const tacticMove = missedMoveSan || bestMoveSan;
  const allowTactics = playedReport.tacticVerified !== false;

  const evalSummary = evalBefore
    ? `Eval: ${formatCoachEvalShort(evalBefore)} → ${formatCoachEvalShort(evalAfter)}`
    : undefined;
  const story = buildEvalStory(evalBefore, evalAfter, color);

  if (classification === 'book') {
    return {
      headline: `${san} — Book`,
      explanation: `Standard opening theory.`,
      evalSummary,
    };
  }

  if (classification === 'brilliant') {
    if (playedReport.foundMateIn) {
      return {
        headline: `${san} — Brilliant!!`,
        explanation: `Sacrifices your ${pieceName} to force mate in ${playedReport.foundMateIn}.`,
        evalSummary,
      };
    }
    if (playedReport.sacrificeOpensKing) {
      return {
        headline: `${san} — Brilliant!!`,
        explanation: `Sacrifices your ${pieceName} to expose the king.`,
        evalSummary,
      };
    }
    return {
      headline: `${san} — Brilliant!!`,
      explanation: `Sacrifices your ${pieceName} for decisive compensation.`,
      evalSummary,
    };
  }

  if (classification === 'great') {
    if (allowTactics && playedReport.isDoubleCheck) {
      return {
        headline: `${san} — Great`,
        explanation: `Finds a deadly double check.`,
        evalSummary,
      };
    }
    if (allowTactics && playedReport.isDoubleAttack) {
      return {
        headline: `${san} — Great`,
        explanation: `Creates a winning double attack.`,
        evalSummary,
      };
    }
    if (allowTactics && playedReport.forks.length > 0) {
      return {
        headline: `${san} — Great`,
        explanation: `Forks the ${formatForkTargetsText(playedReport.forks[0])}.`,
        evalSummary,
      };
    }
    if (allowTactics && playedReport.discovered.length > 0) {
      const hasCheck = playedReport.discovered.some((d) => d.isCheck);
      return {
        headline: `${san} — Great`,
        explanation: hasCheck ? `Finds a discovered check.` : `Finds a discovered attack.`,
        evalSummary,
      };
    }
    if (allowTactics && playedReport.skewers.length > 0) {
      return {
        headline: `${san} — Great`,
        explanation: `Finds a winning skewer.`,
        evalSummary,
      };
    }
    if (allowTactics && playedReport.pins.length > 0) {
      return {
        headline: `${san} — Great`,
        explanation: `Finds a crippling pin.`,
        evalSummary,
      };
    }
    return {
      headline: `${san} — Great`,
      explanation: `The only move that keeps the advantage.`,
      evalSummary,
    };
  }

  if (classification === 'best') {
    if (evalAfter.type === 'mate' && playedReport.foundMateIn) {
      return {
        headline:
          playedReport.foundMateIn === 1
            ? `${san} — Checkmate!`
            : `${san} — Best`,
        explanation:
          playedReport.foundMateIn === 1
            ? `Checkmate!`
            : `Forces mate in ${playedReport.foundMateIn}.`,
        evalSummary,
      };
    }
    if (allowTactics && playedReport.isDoubleCheck) {
      return { headline: `${san} — Best`, explanation: `Delivers a lethal double check.`, evalSummary };
    }
    if (allowTactics && playedReport.isBackRank) {
      return { headline: `${san} — Best`, explanation: `Strikes on the back rank.`, evalSummary };
    }
    if (allowTactics && playedReport.isDoubleAttack) {
      return { headline: `${san} — Best`, explanation: `Creates a strong double attack.`, evalSummary };
    }
    if (allowTactics && playedReport.forks.length > 0) {
      return {
        headline: `${san} — Best`,
        explanation: `Forks the ${formatForkTargetsText(playedReport.forks[0])}.`,
        evalSummary,
      };
    }
    if (allowTactics && playedReport.discovered.length > 0) {
      const d = playedReport.discovered[0];
      return {
        headline: `${san} — Best`,
        explanation: d.isCheck
          ? `Unleashes a discovered check.`
          : `Attacks the ${PIECE_NAMES[d.targetPiece]} by discovery.`,
        evalSummary,
      };
    }
    if (allowTactics && playedReport.skewers.length > 0) {
      const s = playedReport.skewers[0];
      return {
        headline: `${san} — Best`,
        explanation: `Skewers the ${PIECE_NAMES[s.frontPiece]}.`,
        evalSummary,
      };
    }
    if (allowTactics && playedReport.pins.length > 0) {
      const p = playedReport.pins[0];
      return {
        headline: `${san} — Best`,
        explanation:
          p.kind === 'absolute_pin'
            ? `Pins the ${PIECE_NAMES[p.frontPiece]} to the king.`
            : `Pins the ${PIECE_NAMES[p.frontPiece]}.`,
        evalSummary,
      };
    }
    if (playedReport.pushedPassedPawn && playedReport.passedPawnSquare) {
      return {
        headline: `${san} — Best`,
        explanation: `Pushes the passed pawn to ${playedReport.passedPawnSquare}.`,
        evalSummary,
      };
    }
    if (playedReport.hasOpposition) {
      return { headline: `${san} — Best`, explanation: `Takes the opposition.`, evalSummary };
    }
    if (playedReport.rookOn7th) {
      return { headline: `${san} — Best`, explanation: `Invades the 7th rank.`, evalSummary };
    }
    if (playedReport.kingActivated) {
      return { headline: `${san} — Best`, explanation: `Activates your king.`, evalSummary };
    }
    if (playedReport.castled) {
      return { headline: `${san} — Best`, explanation: `Castles your king to safety.`, evalSummary };
    }
    if (playedReport.developedMinorPiece) {
      return {
        headline: `${san} — Best`,
        explanation: `Develops your ${pieceName} cleanly.`,
        evalSummary,
      };
    }
    if (playedReport.wonMaterial) {
      return { headline: `${san} — Best`, explanation: `Wins material cleanly.`, evalSummary };
    }
    return {
      headline: `${san} — Best`,
      explanation: `Strongest move in the position.`,
      evalSummary,
    };
  }

  if (classification === 'excellent') {
    return {
      headline: `${san} — Excellent`,
      explanation: playedReport.castled
        ? `Castles your king to safety.`
        : playedReport.developedMinorPiece
        ? `Develops your ${pieceName} cleanly.`
        : `Accurate move keeping your advantage.`,
      evalSummary,
    };
  }

  if (classification === 'good') {
    return {
      headline: `${san} — Good`,
      explanation: playedReport.developedMinorPiece
        ? `Develops your ${pieceName}.`
        : `Solid move on ${toSquare}.`,
      evalSummary,
    };
  }

  // === Suboptimal Moves: Strict 3-Layer Output ===
  // Layer 1: "[Move] — [Label]"
  // Layer 2: 1 short sentence (opponent's punish OR missed tactic, <= 12 words)
  // Layer 2b: "Best was [best], [1 short phrase why]."
  // Layer 3 (expanded): Eval summary + plain-English story + secondary detail
  const why = twoLine?.bestLinePositionalReason;
  const bestReason =
    bestMoveSan !== san
      ? why
        ? `Best was ${bestMoveSan}, ${why}.`
        : `Best was ${bestMoveSan}.`
      : undefined;

  const oppClause = twoLine?.yourLineThreatClause || null;
  const tacticClause =
    twoLine?.bestLineIsTactical && twoLine.bestLineClause
      ? twoLine.bestLineClause
      : missedTacticLabel
      ? `You missed a ${missedTacticLabel} with ${tacticMove}.`
      : null;

  const labelCap =
    classification === 'miss'
      ? 'Miss'
      : classification === 'blunder'
      ? 'Blunder'
      : classification === 'mistake'
      ? 'Mistake'
      : 'Inaccuracy';

  const headline = `${san} — ${labelCap}`;

  // Pick single sharpest Layer 2 sentence
  let explanation = '';
  let secondaryDetail: string | undefined;

  if (playedReport.blunderedMateIn !== null) {
    explanation = oppClause || `Walks into mate in ${playedReport.blunderedMateIn}.`;
  } else if (playedReport.missedMateIn !== null) {
    explanation = `You had mate in ${playedReport.missedMateIn} with ${bestMoveSan}.`;
    if (oppClause) secondaryDetail = oppClause;
  } else if (classification === 'miss') {
    explanation = tacticClause || `${bestMoveSan} kept decisive pressure.`;
    if (oppClause && tacticClause) secondaryDetail = oppClause;
  } else if (oppClause) {
    explanation = oppClause;
    if (tacticClause) secondaryDetail = tacticClause;
  } else if (tacticClause) {
    explanation = tacticClause;
  } else if (playedReport.pvHungPiece) {
    explanation = `Hangs your ${PIECE_NAMES[playedReport.pvHungPiece.piece]} on ${playedReport.pvHungPiece.square}.`;
  } else if (playedReport.hangingOwnPieces.length > 0) {
    const hung = playedReport.hangingOwnPieces[0];
    explanation = `Leaves your ${PIECE_NAMES[hung.piece]} undefended on ${hung.square}.`;
  } else if (playedReport.kingExposed || playedReport.weakenedKingShield) {
    explanation = `Weakens your king safety${playedReport.weaknessSquare ? ` on ${playedReport.weaknessSquare}` : ''}.`;
  } else if (
    playedReport.createdDoubledPawn ||
    playedReport.createdIsolatedPawn ||
    playedReport.createdBackwardPawn
  ) {
    const weakType = playedReport.createdDoubledPawn
      ? 'doubled pawns'
      : playedReport.createdIsolatedPawn
      ? 'an isolated pawn'
      : 'a backward pawn';
    explanation = `Creates ${weakType}${playedReport.weaknessSquare ? ` on ${playedReport.weaknessSquare}` : ''}.`;
  } else if (playedReport.queenOutEarly) {
    explanation = `Exposes your queen early to attacks.`;
  } else if (playedReport.kingTooPassive) {
    explanation = `Leaves your king passive in the endgame.`;
  } else if (playedReport.movedSamePieceTwice) {
    explanation = `Moves the same piece twice in the opening.`;
  } else if (playedReport.flankPawnNoDev) {
    explanation = `Slow flank move before finishing development.`;
  } else {
    explanation = story || `Loses ground in the position.`;
  }

  const detailParts = [
    story && story !== explanation ? story : undefined,
    secondaryDetail && secondaryDetail !== explanation ? secondaryDetail : undefined,
  ].filter(Boolean) as string[];

  return {
    headline,
    explanation,
    bestReason,
    evalSummary,
    details: detailParts.length > 0 ? detailParts.join(' ') : undefined,
  };
}
