import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Cpu,
  ExternalLink,
  Flag,
  FlipVertical2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  SlidersHorizontal,
  Star,
  Target,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  COACH_LIST,
  COACH_PERSONAS,
  formatCoachMessage,
  speakCoachMessage,
  stopCoachSpeech,
} from '../services/coachService';
import {
  computeCaps2Accuracy,
  evalToWinProbForSide,
  formatEvalDisplay,
} from '../services/gameAnalyzer';
import { analysisStockfish } from '../services/stockfishEngine';
import type {
  AnalyzedMove,
  AutoPlayMode,
  BoardTheme,
  CoachDetailMode,
  EngineEval,
  EngineLine,
  EvalBarLocation,
  GameRecord,
  HighlightSideMode,
  MoveClassification,
  PieceColor,
  PieceType,
  ReviewSettings,
} from '../types/chess';
import { playChessSound } from '../utils/sound';
import {
  ChessBoard,
  type BoardArrow,
  type BoardPopupBubble,
} from './ChessBoard';
import {
  CLASSIFICATION_META,
  ClassificationCircleIcon,
} from './ClassificationBadge';
import { CoachAvatar } from './CoachAvatar';
import { EndReviewScreen } from './EndReviewScreen';
import { EvalBar } from './EvalBar';
import { EvalGraph } from './EvalGraph';

