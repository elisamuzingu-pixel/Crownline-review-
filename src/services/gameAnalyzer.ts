import { Chess, type Square } from 'chess.js';
import type {
  AnalyzedMove,
  ClassificationCounts,
  EngineEval,
  GameRecord,
  GameSummary,
  MoveClassification,
  PhaseAccuracy,
  PieceColor,
} from '../types/chess';
import {
  analyzeTwoLinesTactics,
  buildPrioritizedCoachCommentary,
  computePvNetMaterialGain,
  countNonKingPiecesFromBoard,
  evalToMoverCp,
  inspectBestMoveTactic,
  PIECE_VALUES,
  runAllMoveDetectors,
  scanAllLegalCandidateTactics,
} from './moveDetectors';
import { detectOpeningAndBookMoves } from './openingExplorer';
import { reviewStockfish, type PositionAnalysisResult } from './stockfishEngine';

/**
 * Converts White-perspective EngineEval to White's Expected Score / Win Probability [0..1]
 * Formula: 1 / (1 + e^(-0.003682 * cp))
 */
export function evalToWhiteWinProb(ev: EngineEval): number {
  if (ev.type === 'mate') {
    return ev.value > 0 ? 1 : 0;
  }
  const clampedCp = Math.max(-1500, Math.min(1500, ev.value));
  return 1 / (1 + Math.exp(-0.003682 * clampedCp));
}

export function evalToWinProbForSide(ev: EngineEval, side: PieceColor): number {
  const whiteProb = evalToWhiteWinProb(ev);
  return side === 'w' ? whiteProb : 1 - whiteProb;
}

export function formatEvalDisplay(ev: EngineEval): string {
  if (ev.type === 'mate') {
    const abs = Math.abs(ev.value);
    if (abs === 0) return '#';
    return ev.value > 0 ? `#${abs}` : `-#${abs}`;
  }
  const pawns = ev.value / 100;
  if (Math.abs(pawns) < 0.005) return '0.00';
  return pawns > 0 ? `+${pawns.toFixed(2)}` : pawns.toFixed(2);
}

/**
 * CAPS2-style 0-100 accuracy from per-move expected point losses.
 * Skips book moves and weights larger drops heavily.
 */
export function computeCaps2Accuracy(losses: number[]): number {
  if (losses.length === 0) return 100;
  let weightedPenaltySum = 0;
  for (const loss of losses) {
    const clamped = Math.max(0, Math.min(1, loss));
    const moveScore = 103.1668 * Math.exp(-4.354 * clamped) - 3.1669;
    weightedPenaltySum += Math.max(0, Math.min(100, moveScore));
  }
  const avg = weightedPenaltySum / losses.length;
  return Math.round(avg * 10) / 10;
}

function estimateGameRating(playerRating: number, accuracy: number): number {
  const baseline = playerRating || 1500;
  const delta = (accuracy - 78) * 18;
  const raw = Math.round((baseline + delta) / 25) * 25;
  return Math.max(400, Math.min(3100, raw));
}

function emptyCounts(): ClassificationCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

export interface AnalysisProgress {
  completed: number;
  total: number;
  stage: 'opening' | 'engine' | 'done';
}

