import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  History,
  RefreshCw,
  Search,
  Trophy,
  User,
  X,
} from 'lucide-react';
import {
  parseCustomPgnToGameRecord,
  type ChessComProfile,
} from '../services/chessComApi';
import type { GameRecord, PieceColor, SyncState } from '../types/chess';

interface GameSyncViewProps {
  games: GameRecord[];
  syncedProfile: ChessComProfile | null;
  syncState: SyncState | null;
  lastUsername: string;
  isSyncing: boolean;
  isLoadingOlderMonth: boolean;
  syncError: string | null;
  onSyncUser: (username: string) => void;
  onLoadOlderMonth: () => void;
  onImportGame: (game: GameRecord) => void;
  onSelectGame: (gameId: string) => void;
}

type TimeFilter = 'all' | 'rapid' | 'blitz' | 'bullet';

function formatRelativeDate(unixSec: number): string {
  const date = new Date(unixSec * 1000);
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function getResultBadge(game: GameRecord): { label: string; colorClass: string } {
  if (game.result === '1/2-1/2') {
    return { label: 'Draw', colorClass: 'text-slate-300' };
  }
  const userWon =
    (game.userSide === 'w' && game.result === '1-0') ||
    (game.userSide === 'b' && game.result === '0-1');
  return userWon
    ? { label: 'Win', colorClass: 'text-emerald-400' }
    : { label: 'Loss', colorClass: 'text-rose-400' };
}

export const GameSyncView: React.FC<GameSyncViewProps> = ({
  games,
  syncedProfile,
  syncState,
  lastUsername,
  isSyncing,
  isLoadingOlderMonth,
  syncError,
  onSyncUser,
  onLoadOlderMonth,
  onImportGame,
  onSelectGame,
}) => {
  const [usernameInput, setUsernameInput] = useState(lastUsername || '');
  const [localError, setLocalError] = useState<string | null>(null);
  const [filter, setFilter] = useState<TimeFilter>('all');

  const [showPgnModal, setShowPgnModal] = useState(false);
  const [pgnText, setPgnText] = useState('');
  const [pgnSide, setPgnSide] = useState<PieceColor>('w');
  const [pgnError, setPgnError] = useState<string | null>(null);

  const handleSyncSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = usernameInput.trim();
    if (!trimmed) {
      setLocalError('Enter a Chess.com username to sync games.');
      return;
    }
    setLocalError(null);
    onSyncUser(trimmed);
  };

  const handleQuickPreset = (presetName: string) => {
    setUsernameInput(presetName);
    setLocalError(null);
    onSyncUser(presetName);
  };

  const handlePgnImport = (e: React.FormEvent) => {
    e.preventDefault();
    setPgnError(null);
    try {
      const parsed = parseCustomPgnToGameRecord(pgnText, pgnSide);
      onImportGame(parsed);
      setShowPgnModal(false);
      setPgnText('');
    } catch (err) {
      setPgnError(err instanceof Error ? err.message : 'Invalid PGN text.');
    }
  };

  const filteredGames = useMemo(() => {
    if (filter === 'all') return games;
    return games.filter((g) => g.timeClass === filter);
  }, [games, filter]);

  const hasOlderArchives = useMemo(() => {
    if (!syncState || syncState.archiveUrls.length === 0) return false;
    if (!syncState.oldestLoadedArchiveUrl) return false;
    return syncState.archiveUrls.indexOf(syncState.oldestLoadedArchiveUrl) > 0;
  }, [syncState]);

  const displayedError = localError || syncError;

  return (
    <div className="min-h-screen bg-[#0E1116] text-slate-100 pb-12">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#0E1116]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4">
          <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 font-display">
            Crownline
          </span>

          <div className="hidden md:flex items-center gap-6 text-sm text-slate-400">
            <span className="whitespace-nowrap shrink-0 text-slate-200 font-medium">
              Local Stockfish 19
            </span>
            <span className="whitespace-nowrap shrink-0">Incremental Sync</span>
            <span className="whitespace-nowrap shrink-0">CAPS2 Accuracy</span>
          </div>

          <button
            type="button"
            onClick={() => setShowPgnModal(true)}
            className="flex min-h-[40px] items-center gap-2 rounded-lg border border-white/12 bg-[#171B22] px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-[#1F242E] transition-colors whitespace-nowrap shrink-0"
          >
            <FileText size={14} />
            <span>Paste PGN</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-6 space-y-6">
        {/* Chess.com Sync Card */}
        <section className="rounded-2xl border border-white/8 bg-[#171B22] p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6 space-y-2">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
                Review any game with local Stockfish
              </h1>
              <p className="text-sm text-slate-400 leading-relaxed max-w-xl">
                Sync your latest Chess.com month incrementally or open any game below for CAPS2 accuracy scoring, board-thumbnail highlights, and virtual coach review.
              </p>
            </div>

            <div className="lg:col-span-6 space-y-3">
              <form onSubmit={handleSyncSubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <Search
                    size={16}
                    className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="Chess.com username (e.g. Hikaru)"
                    className="h-12 w-full rounded-xl border border-white/12 bg-[#0E1116] pl-10 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSyncing}
                  className="flex h-12 shrink-0 items-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <RefreshCw size={15} className={isSyncing ? 'animate-spin' : ''} />
                  <span>{isSyncing ? 'Syncing' : 'Sync'}</span>
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>Try live sync:</span>
                {['Hikaru', 'MagnusCarlsen', 'GothamChess'].map((handle) => (
                  <button
                    key={handle}
                    type="button"
                    onClick={() => handleQuickPreset(handle)}
                    disabled={isSyncing}
                    className="rounded-lg border border-white/8 bg-[#12161D] px-2.5 py-1 font-medium text-slate-300 hover:border-emerald-500/40 hover:text-white transition-colors"
                  >
                    {handle}
                  </button>
                ))}
              </div>

              {displayedError && (
                <p className="text-xs font-medium text-rose-400">{displayedError}</p>
              )}
            </div>
          </div>

          {syncedProfile && (
            <div className="mt-5 flex items-center justify-between border-t border-white/8 pt-4">
              <div className="flex items-center gap-3">
                {syncedProfile.avatar ? (
                  <img
                    src={syncedProfile.avatar}
                    alt={syncedProfile.username}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-lg object-cover border border-white/10"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1F242E] text-slate-300">
                    <User size={18} />
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    {syncedProfile.title && (
                      <span className="font-mono text-xs text-[#E5A93C]">
                        {syncedProfile.title}
                      </span>
                    )}
                    <span>{syncedProfile.username}</span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Synced locally · PGN loads on tap
                  </p>
                </div>
              </div>
              <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <CheckCircle2 size={14} />
                <span>{isSyncing ? 'Checking new...' : 'Up to date'}</span>
              </span>
            </div>
          )}
        </section>

        {/* Games List Header + Time Control Filter Tabs */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-white">
              Games ({filteredGames.length})
            </h2>

            <div className="flex items-center gap-1 rounded-xl border border-white/8 bg-[#171B22] p-1">
              {(['all', 'rapid', 'blitz', 'bullet'] as TimeFilter[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold capitalize transition-colors whitespace-nowrap ${
                    filter === tab
                      ? 'bg-[#252B36] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Tap List Rows */}
          <div className="divide-y divide-white/6 overflow-hidden rounded-2xl border border-white/8 bg-[#171B22]">
            {filteredGames.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No {filter} games in this list. Switch filter or sync another Chess.com player.
              </div>
            ) : (
              filteredGames.map((game) => {
                const badge = getResultBadge(game);
                const userPlayer = game.userSide === 'w' ? game.white : game.black;
                const oppPlayer = game.userSide === 'w' ? game.black : game.white;
                const reviewed = Boolean(game.summary);
                const movesLabel =
                  game.moves.length > 0
                    ? `${Math.ceil(game.moves.length / 2)} moves`
                    : game.moveCount
                    ? `${game.moveCount} moves`
                    : game.rated !== undefined
                    ? game.rated
                      ? 'Rated'
                      : 'Casual'
                    : 'Standard';

                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => onSelectGame(game.id)}
                    className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left hover:bg-[#1D222C] active:bg-[#222834] transition-colors min-h-[68px]"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl border border-white/10 bg-[#12161D] text-slate-300">
                        <Clock size={15} />
                        <span className="mt-0.5 text-[10px] font-mono tabular-nums text-slate-400">
                          {game.timeControl.split(' ')[0]}
                        </span>
                      </div>

                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 text-sm font-semibold text-white">
                          <span className={badge.colorClass}>{badge.label}</span>
                          <span className="text-slate-500">vs</span>
                          <span className="truncate">{oppPlayer.username}</span>
                          <span className="font-mono text-xs tabular-nums text-slate-400">
                            ({oppPlayer.rating})
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                          <span className="truncate max-w-[220px] sm:max-w-xs text-slate-300">
                            {game.openingName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{game.timeClass}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{movesLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeDate(game.endTime)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {reviewed && game.summary ? (
                        <div className="text-right">
                          <div className="flex items-center justify-end gap-1 text-xs font-bold font-mono tabular-nums text-emerald-400">
                            <Trophy size={12} />
                            <span>
                              {Math.round(
                                game.userSide === 'w'
                                  ? game.summary.whiteAccuracy
                                  : game.summary.blackAccuracy
                              )}
                              %
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Reviewed
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs font-semibold text-slate-300">
                          {userPlayer.rating} · Review
                        </span>
                      )}
                      <ChevronRight size={18} className="text-slate-500" />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Paginate by Month Button */}
          {hasOlderArchives && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={onLoadOlderMonth}
                disabled={isLoadingOlderMonth || isSyncing}
                className="flex min-h-[44px] items-center gap-2 rounded-xl border border-white/10 bg-[#171B22] px-5 text-xs font-semibold text-slate-200 hover:bg-[#1F242E] disabled:opacity-50 transition-colors"
              >
                <History size={14} />
                <span>
                  {isLoadingOlderMonth ? 'Loading earlier month...' : 'Load Earlier Month'}
                </span>
              </button>
            </div>
          )}
        </section>
      </main>

      {/* Paste PGN Modal */}
      {showPgnModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-white/12 bg-[#171B22] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-white">Import PGN</h2>
              <button
                type="button"
                onClick={() => setShowPgnModal(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handlePgnImport} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Your Side
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['w', 'b'] as PieceColor[]).map((side) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setPgnSide(side)}
                      className={`h-10 rounded-xl border text-xs font-semibold transition-colors ${
                        pgnSide === side
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                          : 'border-white/10 bg-[#12161D] text-slate-300'
                      }`}
                    >
                      {side === 'w' ? 'White' : 'Black'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Paste PGN Moves or Full Header PGN
                </label>
                <textarea
                  value={pgnText}
                  onChange={(e) => setPgnText(e.target.value)}
                  rows={6}
                  placeholder="1. e4 e5 2. Nf3 Nc6 3. Bc4 ..."
                  className="w-full rounded-xl border border-white/12 bg-[#0E1116] p-3 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {pgnError && (
                <p className="text-xs font-medium text-rose-400">{pgnError}</p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPgnModal(false)}
                  className="h-11 rounded-xl border border-white/10 px-4 text-xs font-semibold text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-11 rounded-xl bg-emerald-500 px-5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Load & Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