interface ReviewWorkspaceProps {
  game: GameRecord;
  initialPly: number;
  initialMode: 'review' | 'analysis';
  settings: ReviewSettings;
  onUpdateSettings: (next: Partial<ReviewSettings>) => void;
  onBackToHighlights: () => void;
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function playSoundForSan(san: string, enabled: boolean) {
  if (!enabled) return;
  if (san.includes('#') || san.includes('+')) playChessSound('check', enabled);
  else if (san.includes('O-O')) playChessSound('castle', enabled);
  else if (san.includes('=')) playChessSound('promote', enabled);
  else if (san.includes('x')) playChessSound('capture', enabled);
  else playChessSound('move', enabled);
}

function formatEvalOneDecimal(ev: EngineEval): string {
  if (ev.type === 'mate') {
    const abs = Math.abs(ev.value);
    if (abs === 0) return '#';
    return ev.value > 0 ? `#${abs}` : `-#${abs}`;
  }
  const pawns = ev.value / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}

interface FrozenCoachSnapshot {
  headline: string;
  body: string;
  bestReason?: string;
  classification: MoveClassification | null;
  isEmptyStart: boolean;
  evalSnapshot: EngineEval;
}

export const ReviewWorkspace: React.FC<ReviewWorkspaceProps> = ({
  game,
  initialPly,
  initialMode,
  settings,
  onUpdateSettings,
  onBackToHighlights,
}) => {
  const [mode, setMode] = useState<'review' | 'analysis'>(initialMode);
  const [showEndScreen, setShowEndScreen] = useState(false);
  const [currentPly, setCurrentPly] = useState<number>(
    Math.max(0, Math.min(game.moves.length, initialPly))
  );
  const [flipped, setFlipped] = useState<boolean>(game.userSide === 'b');

  // Review helpers
  const [bestPreview, setBestPreview] = useState<{
    active: boolean;
    phase: 'reset' | 'played';
    fen: string;
    lastMove: { from: string; to: string } | null;
  } | null>(null);
  const [forcedReveal, setForcedReveal] = useState(false);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [isCoachSpeaking, setIsCoachSpeaking] = useState(false);
  const [showCoachPicker, setShowCoachPicker] = useState(false);
  const [coachExpanded, setCoachExpanded] = useState(false);
  const [linePreview, setLinePreview] = useState<{
    active: boolean;
    fen: string;
    lastMove: { from: string; to: string } | null;
    stepIndex: number;
    movesSan: string[];
  } | null>(null);
  const [moveAnim, setMoveAnim] = useState<{
    animate: boolean;
    key: number;
  }>({ animate: false, key: 0 });
  const [isSteppingNext, setIsSteppingNext] = useState(false);
  const [frozenCoach, setFrozenCoach] = useState<FrozenCoachSnapshot | null>(null);

  // On-board transient popup bubble ("Try again!" / "Correct!")
  const [boardBubble, setBoardBubble] = useState<BoardPopupBubble | null>(null);
  const bubbleTimerRef = useRef<number | null>(null);
  const bestTimerRef = useRef<number | null>(null);
  const nextTimerRef = useRef<number | null>(null);
  const nextRunIdRef = useRef<number>(0);
  const coachScrollRef = useRef<HTMLDivElement | null>(null);

  // Retry Key Move state
  const [retryState, setRetryState] = useState<{
    active: boolean;
    targetMove: AnalyzedMove;
    status: 'prompt' | 'correct' | 'wrong';
    feedback: string;
    attemptedFen?: string;
    attemptedMove?: { from: string; to: string };
  } | null>(null);

  // Self Analysis state
  const [analysisHistory, setAnalysisHistory] = useState<
    { fen: string; san: string; from: string; to: string }[]
  >([]);
  const [liveLines, setLiveLines] = useState<EngineLine[]>([]);
  const [isEngineThinking, setIsEngineThinking] = useState(false);

  // Sheets & Modals
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [showDetailsSheet, setShowDetailsSheet] = useState(false);
  const [showEvalGraphSheet, setShowEvalGraphSheet] = useState(false);
  const [copiedPgn, setCopiedPgn] = useState(false);

  const moveStripRef = useRef<HTMLDivElement | null>(null);

  const isSideHighlighted = useCallback(
    (color: PieceColor) => {
      if (settings.highlightKeyMovesFor === 'you') return color === game.userSide;
      if (settings.highlightKeyMovesFor === 'opponent') return color !== game.userSide;
      return true;
    },
    [settings.highlightKeyMovesFor, game.userSide]
  );

  const cancelBestPreview = useCallback(() => {
    if (bestTimerRef.current !== null) {
      window.clearTimeout(bestTimerRef.current);
      bestTimerRef.current = null;
    }
    setBestPreview(null);
  }, []);

  const cancelNextSequence = useCallback(() => {
    nextRunIdRef.current += 1;
    if (nextTimerRef.current !== null) {
      window.clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    setIsSteppingNext(false);
    setFrozenCoach(null);
  }, []);

  const currentMove: AnalyzedMove | null =
    currentPly > 0 ? game.moves[currentPly - 1] ?? null : null;

  const baseGameFen = currentMove ? currentMove.fenAfter : START_FEN;
  const activeCoach = COACH_PERSONAS[settings.coachId] || COACH_PERSONAS.arthur;

  const coachDisplay = useMemo(() => {
    if (!currentMove) return null;
    return formatCoachMessage(
      currentMove,
      settings.coachId,
      settings.coachDetailMode,
      forcedReveal
    );
  }, [currentMove, settings.coachId, settings.coachDetailMode, forcedReveal]);

  const showTransientBoardBubble = useCallback(
    (bubble: BoardPopupBubble, durationMs = 1150) => {
      if (bubbleTimerRef.current !== null) {
        window.clearTimeout(bubbleTimerRef.current);
      }
      setBoardBubble(bubble);
      bubbleTimerRef.current = window.setTimeout(() => {
        setBoardBubble(null);
        bubbleTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  // Reset transient review states and trigger smooth slide animation when changing ply
  const goToPly = useCallback(
    (nextPly: number, withSound = true, shouldAnimate = true, fromManualAction = true) => {
      if (!Number.isFinite(nextPly)) return;
      if (fromManualAction) {
        cancelNextSequence();
      }
      cancelBestPreview();

      const clamped = Math.max(0, Math.min(game.moves.length, nextPly));
      const targetMove = clamped > 0 ? game.moves[clamped - 1] ?? null : null;
      const forwardMove = clamped > 0 && shouldAnimate;

      setMoveAnim((prev) => ({
        animate: forwardMove,
        key: prev.key + 1,
      }));

      setCurrentPly(clamped);
      setForcedReveal(false);
      setCoachExpanded(false);
      setShowCoachPicker(false);
      if (coachScrollRef.current) {
        coachScrollRef.current.scrollTop = 0;
      }
      setLinePreview(null);
      setRetryState(null);
      setBoardBubble(null);
      setAnalysisHistory([]);
      if (withSound && targetMove) {
        playSoundForSan(targetMove.san, settings.soundEnabled);
      }
    },
    [game.moves, settings.soundEnabled, cancelNextSequence, cancelBestPreview]
  );

  // Determine active board FEN
  const activeBoardFen = useMemo(() => {
    if (mode === 'analysis' && analysisHistory.length > 0) {
      return analysisHistory[analysisHistory.length - 1].fen;
    }
    if (retryState?.active) {
      return retryState.attemptedFen || retryState.targetMove.fenBefore;
    }
    if (bestPreview?.active) {
      return bestPreview.fen;
    }
    if (linePreview?.active) {
      return linePreview.fen;
    }
    return baseGameFen;
  }, [mode, analysisHistory, retryState, bestPreview, linePreview, baseGameFen]);

  const activeLastMove = useMemo(() => {
    if (mode === 'analysis' && analysisHistory.length > 0) {
      const last = analysisHistory[analysisHistory.length - 1];
      return { from: last.from, to: last.to };
    }
    if (retryState?.active) {
      return retryState.attemptedMove || null;
    }
    if (bestPreview?.active) {
      return bestPreview.lastMove;
    }
    if (linePreview?.active) {
      return linePreview.lastMove;
    }
    return currentMove ? { from: currentMove.from, to: currentMove.to } : null;
  }, [mode, analysisHistory, retryState, bestPreview, linePreview, currentMove]);

  // Live Stockfish MultiPV in Self Analysis Mode
  useEffect(() => {
    if (mode !== 'analysis') {
      analysisStockfish.stopCurrent();
      setIsEngineThinking(false);
      return;
    }

    const controller = new AbortController();
    setIsEngineThinking(true);
    setLiveLines([]);

    analysisStockfish
      .evaluatePosition(
        activeBoardFen,
        settings.engineDepth,
        settings.analysisMultiPv,
        (lines) => {
          if (!controller.signal.aborted) {
            setLiveLines(lines);
          }
        },
        controller.signal
      )
      .then((res) => {
        if (!controller.signal.aborted) {
          setLiveLines(res.lines);
          setIsEngineThinking(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setIsEngineThinking(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [mode, activeBoardFen, settings.engineDepth, settings.analysisMultiPv]);

  // Coach Voice narration (wait until sequential Next stepping finishes)
  useEffect(() => {
    if (
      mode !== 'review' ||
      showEndScreen ||
      isSteppingNext ||
      !settings.coachVoiceEnabled ||
      retryState?.active ||
      !coachDisplay ||
      coachDisplay.isSuppressedRoutine
    ) {
      stopCoachSpeech();
      setIsCoachSpeaking(false);
      return;
    }

    speakCoachMessage(
      `${coachDisplay.headline}. ${coachDisplay.body}`,
      settings.coachId,
      {
        onStart: () => setIsCoachSpeaking(true),
        onEnd: () => setIsCoachSpeaking(false),
      }
    );

    return () => {
      stopCoachSpeech();
      setIsCoachSpeaking(false);
    };
  }, [
    mode,
    showEndScreen,
    isSteppingNext,
    currentPly,
    settings.coachVoiceEnabled,
    settings.coachId,
    retryState?.active,
    coachDisplay,
  ]);

  // Cleanup speech, bubble timer, best timer, and Next sequence timers on unmount
  useEffect(() => {
    return () => {
      stopCoachSpeech();
      if (bubbleTimerRef.current !== null) {
        window.clearTimeout(bubbleTimerRef.current);
      }
      if (bestTimerRef.current !== null) {
        window.clearTimeout(bestTimerRef.current);
      }
      if (nextTimerRef.current !== null) {
        window.clearTimeout(nextTimerRef.current);
      }
    };
  }, []);

  // Show Line Autoplay continuation ("Show" button plays 3-5 moves of the engine line)
  useEffect(() => {
    if (!linePreview?.active || !settings.autoplayShowMoves || !currentMove) {
      return;
    }
    const maxMoves = Math.min(5, currentMove.bestLineUci.length);
    if (linePreview.stepIndex >= maxMoves) {
      return;
    }
    const waitMs = Math.max(
      settings.pieceAnimationMs + 80,
      settings.delayBetweenMovesMs + 220
    );
    const timer = window.setTimeout(() => {
      const nextIdx = linePreview.stepIndex;
      const uci = currentMove.bestLineUci[nextIdx];
      if (!uci || uci.length < 4) return;
      try {
        const chess = new Chess(linePreview.fen);
        const mv = chess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? uci[4] : undefined,
        });
        if (mv) {
          playSoundForSan(mv.san, settings.soundEnabled);
          setMoveAnim((prev) => ({ animate: true, key: prev.key + 1 }));
          setLinePreview({
            active: true,
            fen: chess.fen(),
            lastMove: { from: mv.from, to: mv.to },
            stepIndex: nextIdx + 1,
            movesSan: [...linePreview.movesSan, mv.san],
          });
        }
      } catch {
        setLinePreview(null);
      }
    }, waitMs);
    return () => window.clearTimeout(timer);
  }, [
    linePreview,
    settings.autoplayShowMoves,
    settings.pieceAnimationMs,
    settings.delayBetweenMovesMs,
    settings.soundEnabled,
    currentMove,
  ]);

  // Auto-play game timer
  useEffect(() => {
    if (!isAutoPlaying) return;
    if (currentPly >= game.moves.length) {
      setIsAutoPlaying(false);
      return;
    }
    if (settings.coachVoiceEnabled && isCoachSpeaking) {
      return;
    }

    const delay =
      settings.autoPlayMode === 'key_moves'
        ? settings.coachVoiceEnabled
          ? 700
          : 2300
        : settings.coachVoiceEnabled
        ? 550
        : 850;

    const timer = setTimeout(() => {
      if (settings.autoPlayMode === 'key_moves') {
        const nextKey = game.moves.find(
          (m) => m.ply > currentPly && isSideHighlighted(m.color) && m.isKeyMove
        );
        if (nextKey) {
          goToPly(nextKey.ply, true);
        } else {
          goToPly(game.moves.length, true);
          setIsAutoPlaying(false);
        }
      } else {
        goToPly(currentPly + 1, true);
      }
    }, delay);

    return () => clearTimeout(timer);
  }, [
    isAutoPlaying,
    currentPly,
    game.moves,
    goToPly,
    isSideHighlighted,
    settings.autoPlayMode,
    settings.coachVoiceEnabled,
    isCoachSpeaking,
  ]);

  // Keep active move centered inside the horizontal move strip without smooth-scroll shimmer or outer scrolling
  useEffect(() => {
    const container = moveStripRef.current;
    if (!container) return;
    if (currentPly === 0) {
      container.scrollLeft = 0;
      return;
    }
    const activeEl = container.querySelector<HTMLElement>(`[data-ply="${currentPly}"]`);
    if (activeEl) {
      const targetLeft =
        activeEl.offsetLeft - container.clientWidth / 2 + activeEl.offsetWidth / 2;
      container.scrollLeft = Math.max(0, targetLeft);
    }
  }, [currentPly]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showSettingsSheet || showDetailsSheet || showEvalGraphSheet || showEndScreen) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToPly(currentPly - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToPly(currentPly + 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        goToPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        goToPly(game.moves.length);
      } else if (e.key === 'f' || e.key === 'F') {
        setFlipped((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentPly,
    game.moves.length,
    goToPly,
    showSettingsSheet,
    showDetailsSheet,
    showEvalGraphSheet,
    showEndScreen,
  ]);

  // Board arrows calculation matching screenshots
  const boardArrows = useMemo<BoardArrow[]>(() => {
    if (!settings.showArrows) return [];

    if (mode === 'analysis') {
      const styles = [
        { color: '#81B64C', width: 15, opacity: 0.9 },
        { color: '#38BDF8', width: 11, opacity: 0.8 },
        { color: '#A855F7', width: 9, opacity: 0.72 },
      ];
      return liveLines
        .slice(0, settings.analysisMultiPv)
        .filter((l) => l.pvUci[0] && l.pvUci[0].length >= 4)
        .map((l, idx) => ({
          from: l.pvUci[0].slice(0, 2),
          to: l.pvUci[0].slice(2, 4),
          color: styles[idx]?.color || '#94A3B8',
          width: styles[idx]?.width || 10,
          opacity: styles[idx]?.opacity || 0.75,
        }));
    }

    if (retryState?.active || linePreview?.active || isSteppingNext || !currentMove) {
      return [];
    }

    if (bestPreview?.active) {
      if (bestPreview.phase === 'reset' && currentMove.bestMoveUci.length >= 4) {
        return [
          {
            from: currentMove.bestMoveUci.slice(0, 2),
            to: currentMove.bestMoveUci.slice(2, 4),
            color: '#81B64C',
            width: 16,
            opacity: 0.9,
          },
        ];
      }
      return [];
    }

    const arrows: BoardArrow[] = [];
    const isBadMove =
      currentMove.classification === 'inaccuracy' ||
      currentMove.classification === 'mistake' ||
      currentMove.classification === 'miss' ||
      currentMove.classification === 'blunder';

    if (isBadMove) {
      // Solid red arrow showing YOUR bad move (inaccuracy / mistake / miss / blunder)
      if (currentMove.uci !== currentMove.bestMoveUci) {
        arrows.push({
          from: currentMove.from,
          to: currentMove.to,
          color: '#E7746F',
          width: 15,
          opacity: 0.9,
        });
      }

      // Bright green arrow showing engine BEST move immediately on bad moves
      if (
        currentMove.bestMoveUci.length >= 4 &&
        currentMove.bestMoveUci !== currentMove.uci
      ) {
        arrows.push({
          from: currentMove.bestMoveUci.slice(0, 2),
          to: currentMove.bestMoveUci.slice(2, 4),
          color: '#81B64C',
          width: 16,
          opacity: 0.9,
        });
      }
    } else {
      // Good / Excellent / Best / Great / Brilliant / Book: show GREEN arrow for your move only
      arrows.push({
        from: currentMove.from,
        to: currentMove.to,
        color: '#81B64C',
        width: 15,
        opacity: 0.9,
      });
    }

    return arrows;
  }, [
    settings.showArrows,
    settings.analysisMultiPv,
    mode,
    liveLines,
    retryState,
    bestPreview,
    linePreview,
    isSteppingNext,
    currentMove,
  ]);

  // Current Evaluation for EvalBar & Speech Bubble
  const activeEvaluation = useMemo<EngineEval>(() => {
    if (mode === 'analysis' && liveLines.length > 0) {
      return liveLines[0].eval;
    }
    if (frozenCoach) {
      return frozenCoach.evalSnapshot;
    }
    if (bestPreview?.active && currentMove) {
      if (bestPreview.phase === 'played') return currentMove.bestEval;
      const prevMove = currentPly > 1 ? game.moves[currentPly - 2] ?? null : null;
      return prevMove ? prevMove.evalAfter : currentMove.evalBefore;
    }
    if (linePreview?.active && currentMove) {
      return currentMove.bestEval;
    }
    if (currentMove) return currentMove.evalAfter;
    return { type: 'cp', value: 20 };
  }, [mode, liveLines, frozenCoach, bestPreview, linePreview, currentMove, currentPly, game.moves]);

  // Next button: freezes Coach bubble & eval during multi-move glide and swaps directly on landing (zero fade/flash)
  const jumpNextKeyMove = () => {
    cancelBestPreview();
    setLinePreview(null);
    setRetryState(null);
    setBoardBubble(null);
    setIsAutoPlaying(false);

    const nextKey = game.moves.find(
      (m) =>
        m.ply > currentPly &&
        ((m.classification === 'book' &&
          m.isKeyMove &&
          settings.highlightKeyMovesFor !== 'opponent') ||
          (isSideHighlighted(m.color) &&
            (m.classification === 'mistake' ||
              m.classification === 'miss' ||
              m.classification === 'blunder' ||
              m.classification === 'brilliant' ||
              m.classification === 'great')))
    );
    const targetPly = nextKey ? nextKey.ply : game.moves.length;
    if (targetPly <= currentPly) return;

    // Single-ply advance: update immediately with zero freeze or flicker
    if (targetPly === currentPly + 1) {
      goToPly(targetPly, true, true, true);
      return;
    }

    const currentEvalSnap: EngineEval = currentMove
      ? currentMove.evalAfter
      : { type: 'cp', value: 20 };

    const snapshot: FrozenCoachSnapshot =
      currentMove && coachDisplay
        ? {
            headline: coachDisplay.headline,
            body: coachDisplay.body,
            bestReason: currentMove.coachBestReason,
            classification: currentMove.classification,
            isEmptyStart: false,
            evalSnapshot: currentEvalSnap,
          }
        : {
            headline: `Tap Next to start reviewing with ${activeCoach.name}`,
            body: '',
            classification: null,
            isEmptyStart: true,
            evalSnapshot: currentEvalSnap,
          };

    cancelNextSequence();
    const runId = nextRunIdRef.current;
    const fastAnimMs = Math.min(120, settings.pieceAnimationMs);
    const fastDelayBySetting =
      settings.delayBetweenMovesMs === 200
        ? 150
        : settings.delayBetweenMovesMs === 300
        ? 185
        : 270;
    const stepDelay = Math.max(fastAnimMs + 30, fastDelayBySetting);

    setFrozenCoach(snapshot);
    setIsSteppingNext(true);

    const stepLoop = (plyToPlay: number) => {
      if (nextRunIdRef.current !== runId) return;

      const isFinal = plyToPlay >= targetPly;
      goToPly(plyToPlay, true, true, false);

      if (!isFinal) {
        nextTimerRef.current = window.setTimeout(() => {
          stepLoop(plyToPlay + 1);
        }, stepDelay);
      } else {
        // Wait for the final piece slide to land, then reveal target coach message directly
        nextTimerRef.current = window.setTimeout(() => {
          if (nextRunIdRef.current !== runId) return;
          setFrozenCoach(null);
          setIsSteppingNext(false);
          nextTimerRef.current = null;
        }, fastAnimMs);
      }
    };

    stepLoop(currentPly + 1);
  };

  // Best button: returns to previous position first, then animates the engine's best move
  const handlePlayBestMove = () => {
    if (!currentMove) return;
    cancelNextSequence();
    setIsAutoPlaying(false);
    setLinePreview(null);
    setRetryState(null);
    setBoardBubble(null);
    setForcedReveal(true);

    if (bestPreview?.active) {
      cancelBestPreview();
      setMoveAnim((prev) => ({ animate: false, key: prev.key + 1 }));
      return;
    }

    const prevMove = currentPly > 1 ? game.moves[currentPly - 2] ?? null : null;
    const resetLastMove = prevMove ? { from: prevMove.from, to: prevMove.to } : null;

    // Step 1: Return cleanly to previous position (fenBefore)
    setMoveAnim((prev) => ({ animate: false, key: prev.key + 1 }));
    setBestPreview({
      active: true,
      phase: 'reset',
      fen: currentMove.fenBefore,
      lastMove: resetLastMove,
    });

    const bestUci = currentMove.bestMoveUci;
    if (!bestUci || bestUci.length < 4) return;

    if (bestTimerRef.current !== null) {
      window.clearTimeout(bestTimerRef.current);
      bestTimerRef.current = null;
    }

    // Step 2: Play and animate the best move
    bestTimerRef.current = window.setTimeout(() => {
      bestTimerRef.current = null;
      try {
        const chess = new Chess(currentMove.fenBefore);
        const mv = chess.move({
          from: bestUci.slice(0, 2) as Square,
          to: bestUci.slice(2, 4) as Square,
          promotion: bestUci.length > 4 ? (bestUci[4] as PieceType) : undefined,
        });
        if (mv) {
          playSoundForSan(mv.san, settings.soundEnabled);
          setMoveAnim((prev) => ({ animate: true, key: prev.key + 1 }));
          setBestPreview({
            active: true,
            phase: 'played',
            fen: chess.fen(),
            lastMove: { from: mv.from, to: mv.to },
          });
        }
      } catch {
        cancelBestPreview();
      }
    }, 220);
  };

  // Show (bottom left): auto-plays the engine's suggested continuation (3-5 moves) on the board
  const handleShowLine = () => {
    if (!currentMove) return;
    cancelNextSequence();
    cancelBestPreview();
    setIsAutoPlaying(false);
    setForcedReveal(true);
    setRetryState(null);
    setBoardBubble(null);

    const pv = currentMove.bestLineUci;
    const maxMoves = Math.min(5, pv.length);
    if (maxMoves === 0) return;

    if (linePreview?.active) {
      if (settings.autoplayShowMoves || linePreview.stepIndex >= maxMoves) {
        setMoveAnim((prev) => ({ animate: false, key: prev.key + 1 }));
        setLinePreview(null);
        return;
      }
      // Step-by-step manual advance when Autoplay Show Moves is disabled
      const nextIdx = linePreview.stepIndex;
      const uci = pv[nextIdx];
      if (!uci || uci.length < 4) {
        setLinePreview(null);
        return;
      }
      try {
        const chess = new Chess(linePreview.fen);
        const mv = chess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? uci[4] : undefined,
        });
        if (mv) {
          playSoundForSan(mv.san, settings.soundEnabled);
          setMoveAnim((prev) => ({ animate: true, key: prev.key + 1 }));
          setLinePreview({
            active: true,
            fen: chess.fen(),
            lastMove: { from: mv.from, to: mv.to },
            stepIndex: nextIdx + 1,
            movesSan: [...linePreview.movesSan, mv.san],
          });
        }
      } catch {
        setLinePreview(null);
      }
      return;
    }

    const firstUci = pv[0];
    if (!firstUci || firstUci.length < 4) return;
    try {
      const chess = new Chess(currentMove.fenBefore);
      const mv = chess.move({
        from: firstUci.slice(0, 2),
        to: firstUci.slice(2, 4),
        promotion: firstUci.length > 4 ? firstUci[4] : undefined,
      });
      if (mv) {
        playSoundForSan(mv.san, settings.soundEnabled);
        setMoveAnim((prev) => ({ animate: true, key: prev.key + 1 }));
        setLinePreview({
          active: true,
          fen: chess.fen(),
          lastMove: { from: mv.from, to: mv.to },
          stepIndex: 1,
          movesSan: [mv.san],
        });
      }
    } catch {
      // ignore
    }
  };

  const handleStartRetry = () => {
    if (!currentMove) return;
    cancelBestPreview();
    setIsAutoPlaying(false);
    setLinePreview(null);
    setBoardBubble(null);
    setRetryState({
      active: true,
      targetMove: currentMove,
      status: 'prompt',
      feedback: `Find a stronger move for ${currentMove.color === 'w' ? 'White' : 'Black'} instead of ${currentMove.san}.`,
    });
  };

  const handleBoardMove = (from: string, to: string, promotion?: PieceType): boolean => {
    const sourceFen =
      mode === 'analysis'
        ? activeBoardFen
        : retryState?.active
        ? retryState.targetMove.fenBefore
        : null;

    if (!sourceFen) return false;

    try {
      const chess = new Chess(sourceFen);
      const mv = chess.move({ from: from as Square, to: to as Square, promotion: promotion || 'q' });
      if (!mv) return false;

      if (mode === 'analysis') {
        playSoundForSan(mv.san, settings.soundEnabled);
        setMoveAnim((prev) => ({ animate: true, key: prev.key + 1 }));
        setAnalysisHistory((prev) => [
          ...prev,
          { fen: chess.fen(), san: mv.san, from: mv.from, to: mv.to },
        ]);
        return true;
      }

      if (retryState?.active) {
        setMoveAnim((prev) => ({ animate: true, key: prev.key + 1 }));
        const target = retryState.targetMove;
        const playedUci = mv.lan;
        const isBest = playedUci === target.bestMoveUci;

        if (isBest) {
          const sideMoves = game.moves.filter(
            (m) => m.color === target.color && m.classification !== 'book'
          );
          const beforeAcc = computeCaps2Accuracy(sideMoves.map((m) => m.expectedLoss));
          const afterAcc = computeCaps2Accuracy(
            sideMoves.map((m) => (m.ply === target.ply ? 0 : m.expectedLoss))
          );

          playChessSound('correct', settings.soundEnabled);
          showTransientBoardBubble({ square: mv.to, text: 'Correct!', tone: 'correct' }, 1100);
          setRetryState({
            active: true,
            targetMove: target,
            status: 'correct',
            feedback: `Correct! ${mv.san} is the best move.${
              afterAcc > beforeAcc
                ? ` (${beforeAcc.toFixed(1)}% → ${afterAcc.toFixed(1)}%)`
                : ''
            }`,
            attemptedFen: chess.fen(),
            attemptedMove: { from: mv.from, to: mv.to },
          });
          return true;
        }

        playChessSound('error', settings.soundEnabled);
        setRetryState({
          active: true,
          targetMove: target,
          status: 'wrong',
          feedback: `Checking ${mv.san}...`,
          attemptedFen: chess.fen(),
          attemptedMove: { from: mv.from, to: mv.to },
        });

        analysisStockfish
          .evaluatePosition(chess.fen(), 10, 1)
          .then((res) => {
            const evalFound = res.lines[0]?.eval ?? target.evalAfter;
            const bestProb = evalToWinProbForSide(target.bestEval, target.color);
            const triedProb = evalToWinProbForSide(evalFound, target.color);
            const loss = Math.max(0, bestProb - triedProb);

            if (loss <= 0.025) {
              playChessSound('correct', settings.soundEnabled);
              showTransientBoardBubble({ square: mv.to, text: 'Correct!', tone: 'correct' }, 1100);
              setRetryState((prev) =>
                prev && prev.targetMove.ply === target.ply
                  ? {
                      ...prev,
                      status: 'correct',
                      feedback: `Nice find! ${mv.san} keeps the advantage.`,
                    }
                  : prev
              );
            } else {
              showTransientBoardBubble({ square: mv.to, text: 'Try again!', tone: 'error' }, 1200);
              setRetryState((prev) =>
                prev && prev.targetMove.ply === target.ply
                  ? {
                      ...prev,
                      status: 'wrong',
                      feedback: `${mv.san} drops too much (${formatEvalDisplay(evalFound)}). Try again!`,
                      attemptedFen: undefined,
                      attemptedMove: undefined,
                    }
                  : prev
              );
            }
          })
          .catch(() => {});

        return true;
      }
    } catch {
      return false;
    }
    return false;
  };

  const handleTapArrowDest = (square: string) => {
    if (!currentMove || mode !== 'review') return;
    const bestUci = currentMove.bestMoveUci;
    if (bestUci.length >= 4 && bestUci.slice(2, 4) === square) {
      handleShowLine();
    }
  };

  const showRetryButton =
    currentMove !== null &&
    (currentMove.classification === 'mistake' ||
      currentMove.classification === 'miss' ||
      currentMove.classification === 'blunder');

  const isAtEndOfGame = currentPly >= game.moves.length && game.moves.length > 0;

  // Render End-of-Review Summary Screen (scrollable)
  if (showEndScreen) {
    return (
      <EndReviewScreen
        game={game}
        coachId={settings.coachId}
        showCoachAvatar={settings.showCoachAvatar}
        coachVoiceEnabled={settings.coachVoiceEnabled}
        highlightKeyMovesFor={settings.highlightKeyMovesFor}
        onJumpToMove={(ply) => {
          setShowEndScreen(false);
          goToPly(ply);
        }}
        onBackToReview={() => setShowEndScreen(false)}
        onOpenAnalysis={() => {
          setShowEndScreen(false);
          setMode('analysis');
        }}
        onBackToHighlights={onBackToHighlights}
      />
    );
  }

  const desktopStageHeightClass =
    settings.evalBarLocation === 'top'
      ? 'lg:h-[min(calc(100vw-500px),calc(100dvh-124px),640px)]'
      : settings.evalBarLocation === 'left'
      ? 'lg:h-[min(calc(100vw-512px),calc(100dvh-100px),640px)]'
      : 'lg:h-[min(calc(100vw-500px),calc(100dvh-100px),640px)]';

  return (
    // Fixed viewport screen: outer page NEVER scrolls; only inner Coach text & horizontal move strip scroll
    <div className="h-[100dvh] overflow-hidden bg-[#262421] text-slate-100 flex flex-col">
      {/* Top Bar: <- | Game Review | Search | Settings */}
      <header className="shrink-0 z-30 bg-[#211F1C]">
        <div className="mx-auto flex h-11 max-w-6xl items-center justify-between px-2 lg:px-6">
          <button
            type="button"
            onClick={onBackToHighlights}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5 hover:text-white"
            aria-label="Back to Highlights"
          >
            <ArrowLeft size={20} />
          </button>

          <button
            type="button"
            onClick={() => setShowDetailsSheet(true)}
            className="min-w-0 px-2 text-center hover:opacity-85"
          >
            <div className="text-sm sm:text-base font-bold text-white tracking-tight leading-tight">
              {mode === 'analysis' ? 'Self Analysis' : 'Game Review'}
            </div>
            {game.openingName && game.openingName !== 'Unclassified Opening' && (
              <div className="max-w-[200px] sm:max-w-[300px] truncate text-[10px] font-medium text-slate-400 leading-tight">
                {game.openingName}
              </div>
            )}
          </button>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                setIsAutoPlaying(false);
                setLinePreview(null);
                setRetryState(null);
                setBoardBubble(null);
                setAnalysisHistory([]);
                setMode((prev) => (prev === 'review' ? 'analysis' : 'review'));
              }}
              className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                mode === 'analysis'
                  ? 'bg-[#81B64C]/20 text-[#81B64C]'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
              title={mode === 'analysis' ? 'Return to Game Review' : 'Self Analysis'}
              aria-label="Toggle Self Analysis"
            >
              <Search size={19} />
            </button>

            <button
              type="button"
              onClick={() => setShowSettingsSheet(true)}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5 hover:text-white"
              aria-label="Review Settings"
            >
              <Settings size={19} />
            </button>
          </div>
        </div>
      </header>

      {/* Top Horizontal Eval Bar right below header */}
      {settings.evalBarLocation === 'top' && (
        <div className="shrink-0 mx-auto w-full max-w-6xl lg:px-6">
          <EvalBar
            evaluation={activeEvaluation}
            flipped={flipped}
            orientation="horizontal"
            onClick={() => setShowEvalGraphSheet(true)}
          />
        </div>
      )}

      {/* Main Stage:
          Mobile: Coach TOP (fixed 96px box) -> Board MIDDLE (full-width shrink-0 aspect-square locked) -> Move Strip -> Buttons BOTTOM (44px fixed)
          Desktop (lg:): [ Board - FIXED SIZE ] [ Sidebar - EXACT SAME HEIGHT AS BOARD ] */}
      <main className="mx-auto w-full max-w-6xl flex-1 min-h-0 overflow-hidden flex flex-col lg:flex-row lg:items-center lg:justify-center lg:gap-6 lg:px-6 lg:py-3">
        {/* LOCKED CHESSBOARD CONTAINER (never flex-shrinks; aspect-square locked cleanly to viewport) */}
        <div
          className={`relative z-10 w-full lg:w-auto shrink-0 flex flex-col items-center justify-center ${
            mode === 'review' ? 'order-2 my-auto lg:order-1 lg:my-0' : 'order-1 py-1 lg:py-0'
          }`}
        >
          <div
            className={`flex items-stretch gap-1.5 shrink-0 ${
              settings.evalBarLocation === 'bottom'
                ? 'w-[min(100vw,calc(100dvh-266px))] lg:w-[min(calc(100vw-528px),calc(100dvh-128px),612px)] lg:h-[min(calc(100vw-528px),calc(100dvh-128px),612px)]'
                : settings.evalBarLocation === 'left'
                ? 'w-[min(98vw,calc(100dvh-242px))] lg:w-auto lg:h-[min(calc(100vw-512px),calc(100dvh-100px),640px)]'
                : 'w-[min(100vw,calc(100dvh-260px))] lg:w-[min(calc(100vw-500px),calc(100dvh-124px),640px)] lg:h-[min(calc(100vw-500px),calc(100dvh-124px),640px)]'
            }`}
          >
            {settings.evalBarLocation === 'left' && (
              <EvalBar
                evaluation={activeEvaluation}
                flipped={flipped}
                orientation="vertical"
                onClick={() => setShowEvalGraphSheet(true)}
              />
            )}

            <div className="flex-1 min-w-0 lg:flex-none lg:h-full aspect-square shrink-0">
              <ChessBoard
                fen={activeBoardFen}
                flipped={flipped}
                theme={settings.boardTheme}
                lastMove={activeLastMove}
                animateMove={moveAnim.animate}
                animationDurationMs={
                  isSteppingNext
                    ? Math.min(120, settings.pieceAnimationMs)
                    : settings.pieceAnimationMs
                }
                moveAnimationKey={moveAnim.key}
                classification={
                  mode === 'review' &&
                  !isSteppingNext &&
                  !retryState?.active &&
                  !linePreview?.active &&
                  currentMove
                    ? bestPreview?.active
                      ? bestPreview.phase === 'played'
                        ? 'best'
                        : null
                      : currentMove.classification
                    : null
                }
                classificationSquare={
                  bestPreview?.active
                    ? bestPreview.lastMove?.to ?? null
                    : currentMove?.to ?? null
                }
                arrows={boardArrows}
                boardBubble={boardBubble}
                allowMoves={mode === 'analysis' || Boolean(retryState?.active)}
                onMove={handleBoardMove}
                onTapArrowDestination={handleTapArrowDest}
              />
            </div>
          </div>

          {settings.evalBarLocation === 'bottom' && (
            <div className="shrink-0 w-[min(100vw,calc(100dvh-266px))] lg:w-[min(calc(100vw-528px),calc(100dvh-128px),612px)] pt-1">
              <EvalBar
                evaluation={activeEvaluation}
                flipped={flipped}
                orientation="horizontal"
                onClick={() => setShowEvalGraphSheet(true)}
              />
            </div>
          )}
        </div>

        {mode === 'review' ? (
          /* REVIEW SIDEBAR: Mobile uses `contents` (Coach TOP -> Board MIDDLE -> Moves -> Buttons BOTTOM). Desktop locks sidebar height === board height. */
          <div
            className={`contents lg:order-2 lg:flex lg:flex-col lg:w-[420px] xl:w-[440px] lg:shrink-0 lg:min-h-0 ${desktopStageHeightClass} lg:bg-[#211F1C] lg:rounded-2xl lg:border lg:border-white/8 lg:overflow-hidden`}
          >
            {/* LOCKED COACH BOX: Strictly fixed height (96px mobile / 140px desktop), flex-none, padding 10px 14px 0px 14px, gap 4px */}
            <div className="order-1 flex-none w-full max-w-2xl mx-auto px-2.5 py-1 lg:max-w-none lg:order-1 lg:p-3 flex flex-col overflow-hidden">
              {retryState?.active ? (
                <div className="flex items-start gap-2.5 h-[96px] min-h-[96px] max-h-[96px] lg:h-[140px] lg:min-h-[140px] lg:max-h-[140px] flex-none overflow-hidden">
                  {settings.showCoachAvatar && (
                    <CoachAvatar
                      coachId={settings.coachId}
                      size="bust"
                      isSpeaking={false}
                    />
                  )}
                  <div className="relative flex-1 min-w-0 h-[96px] min-h-[96px] max-h-[96px] lg:h-[140px] lg:min-h-[140px] lg:max-h-[140px] flex flex-col overflow-hidden">
                    {settings.showCoachAvatar && (
                      <span
                        aria-hidden="true"
                        className="absolute -left-2 top-5 h-0 w-0 border-y-[7px] border-y-transparent border-r-[9px] border-r-white"
                      />
                    )}
                    <div
                      ref={coachScrollRef}
                      className="h-[96px] min-h-[96px] max-h-[96px] lg:h-[140px] lg:min-h-[140px] lg:max-h-[140px] flex-none w-full rounded-2xl bg-white pt-[10px] pr-[14px] pb-0 pl-[14px] text-[#262421] shadow-md overflow-y-auto overscroll-contain flex flex-col justify-start gap-1"
                    >
                      <div className="flex items-center justify-between gap-2 h-6 shrink-0">
                        <span className="text-xs font-bold text-[#E6912C]">
                          {retryState.status === 'correct' ? 'Correct!' : 'Retry Key Move'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setRetryState(null);
                            setBoardBubble(null);
                          }}
                          className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                        >
                          Exit
                        </button>
                      </div>
                      <p className="text-[13px] font-semibold text-[#262421] leading-[1.35] [text-wrap:pretty] break-words [overflow-wrap:anywhere]">
                        {retryState.feedback}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 h-[96px] min-h-[96px] max-h-[96px] lg:h-[140px] lg:min-h-[140px] lg:max-h-[140px] flex-none overflow-hidden">
                  {settings.showCoachAvatar && (
                    <button
                      type="button"
                      onClick={() => setShowCoachPicker((v) => !v)}
                      disabled={isSteppingNext}
                      className="shrink-0 focus:outline-none disabled:opacity-40 disabled:pointer-events-none"
                      title="Switch Virtual Coach"
                    >
                      <CoachAvatar
                        coachId={settings.coachId}
                        size="bust"
                        isSpeaking={isCoachSpeaking}
                      />
                    </button>
                  )}

                  {showCoachPicker ? (
                    <div
                      ref={coachScrollRef}
                      className="flex-1 min-w-0 h-[96px] min-h-[96px] max-h-[96px] lg:h-[140px] lg:min-h-[140px] lg:max-h-[140px] rounded-2xl bg-[#312E2B] pt-[10px] pr-[14px] pb-0 pl-[14px] border border-white/10 shadow-md overflow-y-auto overscroll-contain flex flex-col justify-start gap-1"
                    >
                      <div className="flex items-center justify-between px-1 shrink-0">
                        <span className="text-[11px] font-semibold text-slate-300">
                          Choose Coach
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowCoachPicker(false)}
                          className="text-[11px] font-semibold text-slate-400 hover:text-white"
                        >
                          Done
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {COACH_LIST.map((coach) => (
                          <button
                            key={coach.id}
                            type="button"
                            onClick={() => {
                              onUpdateSettings({ coachId: coach.id });
                              setShowCoachPicker(false);
                            }}
                            className={`flex flex-col items-center gap-1 rounded-lg p-1.5 text-center ${
                              coach.id === settings.coachId
                                ? 'bg-[#81B64C]/20 ring-1 ring-[#81B64C]'
                                : 'hover:bg-white/5'
                            }`}
                          >
                            <CoachAvatar coachId={coach.id} size="sm" />
                            <span className="truncate w-full text-[10px] font-semibold text-white">
                              {coach.name.replace('Coach ', '')}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : frozenCoach ? (
                    <div className="relative flex-1 min-w-0 h-[96px] min-h-[96px] max-h-[96px] lg:h-[140px] lg:min-h-[140px] lg:max-h-[140px] flex flex-col overflow-hidden">
                      {settings.showCoachAvatar && (
                        <span
                          aria-hidden="true"
                          className="absolute -left-2 top-5 h-0 w-0 border-y-[7px] border-y-transparent border-r-[9px] border-r-white"
                        />
                      )}
                      <div
                        ref={coachScrollRef}
                        className="h-[96px] min-h-[96px] max-h-[96px] lg:h-[140px] lg:min-h-[140px] lg:max-h-[140px] flex-none w-full rounded-2xl bg-white pt-[10px] pr-[14px] pb-0 pl-[14px] text-[#262421] shadow-md overflow-y-auto overscroll-contain flex flex-col justify-start gap-1"
                      >
                        <div className="flex items-center justify-between gap-2 h-6 shrink-0 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            {frozenCoach.classification && (
                              <ClassificationCircleIcon
                                type={frozenCoach.classification}
                                size={18}
                              />
                            )}
                            <span className="truncate text-[13px] sm:text-sm font-bold text-[#262421]">
                              {frozenCoach.headline}
                            </span>
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled
                              aria-label="Listen to Coach"
                              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 opacity-40 pointer-events-none"
                            >
                              <Volume2 size={13} />
                            </button>
                            <button
                              type="button"
                              disabled
                              aria-label="Expand"
                              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 opacity-40 pointer-events-none"
                            >
                              <ChevronDown size={15} />
                            </button>
                          </div>
                        </div>

                        {!frozenCoach.isEmptyStart &&
                          (frozenCoach.body || frozenCoach.bestReason) && (() => {
                            const bodyPart = frozenCoach.body.trim();
                            const bestPart = frozenCoach.bestReason?.trim();
                            const flowedFrozenText =
                              bodyPart && bestPart
                                ? /[.!?]$/.test(bodyPart)
                                  ? `${bodyPart} ${bestPart}`
                                  : `${bodyPart}. ${bestPart}`
                                : bodyPart || bestPart || '';
                            return (
                              <p className="text-[13px] text-[#3C3935] leading-[1.35] line-clamp-2 [text-wrap:pretty] break-words [overflow-wrap:anywhere]">
                                {flowedFrozenText}
                              </p>
                            );
                          })()}

                        <button
                          type="button"
                          disabled
                          className="self-start shrink-0 p-0 m-0 leading-[14px] text-xs font-semibold text-[#5C8B32] opacity-40 pointer-events-none"
                        >
                          Show more
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="relative flex-1 min-w-0 h-[96px] min-h-[96px] max-h-[96px] lg:h-[140px] lg:min-h-[140px] lg:max-h-[140px] flex flex-col overflow-hidden">
                      {settings.showCoachAvatar && (
                        <span
                          aria-hidden="true"
                          className="absolute -left-2 top-5 h-0 w-0 border-y-[7px] border-y-transparent border-r-[9px] border-r-white"
                        />
                      )}
                      <div
                        ref={coachScrollRef}
                        className="h-[96px] min-h-[96px] max-h-[96px] lg:h-[140px] lg:min-h-[140px] lg:max-h-[140px] flex-none w-full rounded-2xl bg-white pt-[10px] pr-[14px] pb-0 pl-[14px] text-[#262421] shadow-md overflow-y-auto overscroll-contain flex flex-col justify-start gap-1"
                      >
                        {linePreview?.active && currentMove ? (
                          <div className="flex items-center justify-between gap-2 min-h-[24px] shrink-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <ClassificationCircleIcon type="best" size={18} />
                              <span className="text-[13px] sm:text-sm font-bold text-[#262421] [text-wrap:pretty] break-words [overflow-wrap:anywhere]">
                                Best line: {linePreview.movesSan.join(' ')}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setMoveAnim((prev) => ({ animate: false, key: prev.key + 1 }));
                                setLinePreview(null);
                              }}
                              className="shrink-0 rounded-md bg-[#EFEFEF] px-2 py-0.5 text-xs font-bold text-[#262421] hover:bg-slate-200"
                            >
                              Back
                            </button>
                          </div>
                        ) : currentMove && coachDisplay ? (
                          (() => {
                            const isSuboptimal =
                              currentMove.classification === 'inaccuracy' ||
                              currentMove.classification === 'mistake' ||
                              currentMove.classification === 'miss' ||
                              currentMove.classification === 'blunder';
                            const fallbackBestReason =
                              isSuboptimal &&
                              currentMove.bestMoveSan &&
                              currentMove.bestMoveSan !== currentMove.san
                                ? `Best was ${currentMove.bestMoveSan}.`
                                : undefined;
                            const bestReasonText =
                              currentMove.coachBestReason || fallbackBestReason;
                            const evalSummaryText =
                              currentMove.coachEvalSummary ||
                              `Eval: ${formatEvalOneDecimal(currentMove.evalBefore)} → ${formatEvalOneDecimal(currentMove.evalAfter)}`;
                            const hasBestLine =
                              currentMove.bestLineSan.length > 0 &&
                              currentMove.classification !== 'book';
                            const hasExpandable = Boolean(
                              isSuboptimal ||
                                currentMove.coachDetails ||
                                hasBestLine ||
                                evalSummaryText
                            );

                            const cleanBody = coachDisplay.body.trim();
                            const cleanBest = bestReasonText?.trim();
                            const combinedParagraph =
                              cleanBody && cleanBest
                                ? /[.!?]$/.test(cleanBody)
                                  ? `${cleanBody} ${cleanBest}`
                                  : `${cleanBody}. ${cleanBest}`
                                : cleanBody || cleanBest || '';

                            return (
                              <div className="flex flex-col justify-start gap-1 min-w-0">
                                {/* Layer 1: Headline + Always-mounted Audio & Expand buttons */}
                                <div className="flex items-center justify-between gap-2 h-6 shrink-0 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (hasExpandable && !isSteppingNext) {
                                        setCoachExpanded((v) => !v);
                                      }
                                    }}
                                    className="flex items-center gap-1.5 min-w-0 text-left focus:outline-none"
                                  >
                                    <ClassificationCircleIcon
                                      type={currentMove.classification}
                                      size={18}
                                    />
                                    <span className="truncate text-[13px] sm:text-sm font-bold text-[#262421]">
                                      {coachDisplay.headline}
                                    </span>
                                  </button>

                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={isSteppingNext}
                                      onClick={() => {
                                        if (isCoachSpeaking) {
                                          stopCoachSpeech();
                                          setIsCoachSpeaking(false);
                                        } else {
                                          speakCoachMessage(
                                            `${coachDisplay.headline}. ${combinedParagraph}`,
                                            settings.coachId,
                                            {
                                              onStart: () => setIsCoachSpeaking(true),
                                              onEnd: () => setIsCoachSpeaking(false),
                                            }
                                          );
                                        }
                                      }}
                                      className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40 disabled:pointer-events-none"
                                      title={isCoachSpeaking ? 'Stop Voice' : 'Listen'}
                                      aria-label="Listen to Coach"
                                    >
                                      {isCoachSpeaking ? (
                                        <VolumeX size={13} />
                                      ) : (
                                        <Volume2 size={13} />
                                      )}
                                    </button>

                                    <button
                                      type="button"
                                      disabled={!hasExpandable || isSteppingNext}
                                      onClick={() => setCoachExpanded((v) => !v)}
                                      className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none"
                                      aria-label={coachExpanded ? 'Collapse' : 'Expand'}
                                    >
                                      {coachExpanded ? (
                                        <ChevronUp size={15} />
                                      ) : (
                                        <ChevronDown size={15} />
                                      )}
                                    </button>
                                  </div>
                                </div>

                                {/* Layer 2: ONE flowing paragraph with line-height 1.35 */}
                                {combinedParagraph && (
                                  <p
                                    className={`text-[13px] text-[#3C3935] leading-[1.35] [text-wrap:pretty] break-words [overflow-wrap:anywhere] ${
                                      coachExpanded ? '' : 'line-clamp-2'
                                    }`}
                                  >
                                    {combinedParagraph}
                                  </p>
                                )}

                                {/* Always-mounted Show more / Show less button with zero extra bottom margin */}
                                <button
                                  type="button"
                                  disabled={!hasExpandable || isSteppingNext}
                                  onClick={() => setCoachExpanded((v) => !v)}
                                  className="self-start shrink-0 p-0 m-0 leading-[14px] text-xs font-semibold text-[#5C8B32] hover:underline disabled:opacity-40 disabled:pointer-events-none"
                                >
                                  {coachExpanded ? 'Show less' : 'Show more'}
                                </button>

                                {/* Layer 3: Expanded Details inside the fixed scrollable box */}
                                {coachExpanded && (
                                  <div className="border-t border-slate-200 pt-1.5 flex flex-col justify-start gap-1 pb-2 min-w-0">
                                    <p className="text-[11px] font-mono text-slate-500 leading-[1.35] tabular-nums [text-wrap:pretty] break-words [overflow-wrap:anywhere]">
                                      {evalSummaryText}
                                      {currentMove.coachDetails
                                        ? ` — ${currentMove.coachDetails}`
                                        : ''}
                                    </p>
                                    {hasBestLine && (
                                      <div className="flex items-center justify-start gap-2 min-w-0">
                                        <span className="min-w-0 font-mono text-[11px] text-slate-600 break-words [overflow-wrap:anywhere]">
                                          Line: {currentMove.bestLineSan.slice(0, 5).join(' ')}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={handleShowLine}
                                          className="shrink-0 text-[11px] font-bold text-[#5C8B32] hover:underline"
                                        >
                                          Show line
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })()
                        ) : (
                          <div className="flex flex-col justify-start gap-1 min-w-0">
                            <div className="flex items-center justify-between gap-2 h-6 shrink-0">
                              <span className="truncate text-[13px] sm:text-sm font-bold text-[#262421]">
                                {activeCoach.name}
                              </span>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled
                                  aria-label="Listen to Coach"
                                  className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 opacity-40 pointer-events-none"
                                >
                                  <Volume2 size={13} />
                                </button>
                                <button
                                  type="button"
                                  disabled
                                  aria-label="Expand"
                                  className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 opacity-40 pointer-events-none"
                                >
                                  <ChevronDown size={15} />
                                </button>
                              </div>
                            </div>
                            <p className="text-[13px] font-semibold text-[#262421] leading-[1.35] [text-wrap:pretty] break-words [overflow-wrap:anywhere]">
                              Tap Next to start reviewing with {activeCoach.name}.
                            </p>
                            <button
                              type="button"
                              disabled
                              className="self-start shrink-0 p-0 m-0 leading-[14px] text-xs font-semibold text-[#5C8B32] opacity-40 pointer-events-none"
                            >
                              Show more
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* HORIZONTAL MOVE STRIP (Directly below board on mobile via order-3; wraps inside remaining height on desktop) */}
            <div className="order-3 shrink-0 w-full max-w-2xl mx-auto lg:max-w-none lg:flex-1 lg:min-h-0 lg:order-2 flex items-center lg:items-start bg-[#262421] lg:bg-[#211F1C] border-t border-white/6 px-1 py-0.5 lg:py-2">
              <button
                type="button"
                onClick={() => {
                  if (linePreview?.active) {
                    setMoveAnim((prev) => ({ animate: false, key: prev.key + 1 }));
                    setLinePreview(null);
                  } else {
                    goToPly(currentPly - 1, true, false);
                  }
                }}
                disabled={currentPly === 0 && !linePreview?.active}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5 disabled:opacity-40 disabled:pointer-events-none lg:hidden"
                aria-label="Previous Move"
              >
                <ChevronLeft size={19} />
              </button>

              <div
                ref={moveStripRef}
                className="flex flex-1 items-center gap-1.5 overflow-x-auto lg:h-full lg:flex-wrap lg:content-start lg:overflow-x-hidden lg:overflow-y-auto px-1 lg:px-2.5 py-0.5 text-xs font-mono tabular-nums [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {game.openingName && game.openingName !== 'Unclassified Opening' && (
                  <button
                    type="button"
                    data-ply="0"
                    onClick={() => goToPly(0, false, false)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-sans ${
                      currentPly === 0
                        ? 'bg-[#484541] border border-white/20 text-white font-semibold'
                        : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                    }`}
                    title={`${game.eco} · ${game.openingName}`}
                  >
                    <ClassificationCircleIcon type="book" size={14} />
                    <span className="max-w-[170px] truncate">{game.openingName}</span>
                  </button>
                )}

                {game.moves.map((m) => {
                  const isActive = m.ply === currentPly;
                  const showFlag =
                    isActive ||
                    (isSideHighlighted(m.color) &&
                      (m.classification === 'brilliant' ||
                        m.classification === 'great' ||
                        m.classification === 'mistake' ||
                        m.classification === 'miss' ||
                        m.classification === 'blunder' ||
                        m.classification === 'book'));

                  return (
                    <React.Fragment key={m.ply}>
                      {m.color === 'w' && (
                        <span className="text-slate-500 pl-1 select-none shrink-0">
                          {m.moveNumber}.
                        </span>
                      )}
                      <button
                        type="button"
                        data-ply={m.ply}
                        onClick={() => goToPly(m.ply, true, m.ply > currentPly)}
                        className={`flex shrink-0 items-center gap-1 rounded-md px-2 py-1 ${
                          isActive
                            ? 'bg-[#484541] border border-white/20 text-white font-bold'
                            : 'text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        {showFlag && (
                          <ClassificationCircleIcon
                            type={m.classification}
                            size={15}
                          />
                        )}
                        <span>{m.san}</span>
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => goToPly(currentPly + 1, true, true)}
                disabled={currentPly >= game.moves.length}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5 disabled:opacity-40 disabled:pointer-events-none lg:hidden"
                aria-label="Next Move"
              >
                <ChevronRight size={19} />
              </button>
            </div>

            {/* BOTTOM 4-ACTION BAR: Always-mounted fixed 44px button row (never disappears; disabled + opacity-40 during animation) */}
            <div className="order-4 shrink-0 w-full max-w-2xl mx-auto lg:max-w-none lg:order-3 grid grid-cols-[1fr_1fr_1fr_1.7fr] items-center gap-1.5 bg-[#211F1C] border-t border-white/6 px-2.5 py-1.5 pb-safe">
              <button
                type="button"
                disabled={!currentMove || isSteppingNext}
                onClick={handleShowLine}
                className={`flex h-[44px] min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold disabled:opacity-40 disabled:pointer-events-none ${
                  linePreview?.active
                    ? 'bg-white/10 text-[#81B64C]'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <Flag size={15} />
                <span>{linePreview?.active ? 'Stop' : 'Show'}</span>
              </button>

              <button
                type="button"
                disabled={!currentMove || isSteppingNext}
                onClick={handlePlayBestMove}
                className={`flex h-[44px] min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold disabled:opacity-40 disabled:pointer-events-none ${
                  bestPreview?.active
                    ? 'bg-white/10 text-[#81B64C]'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <Star size={15} />
                <span>Best</span>
              </button>

              <button
                type="button"
                disabled={!showRetryButton || isSteppingNext}
                onClick={handleStartRetry}
                className={`flex h-[44px] min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold disabled:opacity-40 disabled:pointer-events-none ${
                  retryState?.active
                    ? 'bg-white/10 text-[#E5A93C]'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <RotateCcw size={15} />
                <span>Retry</span>
              </button>

              <button
                type="button"
                disabled={isSteppingNext || game.moves.length === 0}
                onClick={isAtEndOfGame ? () => setShowEndScreen(true) : jumpNextKeyMove}
                className="flex h-[44px] min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#81B64C] text-base font-bold text-white shadow-md hover:bg-[#91C85A] disabled:opacity-40 disabled:pointer-events-none"
              >
                {isAtEndOfGame ? (
                  <>
                    <Trophy size={16} />
                    <span>Summary</span>
                  </>
                ) : (
                  <span>Next</span>
                )}
              </button>
            </div>
          </div>
        ) : (
          /* MODE B: SELF ANALYSIS (Side panel matching board height on desktop / below board on mobile) */
          <div
            className={`order-2 flex-1 min-h-0 ${desktopStageHeightClass} lg:flex-none lg:w-[420px] xl:w-[440px] lg:shrink-0 flex flex-col justify-between w-full max-w-2xl mx-auto lg:max-w-none lg:order-2 bg-[#211F1C] border-t lg:border lg:border-white/8 lg:rounded-2xl px-3 py-2.5 pb-safe space-y-2 overflow-hidden`}
          >
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-extrabold font-mono tabular-nums text-white">
                  {liveLines[0]
                    ? formatEvalDisplay(liveLines[0].eval)
                    : formatEvalDisplay(activeEvaluation)}
                </span>
                <span className="text-xs text-slate-400">
                  {isEngineThinking
                    ? `Depth ${liveLines[0]?.depth ?? 0}/${settings.engineDepth}`
                    : `Stockfish D${settings.engineDepth}`}
                </span>
              </div>

              {analysisHistory.length > 0 && (
                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setAnalysisHistory((prev) => prev.slice(0, -1))}
                    className="flex items-center gap-1 rounded-lg bg-[#312E2B] px-2.5 py-1 text-slate-200 hover:text-white"
                  >
                    <Undo2 size={13} />
                    <span>Undo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnalysisHistory([])}
                    className="rounded-lg bg-[#312E2B] px-2.5 py-1 text-rose-400 hover:text-rose-300"
                  >
                    Reset
                  </button>
                </div>
              )}
            </div>

            {/* Tappable Engine Lines */}
            <div className="space-y-1 flex-1 min-h-0 overflow-y-auto">
              {liveLines.length === 0 ? (
                <div className="rounded-lg bg-[#312E2B] px-3 py-2 text-xs text-slate-400">
                  Drag or tap any piece on the board — calculating lines...
                </div>
              ) : (
                liveLines.slice(0, settings.analysisMultiPv).map((line, idx) => {
                  const evalStr = formatEvalDisplay(line.eval);
                  const whiteAdv =
                    line.eval.type === 'mate'
                      ? line.eval.value > 0
                      : line.eval.value >= 0;
                  const dotColors = ['#81B64C', '#38BDF8', '#A855F7'];
                  return (
                    <button
                      key={line.multipv}
                      type="button"
                      onClick={() => {
                        const firstUci = line.pvUci[0];
                        if (firstUci && firstUci.length >= 4) {
                          handleBoardMove(
                            firstUci.slice(0, 2),
                            firstUci.slice(2, 4),
                            firstUci.length > 4
                              ? (firstUci[4] as PieceType)
                              : undefined
                          );
                        }
                      }}
                      className="flex w-full items-center gap-2 rounded-lg bg-[#312E2B] px-2.5 py-1.5 text-left hover:bg-[#3A3733] transition-colors"
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: dotColors[idx] || '#94A3B8' }}
                      />
                      <span
                        className={`w-12 shrink-0 rounded-sm py-0.5 text-center font-mono text-[11px] font-bold tabular-nums ${
                          whiteAdv
                            ? 'bg-white text-[#262421]'
                            : 'bg-[#403D39] text-white'
                        }`}
                      >
                        {evalStr}
                      </span>
                      <span className="truncate font-mono text-xs text-slate-200">
                        {line.pvSan.slice(0, 6).join(' ')}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Bottom Self Analysis Controls: Options, + MultiPV, Engine Depth, Flip, Review */}
            <div className="shrink-0 grid grid-cols-5 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setShowSettingsSheet(true)}
                className="flex h-11 items-center justify-center gap-1 rounded-xl bg-[#312E2B] text-xs font-semibold text-slate-200 hover:bg-[#3A3733]"
                title="Options"
              >
                <SlidersHorizontal size={14} />
                <span className="hidden sm:inline">Options</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next =
                    settings.analysisMultiPv === 3
                      ? 1
                      : ((settings.analysisMultiPv + 1) as 1 | 2 | 3);
                  onUpdateSettings({ analysisMultiPv: next });
                }}
                className="flex h-11 items-center justify-center gap-1 rounded-xl bg-[#312E2B] text-xs font-semibold text-slate-200 hover:bg-[#3A3733]"
                title="MultiPV Lines"
              >
                <Plus size={14} className="text-[#81B64C]" />
                <span className="font-mono">{settings.analysisMultiPv}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextDepth =
                    settings.engineDepth === 10
                      ? 14
                      : settings.engineDepth === 14
                      ? 18
                      : 10;
                  onUpdateSettings({ engineDepth: nextDepth });
                }}
                className="flex h-11 items-center justify-center gap-1 rounded-xl bg-[#312E2B] text-xs font-semibold text-slate-200 hover:bg-[#3A3733]"
                title="Engine Depth"
              >
                <Cpu size={14} className="text-sky-400" />
                <span className="font-mono">D{settings.engineDepth}</span>
              </button>

              <button
                type="button"
                onClick={() => setFlipped((v) => !v)}
                className="flex h-11 items-center justify-center rounded-xl bg-[#312E2B] text-slate-200 hover:bg-[#3A3733]"
                title="Flip Board"
              >
                <FlipVertical2 size={15} />
              </button>

              <button
                type="button"
                onClick={() => setMode('review')}
                className="flex h-11 items-center justify-center rounded-xl bg-[#81B64C] text-xs font-bold text-white hover:bg-[#91C85A]"
              >
                Review
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Eval Graph Sheet (Opened by tapping the Eval Bar) */}
      {showEvalGraphSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs"
          onClick={() => setShowEvalGraphSheet(false)}
        >
          <div
            className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-white/12 bg-[#262421] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-600 sm:hidden" />
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white">Evaluation Graph</h2>
                <p className="text-xs text-slate-400">
                  Tap any point to jump to that move
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEvalGraphSheet(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <EvalGraph
              moves={game.moves}
              currentPly={currentPly}
              onSelectPly={(ply) => {
                goToPly(ply);
                setShowEvalGraphSheet(false);
              }}
              height={130}
            />
          </div>
        </div>
      )}

      {/* Settings Bottom Sheet / Modal */}
      {showSettingsSheet && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-white/12 bg-[#262421] p-5 shadow-2xl space-y-5">
            <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-600 sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">
                Review & Coach Settings
              </h2>
              <button
                type="button"
                onClick={() => setShowSettingsSheet(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-5 text-sm">
              {/* Quick Actions: Flip Board, Key-Move Walkthrough, End Summary */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFlipped((v) => !v);
                    setShowSettingsSheet(false);
                  }}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#312E2B] text-xs font-semibold text-slate-200 hover:bg-[#3A3733]"
                >
                  <FlipVertical2 size={14} />
                  <span>Flip Board</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSettings({ autoPlayMode: 'key_moves' });
                    setIsAutoPlaying((v) => !v);
                    setShowSettingsSheet(false);
                  }}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#312E2B] text-xs font-semibold text-slate-200 hover:bg-[#3A3733]"
                >
                  {isAutoPlaying ? <Pause size={14} /> : <Play size={14} />}
                  <span>Walkthrough</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsSheet(false);
                    setShowEndScreen(true);
                  }}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#312E2B] text-xs font-semibold text-[#81B64C] hover:bg-[#3A3733]"
                >
                  <Target size={14} />
                  <span>Summary</span>
                </button>
              </div>

              {/* Virtual Coach Settings */}
              <div className="space-y-3.5 pb-4 border-b border-white/8">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Virtual Coach
                </div>

                <div>
                  <div className="font-medium text-white mb-2">Coach Persona</div>
                  <div className="grid grid-cols-2 gap-2">
                    {COACH_LIST.map((coach) => {
                      const active = settings.coachId === coach.id;
                      return (
                        <button
                          key={coach.id}
                          type="button"
                          onClick={() => onUpdateSettings({ coachId: coach.id })}
                          className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                            active
                              ? 'border-[#81B64C] bg-[#81B64C]/15'
                              : 'border-white/10 bg-[#312E2B] hover:border-white/20'
                          }`}
                        >
                          <CoachAvatar coachId={coach.id} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-white">
                              {coach.name}
                            </div>
                            <div className="truncate text-[11px] text-slate-400">
                              {coach.role}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-white">Show Coach Avatar</div>
                    <div className="text-xs text-slate-400">
                      Display Coach beside speech bubble
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ showCoachAvatar: !settings.showCoachAvatar })
                    }
                    className={`h-7 w-12 rounded-full transition-colors p-1 ${
                      settings.showCoachAvatar ? 'bg-[#81B64C]' : 'bg-slate-600'
                    }`}
                  >
                    <div
                      className={`h-5 w-5 rounded-full bg-white transition-transform ${
                        settings.showCoachAvatar ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-white">Coach Voice</div>
                    <div className="text-xs text-slate-400">
                      Read move commentary aloud automatically
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextVal = !settings.coachVoiceEnabled;
                      if (!nextVal) {
                        stopCoachSpeech();
                        setIsCoachSpeaking(false);
                      }
                      onUpdateSettings({ coachVoiceEnabled: nextVal });
                    }}
                    className={`h-7 w-12 rounded-full transition-colors p-1 ${
                      settings.coachVoiceEnabled ? 'bg-[#81B64C]' : 'bg-slate-600'
                    }`}
                  >
                    <div
                      className={`h-5 w-5 rounded-full bg-white transition-transform ${
                        settings.coachVoiceEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div>
                  <div className="font-medium text-white mb-2">
                    Coach Explanations
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'key_only', label: 'Key Moves Only' },
                        { id: 'every_move', label: 'Every Move' },
                      ] as { id: CoachDetailMode; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateSettings({ coachDetailMode: opt.id })}
                        className={`h-10 rounded-xl border text-xs font-semibold ${
                          settings.coachDetailMode === opt.id
                            ? 'border-[#81B64C] bg-[#81B64C]/15 text-[#9FD366]'
                            : 'border-white/10 bg-[#312E2B] text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="font-medium text-white mb-2">
                    Auto-Play Mode
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'all_moves', label: 'All Moves' },
                        { id: 'key_moves', label: 'Key Moves' },
                      ] as { id: AutoPlayMode; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateSettings({ autoPlayMode: opt.id })}
                        className={`h-10 rounded-xl border text-xs font-semibold ${
                          settings.autoPlayMode === opt.id
                            ? 'border-[#81B64C] bg-[#81B64C]/15 text-[#9FD366]'
                            : 'border-white/10 bg-[#312E2B] text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-white">Autoplay Show Moves</div>
                    <div className="text-xs text-slate-400">
                      Automatically play through suggested lines when using Show
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ autoplayShowMoves: !settings.autoplayShowMoves })
                    }
                    className={`h-7 w-12 shrink-0 rounded-full transition-colors p-1 ${
                      settings.autoplayShowMoves ? 'bg-[#81B64C]' : 'bg-slate-600'
                    }`}
                  >
                    <div
                      className={`h-5 w-5 rounded-full bg-white transition-transform ${
                        settings.autoplayShowMoves ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div>
                  <div className="font-medium text-white mb-1">
                    Highlight Key Moves For
                  </div>
                  <div className="text-xs text-slate-400 mb-2">
                    Choose whether Game Review highlights key moves for you, your opponent, or both players.
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'you', label: 'You' },
                        { id: 'opponent', label: 'Opponent' },
                        { id: 'both', label: 'Both' },
                      ] as { id: HighlightSideMode; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ highlightKeyMovesFor: opt.id })
                        }
                        className={`h-10 rounded-xl border text-xs font-semibold ${
                          settings.highlightKeyMovesFor === opt.id
                            ? 'border-[#81B64C] bg-[#81B64C]/15 text-[#9FD366]'
                            : 'border-white/10 bg-[#312E2B] text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="font-medium text-white mb-1">
                    Delay Between Moves
                  </div>
                  <div className="text-xs text-slate-400 mb-2">
                    Pause between moves when Next or Show plays lines automatically
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { ms: 200, label: 'Fast (200ms)' },
                        { ms: 300, label: 'Normal (300ms)' },
                        { ms: 500, label: 'Slow (500ms)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.ms}
                        type="button"
                        onClick={() => onUpdateSettings({ delayBetweenMovesMs: opt.ms })}
                        className={`h-10 rounded-xl border text-xs font-semibold ${
                          settings.delayBetweenMovesMs === opt.ms
                            ? 'border-[#81B64C] bg-[#81B64C]/15 text-[#9FD366]'
                            : 'border-white/10 bg-[#312E2B] text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Board & Pieces
              </div>

              <div>
                <div className="font-medium text-white mb-2">
                  Piece Animation
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { ms: 120, label: 'Fast (120ms)' },
                      { ms: 200, label: 'Normal (200ms)' },
                      { ms: 280, label: 'Smooth (280ms)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.ms}
                      type="button"
                      onClick={() => onUpdateSettings({ pieceAnimationMs: opt.ms })}
                      className={`h-10 rounded-xl border text-xs font-semibold ${
                        settings.pieceAnimationMs === opt.ms
                          ? 'border-[#81B64C] bg-[#81B64C]/15 text-[#9FD366]'
                          : 'border-white/10 bg-[#312E2B] text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium text-white">Show Best Moves</div>
                  <div className="text-xs text-slate-400">
                    Always highlight the green best-move arrow in Review
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ showBestMoves: !settings.showBestMoves })
                  }
                  className={`h-7 w-12 rounded-full transition-colors p-1 ${
                    settings.showBestMoves ? 'bg-[#81B64C]' : 'bg-slate-600'
                  }`}
                >
                  <div
                    className={`h-5 w-5 rounded-full bg-white transition-transform ${
                      settings.showBestMoves ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium text-white">Show Arrows</div>
                  <div className="text-xs text-slate-400">
                    Render engine arrows on the chessboard
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ showArrows: !settings.showArrows })
                  }
                  className={`h-7 w-12 rounded-full transition-colors p-1 ${
                    settings.showArrows ? 'bg-[#81B64C]' : 'bg-slate-600'
                  }`}
                >
                  <div
                    className={`h-5 w-5 rounded-full bg-white transition-transform ${
                      settings.showArrows ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {settings.soundEnabled ? (
                    <Volume2 size={16} className="text-[#81B64C]" />
                  ) : (
                    <VolumeX size={16} className="text-slate-400" />
                  )}
                  <span className="font-medium text-white">Sound Effects</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ soundEnabled: !settings.soundEnabled })
                  }
                  className={`h-7 w-12 rounded-full transition-colors p-1 ${
                    settings.soundEnabled ? 'bg-[#81B64C]' : 'bg-slate-600'
                  }`}
                >
                  <div
                    className={`h-5 w-5 rounded-full bg-white transition-transform ${
                      settings.soundEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div>
                <div className="font-medium text-white mb-2">
                  Eval Bar Location
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'top', label: 'Top' },
                      { id: 'left', label: 'Left' },
                      { id: 'bottom', label: 'Bottom' },
                    ] as { id: EvalBarLocation; label: string }[]
                  ).map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => onUpdateSettings({ evalBarLocation: loc.id })}
                      className={`h-10 rounded-xl border text-xs font-semibold ${
                        settings.evalBarLocation === loc.id
                          ? 'border-[#81B64C] bg-[#81B64C]/15 text-[#9FD366]'
                          : 'border-white/10 bg-[#312E2B] text-slate-300'
                      }`}
                    >
                      {loc.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-medium text-white mb-2">
                  Engine Strength (Depth)
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([10, 14, 18] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onUpdateSettings({ engineDepth: d })}
                      className={`h-10 rounded-xl border text-xs font-semibold font-mono ${
                        settings.engineDepth === d
                          ? 'border-[#81B64C] bg-[#81B64C]/15 text-[#9FD366]'
                          : 'border-white/10 bg-[#312E2B] text-slate-300'
                      }`}
                    >
                      Depth {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-medium text-white mb-2">Board Theme</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['sage', 'walnut', 'slate'] as BoardTheme[]).map((th) => (
                    <button
                      key={th}
                      type="button"
                      onClick={() => onUpdateSettings({ boardTheme: th })}
                      className={`h-10 rounded-xl border text-xs font-semibold capitalize ${
                        settings.boardTheme === th
                          ? 'border-[#81B64C] bg-[#81B64C]/15 text-[#9FD366]'
                          : 'border-white/10 bg-[#312E2B] text-slate-300'
                      }`}
                    >
                      {th}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Game Details Sheet */}
      {showDetailsSheet && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-white/12 bg-[#262421] p-5 shadow-2xl space-y-4">
            <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-600 sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Game Details</h2>
              <button
                type="button"
                onClick={() => setShowDetailsSheet(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-300">
              <div className="flex justify-between py-1 border-b border-white/6">
                <span className="text-slate-400">White</span>
                <span className="font-semibold text-white">
                  {game.white.username} ({game.white.rating})
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/6">
                <span className="text-slate-400">Black</span>
                <span className="font-semibold text-white">
                  {game.black.username} ({game.black.rating})
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/6">
                <span className="text-slate-400">Opening</span>
                <span className="font-semibold text-white text-right max-w-[230px]">
                  {game.openingName} ({game.eco})
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/6">
                <span className="text-slate-400">Result</span>
                <span className="font-semibold text-white">
                  {game.result} · {game.termination}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-400">Time Control</span>
                <span className="font-semibold text-white capitalize">
                  {game.timeControl} {game.timeClass}
                </span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(game.pgn);
                  setCopiedPgn(true);
                  setTimeout(() => setCopiedPgn(false), 1800);
                }}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#312E2B] text-xs font-semibold text-slate-200 hover:bg-[#3A3733]"
              >
                <Copy size={14} />
                <span>{copiedPgn ? 'Copied PGN' : 'Copy PGN'}</span>
              </button>
              {game.url && (
                <a
                  href={game.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#81B64C] text-xs font-bold text-white hover:bg-[#91C85A]"
                >
                  <ExternalLink size={14} />
                  <span>Open Chess.com</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
