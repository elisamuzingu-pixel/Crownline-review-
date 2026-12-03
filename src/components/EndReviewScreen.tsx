import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  RotateCcw,
  Search,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  COACH_PERSONAS,
  speakCoachMessage,
  stopCoachSpeech,
} from '../services/coachService';
import type {
  AnalyzedMove,
  CoachId,
  GameRecord,
  HighlightSideMode,
  MoveClassification,
} from '../types/chess';
import {
  CLASSIFICATION_META,
  ClassificationCircleIcon,
  MoveListIcon,
} from './ClassificationBadge';
import { CoachAvatar } from './CoachAvatar';
import { EvalGraph } from './EvalGraph';
import { MiniChessBoard } from './MiniChessBoard';

interface EndReviewScreenProps {
  game: GameRecord;
  coachId: CoachId;
  showCoachAvatar: boolean;
  coachVoiceEnabled: boolean;
  highlightKeyMovesFor?: HighlightSideMode;
  onJumpToMove: (ply: number) => void;
  onBackToReview: () => void;
  onOpenAnalysis: () => void;
  onBackToHighlights: () => void;
}

const ORDERED_COUNTS: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

function buildFinalCoachSummary(
  game: GameRecord,
  userAcc: number,
  coachId: CoachId
): { headline: string; message: string } {
  const persona = COACH_PERSONAS[coachId];
  const rounded = Math.round(userAcc);
  const blunders = game.moves.filter(
    (m) => m.color === game.userSide && m.classification === 'blunder'
  ).length;
  const brilliants = game.moves.filter(
    (m) => m.color === game.userSide && m.classification === 'brilliant'
  ).length;

  if (userAcc >= 88) {
    return {
      headline: `Masterful play! Your accuracy was ${rounded}%.`,
      message: `${persona.name}: ${
        brilliants > 0
          ? `You found ${brilliants} brilliant move${brilliants > 1 ? 's' : ''} and controlled the game smoothly.`
          : 'Crisp calculation and minimal mistakes from start to finish.'
      }`,
    };
  }
  if (userAcc >= 78) {
    return {
      headline: `Well played! Your accuracy was ${rounded}%.`,
      message: `${persona.name}: ${
        blunders > 0
          ? `Solid overall game—cleaning up ${blunders} critical blunder${blunders > 1 ? 's' : ''} will push you even higher.`
          : 'Steady positional decisions and strong conversion throughout.'
      }`,
    };
  }
  if (userAcc >= 65) {
    return {
      headline: `Good effort! Your accuracy was ${rounded}%.`,
      message: `${persona.name}: Review the turning points on the graph below to spot the tactical chances you missed.`,
    };
  }
  return {
    headline: `Tough battle — your accuracy was ${rounded}%.`,
    message: `${persona.name}: Tap any dip on the evaluation graph below to retry your toughest moments.`,
  };
}