export async function analyzeFullGameWithStockfish(
  game: GameRecord,
  depth: number,
  onProgress?: (progress: AnalysisProgress) => void,
  signal?: AbortSignal,
  options?: { skipNetworkBook?: boolean; refineCriticalDepth?: boolean }
): Promise<GameRecord> {
  const moves = game.moves.map((m) => ({ ...m }));
  const totalMoves = moves.length;

  onProgress?.({ completed: 0, total: totalMoves, stage: 'opening' });

  // Step 1: Local ECO Book + fast Lichess Masters refinement
  const openingInfo = await detectOpeningAndBookMoves(
    moves,
    game.eco,
    game.openingName,
    signal,
    Boolean(options?.skipNetworkBook)
  );

  // Step 2: Evaluate non-book positions with local Stockfish 19 (MultiPV=3 on deeper passes, 2 on fast pass)
  const startPosIndex = Math.max(0, openingInfo.lastBookPly);
  const posResults = new Map<number, PositionAnalysisResult>();
  const getFenAtIndex = (k: number) =>
    k === 0 ? moves[0].fenBefore : moves[k - 1].fenAfter;
  const baseMultiPv = options?.refineCriticalDepth ? 3 : 2;

  for (let k = startPosIndex; k <= totalMoves; k++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const fen = getFenAtIndex(k);
    const result = await reviewStockfish.evaluatePosition(
      fen,
      depth,
      baseMultiPv,
      undefined,
      signal
    );
    posResults.set(k, result);
    onProgress?.({
      completed: Math.min(totalMoves, k),
      total: totalMoves,
      stage: 'engine',
    });
  }

  // Optional Pass 2 Deep Tactical Refinement:
  // Re-evaluate positions right BEFORE critical mistakes/blunders at MultiPV 3, depth 18
  if (options?.refineCriticalDepth) {
    const criticalIndices: { idx: number; swing: number }[] = [];
    for (let i = startPosIndex; i < totalMoves; i++) {
      const m = moves[i];
      if (openingInfo.bookMovePlys.has(m.ply)) continue;
      const rBefore = posResults.get(i);
      const rAfter = posResults.get(i + 1);
      const evBefore = rBefore?.lines[0]?.eval;
      const evAfter = rAfter?.lines[0]?.eval;
      if (!evBefore || !evAfter) continue;
      const cpLoss = Math.max(
        0,
        evalToMoverCp(evBefore, m.color) - evalToMoverCp(evAfter, m.color)
      );
      if (cpLoss >= 75) {
        criticalIndices.push({ idx: i, swing: cpLoss });
      }
    }

    const topCritical = criticalIndices
      .sort((a, b) => b.swing - a.swing)
      .slice(0, 10);

    for (const item of topCritical) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const deepBefore = await reviewStockfish.evaluatePosition(
        getFenAtIndex(item.idx),
        Math.max(depth, 18),
        3,
        undefined,
        signal
      );
      posResults.set(item.idx, deepBefore);

      const deepAfter = await reviewStockfish.evaluatePosition(
        getFenAtIndex(item.idx + 1),
        Math.max(depth, 16),
        2,
        undefined,
        signal
      );
      posResults.set(item.idx + 1, deepAfter);
    }
  }

  // Step 3: Classification V2 (Expected Points Loss + 7 Geometry Detectors)
  const whiteCounts = emptyCounts();
  const blackCounts = emptyCounts();
  const whiteLosses: number[] = [];
  const blackLosses: number[] = [];

  const whitePhaseLosses = {
    opening: [] as number[],
    middlegame: [] as number[],
    endgame: [] as number[],
  };
  const blackPhaseLosses = {
    opening: [] as number[],
    middlegame: [] as number[],
    endgame: [] as number[],
  };

  // Track destination squares moved to in opening to catch moving same piece twice
  const movedSquaresWhite: Square[] = [];
  const movedSquaresBlack: Square[] = [];

  for (let i = 0; i < totalMoves; i++) {
    const m = moves[i];
    const ply = m.ply;
    const isBook = openingInfo.bookMovePlys.has(ply);

    if (m.color === 'w') movedSquaresWhite.push(m.to as Square);
    else movedSquaresBlack.push(m.to as Square);

    if (isBook) {
      m.classification = 'book';
      m.expectedLoss = 0;
      m.expectedPointsBest = 0.5;
      m.expectedPointsAfter = 0.5;
      m.evalBefore = { type: 'cp', value: 20 };
      m.evalAfter = { type: 'cp', value: 20 };
      m.bestEval = { type: 'cp', value: 20 };
      m.bestMoveUci = m.uci;
      m.bestMoveSan = m.san;
      m.bestLineSan = [m.san];
      m.bestLineUci = [m.uci];
      m.tacticalMotifs = ['Theory'];
      m.isKeyMove = ply === openingInfo.lastBookPly;
      if (m.isKeyMove) {
        m.keyMoveReason = 'Last Book Move';
      }
      const coach = buildPrioritizedCoachCommentary({
        san: m.san,
        piece: m.piece,
        color: m.color,
        toSquare: m.to as Square,
        ply,
        bestMoveSan: m.san,
        classification: 'book',
        playedReport: runAllMoveDetectors({
          fenBefore: m.fenBefore,
          fenAfter: m.fenAfter,
          from: m.from as Square,
          to: m.to as Square,
          piece: m.piece,
          color: m.color,
          captured: m.captured,
          ply,
          evalBefore: m.evalBefore,
          evalAfter: m.evalAfter,
          bestEval: m.bestEval,
        }),
        bestMoveReport: null,
        missedTacticLabel: null,
        evalAfter: m.evalAfter,
      });
      m.coachHeadline =
        ply === openingInfo.lastBookPly
          ? `${m.san} — Last book move`
          : coach.headline;
      m.coachExplanation =
        ply === openingInfo.lastBookPly
          ? `Last book move in the ${openingInfo.name}.`
          : `Theory — ${openingInfo.name}.`;
      m.coachBestReason = undefined;
      m.coachEvalSummary = undefined;
      m.coachDetails = undefined;
      if (m.color === 'w') whiteCounts.book++;
      else blackCounts.book++;
      continue;
    }

    const resBefore = posResults.get(i);
    const resAfter = posResults.get(i + 1);

    const bestLine = resBefore?.lines[0];
    const secondLine = resBefore?.lines[1];

    const bestEval = bestLine?.eval ?? { type: 'cp', value: 0 };
    const evalAfter = resAfter?.lines[0]?.eval ?? bestEval;
    const bestMoveUci = resBefore?.bestMoveUci || bestLine?.pvUci[0] || m.uci;
    const bestMoveSan = bestLine?.pvSan[0] || m.san;

    m.evalBefore = bestEval;
    m.evalAfter = evalAfter;
    m.bestEval = bestEval;
    m.secondBestEval = secondLine?.eval;
    m.bestMoveUci = bestMoveUci;
    m.bestMoveSan = bestMoveSan;
    m.bestLineUci = bestLine?.pvUci || [bestMoveUci];
    m.bestLineSan = bestLine?.pvSan || [bestMoveSan];

    const playedBest = m.uci === bestMoveUci;
    const bestWinProb = evalToWinProbForSide(bestEval, m.color);
    const afterWinProb = evalToWinProbForSide(evalAfter, m.color);
    const expectedLoss = playedBest ? 0 : Math.max(0, bestWinProb - afterWinProb);

    m.expectedLoss = expectedLoss;
    m.expectedPointsBest = bestWinProb;
    m.expectedPointsAfter = afterWinProb;

    const prevSquares =
      m.color === 'w'
        ? movedSquaresWhite.slice(0, -1)
        : movedSquaresBlack.slice(0, -1);

    const oppBestLineUci = resAfter?.lines[0]?.pvUci;

    // Run all 7 detectors on the played move (including Stockfish refutation PV)
    const playedReport = runAllMoveDetectors({
      fenBefore: m.fenBefore,
      fenAfter: m.fenAfter,
      from: m.from as Square,
      to: m.to as Square,
      piece: m.piece,
      color: m.color,
      captured: m.captured,
      ply,
      evalBefore: bestEval,
      evalAfter,
      bestEval,
      oppBestLineUci,
      previousMovedSquares: prevSquares,
    });

    // Run all 7 detectors on the engine's best move too so Coach compares played vs best
    const bestInspection = !playedBest
      ? inspectBestMoveTactic({
          fenBefore: m.fenBefore,
          bestMoveUci,
          color: m.color,
          ply,
          evalBefore: bestEval,
          bestEval,
        })
      : { hasTactic: false, motifLabel: null, bestReport: null, bestCapturedPiece: null };

    // Step 2: Stockfish verification of PLAYED geometry tactics ("Does it actually win?")
    const afterMoverCp = evalToMoverCp(evalAfter, m.color);
    const bestMoverCp = evalToMoverCp(bestEval, m.color);
    const secondMoverCp = secondLine
      ? evalToMoverCp(secondLine.eval, m.color)
      : afterMoverCp;
    const afterIsMate =
      evalAfter.type === 'mate' &&
      ((m.color === 'w' && evalAfter.value > 0) ||
        (m.color === 'b' && evalAfter.value < 0));
    const bestIsMate =
      bestEval.type === 'mate' &&
      ((m.color === 'w' && bestEval.value > 0) ||
        (m.color === 'b' && bestEval.value < 0));

    const playedPvGain = computePvNetMaterialGain(
      m.fenAfter,
      resAfter?.lines[0]?.pvUci,
      m.color
    );
    const hasPlayedGeometryTactic =
      playedReport.isDoubleCheck ||
      playedReport.isDoubleAttack ||
      playedReport.isBackRank ||
      playedReport.forks.length > 0 ||
      playedReport.discovered.length > 0 ||
      playedReport.skewers.length > 0 ||
      playedReport.pins.length > 0;

    // Throw away geometry tactics that Stockfish refuted (expectedLoss >= 0.05)
    // or that don't actually win >= 1.5 pawns (150cp), give mate/double-check, or create a decisive gap
    const playedTacticConfirmed =
      hasPlayedGeometryTactic &&
      expectedLoss < 0.05 &&
      (afterIsMate ||
        playedReport.isDoubleCheck ||
        playedReport.wonMaterial ||
        playedPvGain >= 2 ||
        afterMoverCp - secondMoverCp >= 150 ||
        (afterMoverCp >= 150 &&
          (playedReport.forks.length > 0 ||
            playedReport.discovered.length > 0 ||
            playedReport.skewers.length > 0 ||
            playedReport.isBackRank ||
            playedReport.isDoubleAttack)) ||
        (playedReport.pins.length > 0 &&
          (afterMoverCp >= 100 || bestWinProb - evalToWinProbForSide(secondLine?.eval ?? bestEval, m.color) >= 0.1)));

    playedReport.tacticVerified = playedTacticConfirmed;

    // Step 3: Missed Tactic Detector — scan all 30-40 legal candidate moves & verify with Stockfish
    let missedTactic: {
      hasTactic: boolean;
      motifLabel: string | null;
      missedMoveSan?: string;
    } = { hasTactic: false, motifLabel: null };

    if (!playedBest && expectedLoss >= 0.06 && playedReport.missedMateIn === null) {
      const cpGainAvailable = bestMoverCp - afterMoverCp;
      const bestPvGain = computePvNetMaterialGain(
        m.fenBefore,
        bestLine?.pvUci,
        m.color
      );

      // First check Stockfish #1 move (and its >= 150cp / mate / PV material confirmation)
      if (
        bestInspection.hasTactic &&
        bestInspection.motifLabel &&
        (bestIsMate || cpGainAvailable >= 150 || bestPvGain >= 2)
      ) {
        missedTactic = {
          hasTactic: true,
          motifLabel: bestInspection.motifLabel,
          missedMoveSan: bestMoveSan,
        };
      } else {
        // Reverse scan every legal move in `fenBefore` across all 5 geometry detectors
        const legalCandidates = scanAllLegalCandidateTactics({
          fenBefore: m.fenBefore,
          playedUci: m.uci,
          color: m.color,
          ply,
          evalBefore: bestEval,
          bestEval,
        });

        // Match against MultiPV #2 if Stockfish already scored it >= 1.5 pawns better than played
        const secondUci = secondLine?.pvUci[0];
        const secondCand = secondUci
          ? legalCandidates.find((c) => c.uci === secondUci)
          : undefined;
        const secondIsMate = Boolean(
          secondLine &&
            secondLine.eval.type === 'mate' &&
            ((m.color === 'w' && secondLine.eval.value > 0) ||
              (m.color === 'b' && secondLine.eval.value < 0))
        );

        if (
          secondCand &&
          secondLine &&
          (secondIsMate || evalToMoverCp(secondLine.eval, m.color) - afterMoverCp >= 150)
        ) {
          missedTactic = {
            hasTactic: true,
            motifLabel: secondCand.motifLabel,
            missedMoveSan: secondCand.san,
          };
        } else if (
          bestLine?.pvUci &&
          bestLine.pvUci.length >= 3 &&
          (bestIsMate || cpGainAvailable >= 150 || bestPvGain >= 2)
        ) {
          // Check 2-step tactic along Stockfish's best PV (e.g. preparatory check -> fork)
          try {
            const pvChess = new Chess(m.fenBefore);
            const p0 = bestLine.pvUci[0];
            const p1 = bestLine.pvUci[1];
            const p2 = bestLine.pvUci[2];
            pvChess.move({
              from: p0.slice(0, 2) as Square,
              to: p0.slice(2, 4) as Square,
              promotion: p0.length > 4 ? (p0[4] as 'q' | 'r' | 'b' | 'n') : undefined,
            });
            pvChess.move({
              from: p1.slice(0, 2) as Square,
              to: p1.slice(2, 4) as Square,
              promotion: p1.length > 4 ? (p1[4] as 'q' | 'r' | 'b' | 'n') : undefined,
            });
            const followReport = inspectBestMoveTactic({
              fenBefore: pvChess.fen(),
              bestMoveUci: p2,
              color: m.color,
              ply: ply + 2,
              evalBefore: bestEval,
              bestEval,
            });
            if (followReport.hasTactic && followReport.motifLabel) {
              missedTactic = {
                hasTactic: true,
                motifLabel: followReport.motifLabel,
                missedMoveSan: bestMoveSan,
              };
            }
          } catch {
            // ignore illegal PV transition
          }
        }

        // If still no match and we have a high-priority geometry candidate with an undefended target,
        // run a quick Stockfish check to confirm if it wins >= 1.5 pawns (or mate)
        if (
          !missedTactic.hasTactic &&
          depth >= 10 &&
          expectedLoss >= 0.08 &&
          legalCandidates.length > 0 &&
          legalCandidates[0].hasUndefendedTarget &&
          legalCandidates[0].motifKind !== 'pin'
        ) {
          const topCand = legalCandidates[0];
          const candRes = await reviewStockfish.evaluatePosition(
            topCand.fenAfter,
            Math.min(6, depth),
            1,
            undefined,
            signal
          );
          const candEval = candRes.lines[0]?.eval;
          if (candEval) {
            const candIsMate =
              candEval.type === 'mate' &&
              ((m.color === 'w' && candEval.value > 0) ||
                (m.color === 'b' && candEval.value < 0));
            const candGainCp = evalToMoverCp(candEval, m.color) - afterMoverCp;
            if (candIsMate || candGainCp >= 150) {
              missedTactic = {
                hasTactic: true,
                motifLabel: topCand.motifLabel,
                missedMoveSan: topCand.san,
              };
            }
          }
        }
      }
    }

    // Compare 2 lines side by side (Best PV vs Your move's opponent refutation PV)
    const twoLine = !playedBest
      ? analyzeTwoLinesTactics({
          fenBefore: m.fenBefore,
          fenAfter: m.fenAfter,
          playedSan: m.san,
          color: m.color,
          ply,
          bestMoveUci,
          bestMoveSan,
          bestLinePvUci: bestLine?.pvUci,
          yourLinePvUci: resAfter?.lines[0]?.pvUci,
          bestEval,
          evalAfter,
          bestReport: bestInspection.bestReport,
        })
      : null;

    if (
      !missedTactic.hasTactic &&
      twoLine?.bestLineIsTactical &&
      twoLine.bestLineTacticLabel
    ) {
      missedTactic = {
        hasTactic: true,
        motifLabel: twoLine.bestLineTacticLabel,
        missedMoveSan: bestMoveSan,
      };
    }

    // Win% Drop + 3 Special Overrides (Chess.com-aligned)
    const chessBefore = new Chess(m.fenBefore);
    const chessAfter = new Chess(m.fenAfter);
    const legalMovesCount = chessBefore.moves().length;

    const winDropPct = expectedLoss * 100;
    const gapToSecondCp = Math.max(0, bestMoverCp - secondMoverCp);
    const secondWinProb = secondLine
      ? evalToWinProbForSide(secondLine.eval, m.color)
      : bestWinProb;
    const gapToSecond = bestWinProb - secondWinProb;
    const gapToSecondPct = gapToSecond * 100;

    const isTrivialHighRecapture =
      Boolean(m.captured) &&
      PIECE_VALUES[m.captured!] >= 5 &&
      legalMovesCount <= 4;

    // Only Move check: gap to #2 >= 150cp (or 14% win prob)
    const isOnlyMovePosition = Boolean(
      secondLine &&
        (gapToSecondCp >= 150 || gapToSecondPct >= 14) &&
        legalMovesCount > 2 &&
        !isTrivialHighRecapture &&
        bestMoverCp >= -150
    );

    // Winning -> Losing swing (+2.0+ to -1.0 or worse)
    const isWinningToLosingSwing = bestMoverCp >= 200 && afterMoverCp <= -100;
    const alreadyHopelesslyLost = bestWinProb <= 0.08 && winDropPct < 12;

    let classification: MoveClassification;

    // 1. Brilliant: <= 1.2% win drop, true sacrifice, not obvious mate-in-1, position stays >= 0.45
    if (
      (playedBest || winDropPct <= 1.2) &&
      playedReport.isSacrificeCandidate &&
      !chessAfter.isCheckmate() &&
      bestWinProb < 0.94 &&
      afterWinProb >= 0.45
    ) {
      classification = 'brilliant';
    }
    // 2. Great: Only good move played accurately
    else if ((playedBest || winDropPct <= 1.0) && isOnlyMovePosition && bestWinProb >= 0.35) {
      classification = 'great';
    }
    // 3. Best: Engine #1 or <= 1% Win% drop
    else if (playedBest || winDropPct <= 1.0) {
      classification = 'best';
    }
    // 4. Excellent: <= 2.5% Win% drop
    else if (winDropPct <= 2.5) {
      classification = 'excellent';
    }
    // 5. Good: <= 5.0% Win% drop
    else if (winDropPct <= 5.0) {
      classification = 'good';
    }
    // 6. Override #1 — Miss: Missed forced mate OR missed winning tactic/win without losing
    else if (
      playedReport.missedMateIn !== null ||
      ((missedTactic.hasTactic || twoLine?.bestLineIsTactical) &&
        winDropPct >= 10 &&
        afterMoverCp >= -60) ||
      (bestMoverCp >= 300 && afterMoverCp >= -40 && afterMoverCp <= 90 && winDropPct >= 15)
    ) {
      classification = 'miss';
    }
    // 7. Blunder: Mate blunder, Winning -> Losing swing, 20%+ Win% drop, or Only-move bump
    else if (
      playedReport.blunderedMateIn !== null ||
      isWinningToLosingSwing ||
      (winDropPct >= 20 && !alreadyHopelesslyLost) ||
      (isOnlyMovePosition && winDropPct >= 12 && !alreadyHopelesslyLost)
    ) {
      classification = 'blunder';
    }
    // 8. Mistake: 10% - 20% Win% drop
    else if (winDropPct >= 10 && !alreadyHopelesslyLost) {
      classification = 'mistake';
    }
    // 9. Inaccuracy: 5% - 10% Win% drop
    else {
      classification = 'inaccuracy';
    }

    // Filter tactical tags with Stockfish verification
    const verifiedTags = [...playedReport.tags];
    if (!playedTacticConfirmed) {
      const tacticTagSet = new Set([
        'Fork',
        'Pin',
        'Absolute Pin',
        'Skewer',
        'Discovered Attack',
        'Discovered Check',
        'Double Attack',
        'Double Check',
        'Back-Rank',
      ]);
      const filtered = verifiedTags.filter((t) => !tacticTagSet.has(t));
      verifiedTags.length = 0;
      verifiedTags.push(...filtered);
    }
    if (classification === 'miss' && missedTactic.motifLabel) {
      verifiedTags.unshift(
        `Missed ${missedTactic.motifLabel.replace(/^\w/, (c) => c.toUpperCase())}`
      );
    }

    m.classification = classification;
    m.tacticalMotifs = verifiedTags;

    const coach = buildPrioritizedCoachCommentary({
      san: m.san,
      piece: m.piece,
      color: m.color,
      toSquare: m.to as Square,
      ply,
      bestMoveSan,
      missedMoveSan: missedTactic.missedMoveSan,
      classification,
      playedReport,
      bestMoveReport: bestInspection.bestReport,
      missedTacticLabel: missedTactic.motifLabel,
      twoLine,
      evalBefore: bestEval,
      evalAfter,
      winDropPct,
    });
    m.coachHeadline = coach.headline;
    m.coachExplanation = coach.explanation;
    m.coachBestReason = coach.bestReason;
    m.coachEvalSummary = coach.evalSummary;
    m.coachDetails = coach.details;

    // Key Move flagging
    if (
      classification === 'brilliant' ||
      classification === 'great' ||
      classification === 'blunder' ||
      classification === 'miss' ||
      (classification === 'mistake' && expectedLoss >= 0.12)
    ) {
      m.isKeyMove = true;
      m.keyMoveReason =
        classification === 'brilliant'
          ? 'Brilliant Sacrifice'
          : classification === 'great'
          ? 'Only Good Move'
          : classification === 'blunder'
          ? 'Major Blunder'
          : classification === 'miss'
          ? 'Missed Opportunity'
          : 'Critical Mistake';
    } else {
      m.isKeyMove = false;
    }

    // Phase & accuracy tracking
    const nonKingPieces = countNonKingPiecesFromBoard(chessBefore);
    const phase: 'opening' | 'middlegame' | 'endgame' =
      ply <= 20 && nonKingPieces >= 24
        ? 'opening'
        : nonKingPieces <= 12
        ? 'endgame'
        : 'middlegame';

    if (m.color === 'w') {
      whiteCounts[classification]++;
      whiteLosses.push(expectedLoss);
      whitePhaseLosses[phase].push(expectedLoss);
    } else {
      blackCounts[classification]++;
      blackLosses.push(expectedLoss);
      blackPhaseLosses[phase].push(expectedLoss);
    }
  }

  const whiteAccuracy = computeCaps2Accuracy(whiteLosses);
  const blackAccuracy = computeCaps2Accuracy(blackLosses);

  const calcPhase = (arr: number[]) =>
    arr.length > 0 ? computeCaps2Accuracy(arr) : null;

  const whitePhaseAccuracy: PhaseAccuracy = {
    opening: calcPhase(whitePhaseLosses.opening),
    middlegame: calcPhase(whitePhaseLosses.middlegame),
    endgame: calcPhase(whitePhaseLosses.endgame),
  };
  const blackPhaseAccuracy: PhaseAccuracy = {
    opening: calcPhase(blackPhaseLosses.opening),
    middlegame: calcPhase(blackPhaseLosses.middlegame),
    endgame: calcPhase(blackPhaseLosses.endgame),
  };

  // Pick single highlight Key Moment
  let keyMomentMove: AnalyzedMove | null = null;
  const brilliantMove = moves.find((m) => m.classification === 'brilliant');
  const greatMove = moves.find((m) => m.classification === 'great');
  const biggestDrop = moves
    .slice()
    .sort((a, b) => b.expectedLoss - a.expectedLoss)[0];

  if (brilliantMove) {
    keyMomentMove = brilliantMove;
  } else if (biggestDrop && biggestDrop.expectedLoss >= 0.12) {
    keyMomentMove = biggestDrop;
  } else if (greatMove) {
    keyMomentMove = greatMove;
  } else if (moves.length > 0) {
    keyMomentMove = moves[Math.min(moves.length - 1, Math.floor(moves.length / 2))];
  }

  const summary: GameSummary = {
    whiteAccuracy,
    blackAccuracy,
    whiteEstimatedRating: estimateGameRating(game.white.rating, whiteAccuracy),
    blackEstimatedRating: estimateGameRating(game.black.rating, blackAccuracy),
    whiteCounts,
    blackCounts,
    whitePhaseAccuracy,
    blackPhaseAccuracy,
    keyMomentPly: keyMomentMove ? keyMomentMove.ply : null,
    keyMomentTitle: keyMomentMove ? keyMomentMove.coachHeadline : 'Cleanly Played Game',
    keyMomentSubtitle: keyMomentMove
      ? `Move ${keyMomentMove.moveNumber}${keyMomentMove.color === 'w' ? '.' : '...'} · ${keyMomentMove.coachExplanation}`
      : 'Both sides played with steady accuracy throughout.',
    openingName: openingInfo.name,
    eco: openingInfo.eco,
    lastBookPly: openingInfo.lastBookPly,
    totalMoves: Math.ceil(totalMoves / 2),
    depthAnalyzed: depth,
  };

  onProgress?.({ completed: totalMoves, total: totalMoves, stage: 'done' });

  return {
    ...game,
    eco: openingInfo.eco,
    openingName: openingInfo.name,
    moves,
    summary,
  };
}
