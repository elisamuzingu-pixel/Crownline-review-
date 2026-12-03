import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Lightbulb, RotateCcw } from 'lucide-react';
import type { AnalysisProgress } from '../services/gameAnalyzer';
import { COACH_PERSONAS } from '../services/coachService';
import type { BoardTheme, CoachId, GameRecord } from '../types/chess';
import { ChessBoard } from './ChessBoard';
import { CoachAvatar } from './CoachAvatar';

interface GameReviewLoadingScreenProps {
  game: GameRecord;
  coachId: CoachId;
  boardTheme: BoardTheme;
  progress: AnalysisProgress | null;
  isComplete: boolean;
  error: string | null;
  onRetry: () => void;
  onBack: () => void;
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const CHESS_FACTS_AND_TIPS: string[] = [
  'The longest official chess game lasted 269 moves — Nikolić vs. Arsović in 1989.',
  'There are more possible games of chess than atoms in the observable universe (~10¹²⁰).',
  'Knights gain extra power in closed pawn structures where bishops stay blocked.',
  'Always check Checks, Captures, and Threats before settling on your candidate move.',
  'Castling early connects your rooks and shelters your king from central counterattacks.',
  'Passed pawns grow dramatically stronger as fewer minor pieces remain on the board.',
  'Rooks belong behind passed pawns — both yours to push and your opponent’s to stop.',
  'Two bishops working together often outplay a bishop and knight in open endgames.',
  'The word "Checkmate" comes from the Persian phrase "Shah Mat" — the king is helpless.',
  'When ahead in material, trading pieces while keeping pawns on the board simplifies the win.',
];

export const GameReviewLoadingScreen: React.FC<GameReviewLoadingScreenProps> = ({
  game,
  coachId,
  boardTheme,
  progress,
  isComplete,
  error,
  onRetry,
  onBack,
}) => {
  const [simPct, setSimPct] = useState(1);
  const [factIndex, setFactIndex] = useState(() => {
    let hash = 0;
    for (let i = 0; i < game.id.length; i++) {
      hash = (hash * 31 + game.id.charCodeAt(i)) | 0;
    }
    return Math.abs(hash) % CHESS_FACTS_AND_TIPS.length;
  });

  const activeCoach = COACH_PERSONAS[coachId] || COACH_PERSONAS.arthur;

  // Board shows the final position of the game
  const finalBoard = useMemo(() => {
    if (game.moves.length === 0) {
      return { fen: START_FEN, lastMove: null };
    }
    const last = game.moves[game.moves.length - 1];
    return {
      fen: last.fenAfter,
      lastMove: { from: last.from, to: last.to },
    };
  }, [game.moves]);

  // Smooth immediate 1% -> 95% progress tick so the bar never stalls, snapping to 100% on completion
  useEffect(() => {
    if (error) return;
    if (isComplete) {
      setSimPct(100);
      return;
    }
    setSimPct(1);
    const interval = window.setInterval(() => {
      setSimPct((prev) => {
        if (prev >= 94) return prev;
        const step = prev < 30 ? 4 : prev < 65 ? 2 : 1;
        return Math.min(94, prev + step);
      });
    }, 110);
    return () => window.clearInterval(interval);
  }, [game.id, isComplete, error]);

  // Rotate chess facts every 2.5s
  useEffect(() => {
    const timer = window.setInterval(() => {
      setFactIndex((idx) => (idx + 1) % CHESS_FACTS_AND_TIPS.length);
    }, 2500);
    return () => window.clearInterval(timer);
  }, []);

  const enginePct =
    progress && progress.total > 0
      ? Math.round((progress.completed / progress.total) * 100)
      : 0;
  const displayPct = isComplete
    ? 100
    : Math.max(1, Math.min(98, Math.max(simPct, enginePct)));

  const coachHeadline = isComplete
    ? 'Ready! Opening Highlights...'
    : progress?.stage === 'opening'
    ? `Checking opening theory · ${activeCoach.name}`
    : `Scanning the critical moments · ${activeCoach.name}`;

  return (
    <div className="h-[100dvh] overflow-hidden bg-[#262421] text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="shrink-0 z-30 border-b border-white/6 bg-[#211F1C]">
        <div className="mx-auto flex h-12 max-w-2xl items-center justify-between px-2.5">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5 hover:text-white transition-colors"
            aria-label="Back to Games"
          >
            <ArrowLeft size={20} />
          </button>

          <div className="min-w-0 px-2 text-center">
            <div className="text-sm sm:text-base font-bold text-white tracking-tight leading-tight">
              Game Review
            </div>
            {game.openingName && game.openingName !== 'Unclassified Opening' && (
              <div className="max-w-[220px] truncate text-[10px] font-medium text-slate-400 leading-tight">
                {game.openingName}
              </div>
            )}
          </div>

          <div className="w-10" />
        </div>
      </header>

      {/* Main Layout: Coach + Progress + Tips at TOP, Final Board Position below */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 min-h-0 flex-col justify-between overflow-hidden pb-3">
        {/* TOP SECTION: Coach Bubble + Progress Bar (1% -> 100%) + Rotating Chess Fact */}
        <div className="shrink-0 px-3 pt-2.5 space-y-2">
          {error ? (
            <div className="rounded-2xl border border-rose-500/40 bg-[#312E2B] p-3.5 text-center shadow-xl space-y-2.5">
              <p className="text-xs text-rose-200">{error}</p>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#81B64C] px-4 text-xs font-bold text-white hover:bg-[#91C85A]"
              >
                <RotateCcw size={14} />
                <span>Try Again</span>
              </button>
            </div>
          ) : (
            <>
              {/* Coach Speech Bubble + 1%->100% Progress Bar */}
              <div className="flex items-start gap-2">
                <CoachAvatar coachId={coachId} size="bust" />
                <div className="relative flex-1 min-w-0 rounded-2xl bg-white px-3.5 py-2.5 text-[#262421] shadow-lg">
                  <span
                    aria-hidden="true"
                    className="absolute -left-2 top-5 h-0 w-0 border-y-[7px] border-y-transparent border-r-[9px] border-r-white"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs sm:text-sm font-bold text-[#262421]">
                      {coachHeadline}
                    </span>
                    <span className="shrink-0 font-mono text-xs font-extrabold tabular-nums text-[#5C8B32]">
                      {displayPct}%
                    </span>
                  </div>

                  {/* 1% -> 100% Progress Bar */}
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E5E5E5]">
                    <div
                      className="h-full rounded-full bg-[#81B64C] transition-[width] duration-150 ease-out"
                      style={{ width: `${displayPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Rotating Chess Fact Bubble directly under Coach + Bar */}
              <div
                key={factIndex}
                className="animate-coach-bubble flex items-start gap-2 rounded-xl border border-white/10 bg-[#312E2B] px-3 py-2 shadow-md"
              >
                <Lightbulb size={15} className="mt-0.5 shrink-0 text-[#E5A93C]" />
                <p className="text-xs leading-snug text-slate-200">
                  {CHESS_FACTS_AND_TIPS[factIndex]}
                </p>
              </div>
            </>
          )}
        </div>

        {/* BOTTOM/CENTER STAGE: Final Board Position clearly visible */}
        <div className="flex flex-1 min-h-0 items-center justify-center px-0 sm:px-3 pt-2">
          <div className="w-full max-w-[min(100vw,54dvh)] lg:max-w-[min(100%,calc(100dvh-260px))] opacity-80 pointer-events-none select-none">
            <ChessBoard
              fen={finalBoard.fen}
              flipped={game.userSide === 'b'}
              theme={boardTheme}
              lastMove={finalBoard.lastMove}
              animateMove={false}
              allowMoves={false}
            />
          </div>
        </div>
      </main>
    </div>
  );
};