export const EndReviewScreen: React.FC<EndReviewScreenProps> = ({
  game,
  coachId,
  showCoachAvatar,
  coachVoiceEnabled,
  highlightKeyMovesFor = 'both',
  onJumpToMove,
  onBackToReview,
  onOpenAnalysis,
  onBackToHighlights,
}) => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const summary = game.summary;
  const userIsWhite = game.userSide === 'w';

  const userAcc = summary
    ? userIsWhite
      ? summary.whiteAccuracy
      : summary.blackAccuracy
    : 0;
  const oppAcc = summary
    ? userIsWhite
      ? summary.blackAccuracy
      : summary.whiteAccuracy
    : 0;
  const userPhase = summary
    ? userIsWhite
      ? summary.whitePhaseAccuracy
      : summary.blackPhaseAccuracy
    : null;
  const oppPhase = summary
    ? userIsWhite
      ? summary.blackPhaseAccuracy
      : summary.whitePhaseAccuracy
    : null;

  const finalNote = useMemo(
    () => buildFinalCoachSummary(game, userAcc, coachId),
    [game, userAcc, coachId]
  );

  useEffect(() => {
    if (coachVoiceEnabled) {
      speakCoachMessage(`${finalNote.headline} ${finalNote.message}`, coachId, {
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    }
    return () => stopCoachSpeech();
  }, [coachVoiceEnabled, finalNote, coachId]);

  const keyMoments = useMemo(() => {
    const sideMoves = game.moves.filter((m) => {
      if (highlightKeyMovesFor === 'you') return m.color === game.userSide;
      if (highlightKeyMovesFor === 'opponent') return m.color !== game.userSide;
      return true;
    });
    const picked: AnalyzedMove[] = [];
    const brilliants = sideMoves.filter((m) => m.classification === 'brilliant');
    const greats = sideMoves.filter((m) => m.classification === 'great');
    const blunders = sideMoves
      .filter((m) => m.classification === 'blunder' || m.classification === 'miss')
      .sort((a, b) => b.expectedLoss - a.expectedLoss);
    for (const m of [...brilliants.slice(0, 2), ...greats.slice(0, 2), ...blunders.slice(0, 2)]) {
      if (!picked.some((p) => p.ply === m.ply)) picked.push(m);
    }
    return picked.sort((a, b) => a.ply - b.ply);
  }, [game.moves, game.userSide, highlightKeyMovesFor]);

  return (
    <div className="min-h-screen bg-[#262421] text-slate-100 pb-12">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#211F1C]/95 backdrop-blur-md">
        <div className="mx-auto flex h-12 max-w-2xl items-center justify-between gap-3 px-3">
          <button
            type="button"
            onClick={onBackToReview}
            className="flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white"
          >
            <ArrowLeft size={19} />
            <span>Board</span>
          </button>

          <span className="text-base font-bold text-white">Review Complete</span>

          <button
            type="button"
            onClick={onBackToHighlights}
            className="min-h-[44px] text-xs font-semibold text-[#81B64C] hover:text-[#96CE60]"
          >
            Highlights
          </button>
        </div>
      </header>

      {/* Scrollable End Summary Content */}
      <main className="mx-auto max-w-2xl px-4 pt-5 space-y-4">
        {/* Big Centered Coach Summary Card */}
        <section className="rounded-2xl border border-white/10 bg-[#312E2B] p-6 text-center space-y-3">
          {showCoachAvatar && (
            <div className="flex justify-center">
              <CoachAvatar coachId={coachId} size="lg" isSpeaking={isSpeaking} />
            </div>
          )}

          <h1 className="text-xl sm:text-2xl font-bold text-white text-balance">
            {finalNote.headline}
          </h1>
          <p className="mx-auto max-w-xl text-sm text-slate-300 leading-relaxed">
            {finalNote.message}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                if (isSpeaking) {
                  stopCoachSpeech();
                  setIsSpeaking(false);
                } else {
                  speakCoachMessage(
                    `${finalNote.headline} ${finalNote.message}`,
                    coachId,
                    {
                      onStart: () => setIsSpeaking(true),
                      onEnd: () => setIsSpeaking(false),
                    }
                  );
                }
              }}
              className="flex h-10 items-center gap-1.5 rounded-xl border border-white/12 bg-[#262421] px-3.5 text-xs font-semibold text-slate-200 hover:bg-[#3C3A37]"
            >
              {isSpeaking ? <VolumeX size={14} /> : <Volume2 size={14} />}
              <span>{isSpeaking ? 'Stop Voice' : 'Listen'}</span>
            </button>

            <button
              type="button"
              onClick={() => onJumpToMove(1)}
              className="flex h-10 items-center gap-1.5 rounded-xl bg-[#81B64C] px-4 text-xs font-bold text-white hover:bg-[#91C85A]"
            >
              <RotateCcw size={14} />
              <span>Review Again</span>
            </button>

            <button
              type="button"
              onClick={onOpenAnalysis}
              className="flex h-10 items-center gap-1.5 rounded-xl border border-white/12 bg-[#262421] px-4 text-xs font-semibold text-slate-200 hover:bg-[#3C3A37]"
            >
              <Search size={14} />
              <span>Self Analysis</span>
            </button>
          </div>
        </section>

        {/* You vs Opponent Accuracy + 3 Phase Boxes */}
        {summary && (
          <section className="rounded-2xl border border-white/8 bg-[#312E2B] p-5 space-y-4">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <div className="rounded-xl border border-[#81B64C]/50 bg-[#262421] p-4 text-center">
                <div className="text-xs font-semibold text-[#81B64C]">
                  You · {userIsWhite ? game.white.username : game.black.username}
                </div>
                <div className="mt-1 text-3xl font-extrabold font-mono tabular-nums text-white">
                  {userAcc.toFixed(1)}
                </div>
              </div>

              <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#262421] text-xs font-bold uppercase text-slate-400">
                vs
              </div>

              <div className="rounded-xl border border-white/8 bg-[#262421] p-4 text-center">
                <div className="truncate text-xs font-semibold text-slate-400">
                  {userIsWhite ? game.black.username : game.white.username}
                </div>
                <div className="mt-1 text-3xl font-extrabold font-mono tabular-nums text-slate-200">
                  {oppAcc.toFixed(1)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {(['opening', 'middlegame', 'endgame'] as const).map((phase) => {
                const uVal = userPhase?.[phase] ?? null;
                const oVal = oppPhase?.[phase] ?? null;
                return (
                  <div
                    key={phase}
                    className="rounded-xl border border-white/8 bg-[#262421] px-3 py-3 text-center"
                  >
                    <div className="text-[11px] font-semibold capitalize text-slate-400">
                      {phase}
                    </div>
                    <div className="mt-1 text-base font-bold font-mono tabular-nums text-white">
                      {uVal !== null ? `${Math.round(uVal)}%` : '—'}
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-slate-400">
                      Opp {oVal !== null ? `${Math.round(oVal)}%` : '—'}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Evaluation Graph */}
        <section className="rounded-2xl border border-white/8 bg-[#312E2B] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Evaluation Graph</h2>
            <span className="text-xs text-slate-400">Tap any point to jump to move</span>
          </div>
          <EvalGraph
            moves={game.moves}
            currentPly={game.moves.length}
            onSelectPly={onJumpToMove}
            height={110}
          />
        </section>

        {/* Key Moments */}
        {keyMoments.length > 0 && (
          <section className="rounded-2xl border border-white/8 bg-[#312E2B] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white">Key Moments</h2>
            <div className="space-y-2.5">
              {keyMoments.map((m) => (
                <button
                  key={m.ply}
                  type="button"
                  onClick={() => onJumpToMove(m.ply)}
                  className="flex w-full items-center gap-3 rounded-xl border border-white/8 bg-[#262421] p-2.5 text-left hover:border-[#81B64C]/50 transition-colors"
                >
                  <MiniChessBoard
                    fen={m.fenAfter}
                    flipped={game.userSide === 'b'}
                    highlightSquares={[m.from, m.to]}
                    classification={m.classification}
                    sizeClass="h-14 w-14"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <MoveListIcon type={m.classification} />
                      <span className="font-mono">
                        {m.moveNumber}
                        {m.color === 'w' ? '.' : '...'} {m.san}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-400">
                      {m.coachExplanation}
                    </p>
                  </div>
                  <ChevronRight size={16} className="text-slate-500 shrink-0" />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Classification Breakdown */}
        {summary && (
          <section className="rounded-2xl border border-white/8 bg-[#312E2B] p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-white">Move Breakdown</h2>
              <div className="flex items-center gap-6 text-xs text-slate-400 pr-1">
                <span>White</span>
                <span>Black</span>
              </div>
            </div>
            <div className="divide-y divide-white/6">
              {ORDERED_COUNTS.map((cls) => {
                const meta = CLASSIFICATION_META[cls];
                return (
                  <div key={cls} className="flex items-center justify-between py-2 text-sm">
                    <div className="flex items-center gap-2.5">
                      <ClassificationCircleIcon type={cls} size={22} />
                      <span className="text-slate-200">{meta.label}</span>
                    </div>
                    <div className="flex items-center gap-8 font-mono tabular-nums pr-2">
                      <span className="w-6 text-right text-slate-200">
                        {summary.whiteCounts[cls]}
                      </span>
                      <span className="w-6 text-right text-slate-400">
                        {summary.blackCounts[cls]}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
