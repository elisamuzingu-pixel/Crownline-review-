import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Play,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { AnalysisProgress } from '../services/gameAnalyzer';
import type {
  AnalyzedMove,
  GameRecord,
  HighlightSideMode,
  MoveClassification,
} from '../types/chess';
import { ChessPieceSvg } from './ChessPieces';
import {
  CLASSIFICATION_META,
  ClassificationCircleIcon,
} from './ClassificationBadge';
import { EvalGraph } from './EvalGraph';
import { MiniChessBoard } from './MiniChessBoard';

interface HighlightsScreenProps {
  game: GameRecord;
  highlightKeyMovesFor?: HighlightSideMode;
  isHydratingPgn?: boolean;
  isAnalyzing: boolean;
  progress: AnalysisProgress | null;
  analysisError: string | null;
  onBack: () => void;
  onOpenReview: (startAtPly?: number) => void;
  onOpenAnalysis: (startAtPly?: number) => void;
  onReanalyze: () => void;
}

const CORE_COUNTS: MoveClassification[] = [
  'great',
  'best',
  'excellent',
  'mistake',
  'miss',
  'blunder',
];

const ALL_COUNTS: MoveClassification[] = [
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

export const HighlightsScreen: React.FC<HighlightsScreenProps> = ({
  game,
  highlightKeyMovesFor = 'both',
  isHydratingPgn = false,
  isAnalyzing,
  progress,
  analysisError,
  onBack,
  onOpenReview,
  onOpenAnalysis,
  onReanalyze,
}) => {
  const [showAllCounts, setShowAllCounts] = useState(false);
  const summary = game.summary;
  const pct =
    progress && progress.total > 0
      ? Math.round((progress.completed / progress.total) * 100)
      : 0;

  const whiteWon = game.result === '1-0';
  const blackWon = game.result === '0-1';

  const visibleRows = useMemo(() => {
    if (!summary) return CORE_COUNTS;
    if (showAllCounts) return ALL_COUNTS;
    // Always show core rows matching Screenshot 3, plus brilliant if any occurred
    return summary.whiteCounts.brilliant > 0 || summary.blackCounts.brilliant > 0
      ? (['brilliant', ...CORE_COUNTS] as MoveClassification[])
      : CORE_COUNTS;
  }, [summary, showAllCounts]);

  const orderedHighlights = useMemo(() => {
    if (!summary || game.moves.length === 0) return [];
    const sideMoves = game.moves.filter((m) => {
      if (highlightKeyMovesFor === 'you') return m.color === game.userSide;
      if (highlightKeyMovesFor === 'opponent') return m.color !== game.userSide;
      return true;
    });
    const brilliants = sideMoves.filter((m) => m.classification === 'brilliant');
    const greats = sideMoves.filter((m) => m.classification === 'great');
    const blunders = sideMoves
      .filter((m) => m.classification === 'blunder' || m.classification === 'miss')
      .sort((a, b) => b.expectedLoss - a.expectedLoss);
    const picked: AnalyzedMove[] = [];
    const seen = new Set<number>();
    const push = (m?: AnalyzedMove) => {
      if (!m || seen.has(m.ply)) return;
      seen.add(m.ply);
      picked.push(m);
    };
    brilliants.slice(0, 2).forEach(push);
    greats.slice(0, 2).forEach(push);
    blunders.slice(0, 2).forEach(push);
    return picked.sort((a, b) => a.ply - b.ply);
  }, [game.moves, game.userSide, summary, highlightKeyMovesFor]);

  const renderPhaseIcon = (val: number | null) => {
    if (val === null) {
      return <span className="text-xs text-slate-500">—</span>;
    }
    if (val >= 78) {
      return <ClassificationCircleIcon type="good" size={22} />;
    }
    if (val >= 60) {
      return <ClassificationCircleIcon type="excellent" size={22} />;
    }
    return (
      <span className="font-mono text-xs font-bold text-[#E6912C]">
        {Math.round(val)}%
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#262421] text-slate-100 pb-24">
      {/* Top Bar matching Screenshot 3 */}
      <header className="sticky top-0 z-30 border-b border-white/6 bg-[#211F1C]/95 backdrop-blur-md">
        <div className="mx-auto flex h-12 max-w-2xl items-center justify-between px-3">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5 hover:text-white"
            aria-label="Back to Games"
          >
            <ArrowLeft size={20} />
          </button>

          <h1 className="text-base font-bold text-white tracking-tight">
            Game Review
          </h1>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onOpenAnalysis(0)}
              disabled={game.moves.length === 0}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5 hover:text-white disabled:opacity-40"
              title="Self Analysis"
              aria-label="Self Analysis"
            >
              <Search size={19} />
            </button>
            <button
              type="button"
              onClick={onReanalyze}
              disabled={isAnalyzing || isHydratingPgn || game.moves.length === 0}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5 hover:text-white disabled:opacity-40"
              title="Re-run Engine"
              aria-label="Re-run Engine"
            >
              <RefreshCw size={18} className={isAnalyzing ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-3 space-y-4">
        {/* Progress / Hydration Banner */}
        {(isHydratingPgn || isAnalyzing) && (
          <div className="rounded-xl border border-[#81B64C]/30 bg-[#302D2A] p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#9FD366]">
                {isHydratingPgn
                  ? 'Loading PGN moves...'
                  : progress?.stage === 'opening'
                  ? 'Checking opening theory...'
                  : `Analyzing with Stockfish 19 · ${progress?.completed ?? 0}/${progress?.total ?? game.moves.length}`}
              </span>
              {!isHydratingPgn && (
                <span className="font-mono tabular-nums text-white">{pct}%</span>
              )}
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#81B64C] transition-[width] duration-200"
                style={{ width: `${isHydratingPgn ? 35 : Math.max(6, pct)}%` }}
              />
            </div>
          </div>
        )}

        {analysisError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200">
            {analysisError}
          </div>
        )}

        {/* TOP: Eval Graph Card (matching Screenshot 3 top placement) */}
        {game.moves.length > 0 && (
          <section className="overflow-hidden rounded-xl border border-white/8 bg-[#312E2B] p-1.5">
            <EvalGraph
              moves={game.moves}
              currentPly={0}
              onSelectPly={(ply) => onOpenReview(ply)}
              height={88}
            />
          </section>
        )}

        {/* MIDDLE: Aligned Players / Accuracy / Classification Table matching Screenshot 3 */}
        {summary && (
          <section className="space-y-3 pt-1">
            {/* Players Row */}
            <div className="grid grid-cols-[1fr_84px_32px_84px] sm:grid-cols-[1fr_104px_40px_104px] items-center gap-2">
              <span className="text-xs font-semibold text-slate-300">Players</span>

              {/* White Player */}
              <div className="flex flex-col items-center gap-1 min-w-0">
                <span className="w-full truncate text-center text-xs font-semibold text-slate-200">
                  {game.white.username}
                </span>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    game.userSide === 'w' ? 'text-[#81B64C]' : 'text-slate-400'
                  }`}
                >
                  {game.userSide === 'w' ? 'You' : 'Opponent'}
                </span>
                <div
                  className={`flex h-16 w-16 items-center justify-center rounded-lg bg-[#3C3A37] p-2 ${
                    whiteWon || game.userSide === 'w'
                      ? 'border-2 border-[#81B64C]'
                      : 'border-2 border-white'
                  }`}
                >
                  <ChessPieceSvg type="p" color="w" />
                </div>
              </div>

              <span />

              {/* Black Player */}
              <div className="flex flex-col items-center gap-1 min-w-0">
                <span className="w-full truncate text-center text-xs font-semibold text-slate-200">
                  {game.black.username}
                </span>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    game.userSide === 'b' ? 'text-[#81B64C]' : 'text-slate-400'
                  }`}
                >
                  {game.userSide === 'b' ? 'You' : 'Opponent'}
                </span>
                <div
                  className={`flex h-16 w-16 items-center justify-center rounded-lg bg-[#3C3A37] p-2 ${
                    blackWon || game.userSide === 'b'
                      ? 'border-2 border-[#81B64C]'
                      : 'border-2 border-white/80'
                  }`}
                >
                  <ChessPieceSvg type="p" color="b" />
                </div>
              </div>
            </div>

            {/* Accuracy Row */}
            <div className="grid grid-cols-[1fr_84px_32px_84px] sm:grid-cols-[1fr_104px_40px_104px] items-center gap-2">
              <span className="text-xs font-semibold text-slate-300">Accuracy</span>
              <div className="rounded-md bg-white py-1.5 text-center font-mono text-base font-extrabold tabular-nums text-[#262421]">
                {summary.whiteAccuracy.toFixed(1)}
              </div>
              <span />
              <div className="rounded-md bg-[#3C3A37] py-1.5 text-center font-mono text-base font-extrabold tabular-nums text-white">
                {summary.blackAccuracy.toFixed(1)}
              </div>
            </div>

            {/* Opening + User Opening Performance under Accuracy */}
            {(() => {
              const userOpeningAcc =
                game.userSide === 'w'
                  ? summary.whitePhaseAccuracy.opening
                  : summary.blackPhaseAccuracy.opening;
              const userBookCount =
                game.userSide === 'w'
                  ? summary.whiteCounts.book
                  : summary.blackCounts.book;

              let perfLabel = '';
              let perfColor = 'text-[#9FD366]';
              if (userOpeningAcc !== null) {
                const rounded = Math.round(userOpeningAcc);
                if (rounded >= 88) {
                  perfLabel = `Strong opening · ${rounded}% accuracy`;
                  perfColor = 'text-[#9FD366]';
                } else if (rounded >= 72) {
                  perfLabel = `Solid opening · ${rounded}% accuracy`;
                  perfColor = 'text-sky-300';
                } else {
                  perfLabel = `Challenging opening · ${rounded}% accuracy`;
                  perfColor = 'text-[#E6912C]';
                }
              } else if (userBookCount > 0) {
                perfLabel = `Pure theory · ${userBookCount} book move${userBookCount > 1 ? 's' : ''}`;
                perfColor = 'text-[#9FD366]';
              } else {
                perfLabel = 'Out of book early';
                perfColor = 'text-slate-400';
              }

              return (
                <button
                  type="button"
                  onClick={() => onOpenReview(summary.lastBookPly || 1)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#312E2B] px-3 py-2.5 text-left hover:bg-[#3A3733] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ClassificationCircleIcon type="book" size={20} />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">
                        {summary.eco ? `${summary.eco} · ` : ''}
                        {summary.openingName}
                      </div>
                      <div className={`mt-0.5 text-[11px] font-semibold ${perfColor}`}>
                        {perfLabel}
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={15} className="shrink-0 text-slate-400" />
                </button>
              );
            })()}

            {/* Classification Counts Rows */}
            <div className="border-t border-white/8 pt-3 space-y-2.5">
              {visibleRows.map((cls) => {
                const meta = CLASSIFICATION_META[cls];
                return (
                  <div
                    key={cls}
                    className="grid grid-cols-[1fr_84px_32px_84px] sm:grid-cols-[1fr_104px_40px_104px] items-center gap-2 text-sm"
                  >
                    <span className="text-xs sm:text-sm font-semibold text-slate-200">
                      {meta.label}
                    </span>

                    <span
                      className="text-center font-mono text-sm font-extrabold tabular-nums"
                      style={{ color: meta.color }}
                    >
                      {summary.whiteCounts[cls]}
                    </span>

                    <div className="flex justify-center">
                      <ClassificationCircleIcon type={cls} size={22} />
                    </div>

                    <span
                      className="text-center font-mono text-sm font-extrabold tabular-nums"
                      style={{ color: meta.color }}
                    >
                      {summary.blackCounts[cls]}
                    </span>
                  </div>
                );
              })}

              {/* Expand / Collapse all classifications chevron matching Screenshot 3 */}
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => setShowAllCounts((v) => !v)}
                  className="flex h-8 w-12 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-white"
                  aria-label={showAllCounts ? 'Collapse move types' : 'Show all move types'}
                >
                  {showAllCounts ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
              </div>
            </div>

            {/* Game Rating Row */}
            <div className="grid grid-cols-[1fr_84px_32px_84px] sm:grid-cols-[1fr_104px_40px_104px] items-center gap-2 border-t border-white/8 pt-3">
              <span className="text-xs font-semibold text-slate-300">Game Rating</span>
              <div className="rounded-md bg-white py-1.5 text-center font-mono text-sm font-extrabold tabular-nums text-[#262421]">
                {summary.whiteEstimatedRating}
              </div>
              <span />
              <div className="rounded-md bg-[#3C3A37] py-1.5 text-center font-mono text-sm font-extrabold tabular-nums text-white">
                {summary.blackEstimatedRating}
              </div>
            </div>

            {/* Advanced Stats Section (Phase accuracy matching Screenshot 3) */}
            <div className="border-t border-white/8 pt-4 space-y-3">
              <h2 className="text-center text-base font-bold text-white">
                Advanced Stats
              </h2>

              {(['opening', 'middlegame', 'endgame'] as const).map((phase) => {
                const wVal = summary.whitePhaseAccuracy[phase];
                const bVal = summary.blackPhaseAccuracy[phase];
                return (
                  <div
                    key={phase}
                    className="grid grid-cols-[1fr_84px_32px_84px] sm:grid-cols-[1fr_104px_40px_104px] items-center gap-2"
                  >
                    <span className="text-xs sm:text-sm font-semibold capitalize text-slate-300">
                      {phase}
                    </span>
                    <div className="flex items-center justify-center gap-1.5">
                      {renderPhaseIcon(wVal)}
                      {wVal !== null && (
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {Math.round(wVal)}%
                        </span>
                      )}
                    </div>
                    <span />
                    <div className="flex items-center justify-center gap-1.5">
                      {renderPhaseIcon(bVal)}
                      {bVal !== null && (
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {Math.round(bVal)}%
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Key Moments with Board Thumbnails */}
            {orderedHighlights.length > 0 && (
              <div className="border-t border-white/8 pt-4 space-y-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Key Moments
                </h2>
                {orderedHighlights.map((m) => (
                  <button
                    key={m.ply}
                    type="button"
                    onClick={() => onOpenReview(m.ply)}
                    className="flex w-full items-center gap-3 rounded-xl bg-[#312E2B] p-2.5 text-left hover:bg-[#3A3733] transition-colors"
                  >
                    <MiniChessBoard
                      fen={m.fenAfter}
                      flipped={game.userSide === 'b'}
                      highlightSquares={[m.from, m.to]}
                      classification={m.classification}
                      sizeClass="h-14 w-14"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                        <ClassificationCircleIcon type={m.classification} size={16} />
                        <span className="font-mono">
                          {m.moveNumber}
                          {m.color === 'w' ? '.' : '...'} {m.san}
                        </span>
                        <span style={{ color: CLASSIFICATION_META[m.classification].color }}>
                          · {CLASSIFICATION_META[m.classification].label}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-300">
                        {m.coachExplanation}
                      </p>
                    </div>
                    <ChevronRight size={16} className="shrink-0 text-slate-400" />
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Bottom Sticky Start Review Button matching Chess.com green CTA */}
      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/8 bg-[#211F1C]/95 px-4 py-3 backdrop-blur-md pb-safe">
        <div className="mx-auto max-w-2xl">
          <button
            type="button"
            onClick={() => onOpenReview(1)}
            disabled={(isAnalyzing && !summary) || game.moves.length === 0}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#81B64C] text-base font-bold text-white shadow-lg hover:bg-[#8FC659] active:scale-[0.99] disabled:opacity-50 transition-all"
          >
            <Play size={17} fill="currentColor" />
            <span>Start Review</span>
          </button>
        </div>
      </div>
    </div>
  );
};
