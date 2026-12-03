import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameReviewLoadingScreen } from './components/GameReviewLoadingScreen';
import { GameSyncView } from './components/GameSyncView';
import { HighlightsScreen } from './components/HighlightsScreen';
import { ReviewWorkspace } from './components/ReviewWorkspace';
import { getSampleGames } from './data/sampleGames';
import {
  fetchOlderChessComMonth,
  hydrateGameRecordPgn,
  syncChessComLatestMonth,
  type ChessComProfile,
} from './services/chessComApi';
import {
  analyzeFullGameWithStockfish,
  type AnalysisProgress,
} from './services/gameAnalyzer';
import type { GameRecord, ReviewSettings, SyncState } from './types/chess';

const STORAGE_GAMES_KEY = 'crownline_games_v3';
const STORAGE_PROFILE_KEY = 'crownline_profile_v1';
const STORAGE_SYNC_KEY = 'crownline_sync_state_v1';
const STORAGE_SETTINGS_KEY = 'crownline_settings_v3';
const BACKGROUND_SYNC_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes debounce

const DEFAULT_SETTINGS: ReviewSettings = {
  showBestMoves: false,
  showArrows: true,
  evalBarLocation: 'top',
  engineDepth: 10,
  boardTheme: 'sage',
  soundEnabled: true,
  coachId: 'arthur',
  showCoachAvatar: true,
  coachVoiceEnabled: false,
  coachDetailMode: 'every_move',
  autoPlayMode: 'all_moves',
  highlightKeyMovesFor: 'both',
  analysisMultiPv: 3,
  autoplayShowMoves: true,
  delayBetweenMovesMs: 300,
  pieceAnimationMs: 200,
};

function loadInitialSettings(): ReviewSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const merged = { ...DEFAULT_SETTINGS, ...parsed };
      if (parsed.pieceAnimationMs === 100) merged.pieceAnimationMs = 120;
      else if (parsed.pieceAnimationMs === 150) merged.pieceAnimationMs = 200;
      else if (parsed.pieceAnimationMs === 250) merged.pieceAnimationMs = 280;
      return merged;
    }
  } catch {
    // ignore
  }
  return DEFAULT_SETTINGS;
}

function loadInitialGames(): GameRecord[] {
  let samples: GameRecord[] = [];
  try {
    samples = getSampleGames();
  } catch {
    samples = [];
  }
  try {
    const raw =
      localStorage.getItem(STORAGE_GAMES_KEY) ||
      localStorage.getItem('crownline_games_v2');
    if (raw) {
      const parsed = JSON.parse(raw) as GameRecord[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const ids = new Set(parsed.map((g) => g.id));
        const missingSamples = samples.filter((s) => !ids.has(s.id));
        return [...parsed, ...missingSamples];
      }
    }
  } catch {
    // ignore
  }
  return samples;
}

function loadInitialProfile(): { username: string; profile: ChessComProfile | null } {
  try {
    const raw = localStorage.getItem(STORAGE_PROFILE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // ignore
  }
  return { username: '', profile: null };
}

function loadInitialSyncState(): SyncState | null {
  try {
    const raw = localStorage.getItem(STORAGE_SYNC_KEY);
    if (raw) {
      return JSON.parse(raw) as SyncState;
    }
  } catch {
    // ignore
  }
  return null;
}

type ScreenView = 'sync' | 'loading' | 'highlights' | 'workspace';

export default function App() {
  const [games, setGames] = useState<GameRecord[]>(loadInitialGames);
  const initialProfile = useMemo(() => loadInitialProfile(), []);
  const [lastUsername, setLastUsername] = useState<string>(initialProfile.username);
  const [syncedProfile, setSyncedProfile] = useState<ChessComProfile | null>(
    initialProfile.profile
  );
  const [syncState, setSyncState] = useState<SyncState | null>(loadInitialSyncState);
  const [settings, setSettings] = useState<ReviewSettings>(loadInitialSettings);

  const [isSyncing, setIsSyncing] = useState(false);
  const [isLoadingOlderMonth, setIsLoadingOlderMonth] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [view, setView] = useState<ScreenView>('sync');
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [workspaceInitialPly, setWorkspaceInitialPly] = useState<number>(0);
  const [workspaceMode, setWorkspaceMode] = useState<'review' | 'analysis'>('review');

  const [isHydratingPgn, setIsHydratingPgn] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isPass1Complete, setIsPass1Complete] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<AnalysisProgress | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const isSyncingRef = useRef(false);
  const analysisAbortRef = useRef<AbortController | null>(null);
  const backgroundAnalysisAbortRef = useRef<AbortController | null>(null);
  const loadingDoneTimerRef = useRef<number | null>(null);

  const activeGame = useMemo(
    () => games.find((g) => g.id === selectedGameId) ?? null,
    [games, selectedGameId]
  );

  // Persist lightweight games metadata + analyzed games cleanly
  useEffect(() => {
    try {
      const compact = games.slice(0, 80).map((g) =>
        g.summary || g.source !== 'chesscom'
          ? g
          : { ...g, pgn: '', moves: [] }
      );
      localStorage.setItem(STORAGE_GAMES_KEY, JSON.stringify(compact));
    } catch {
      // fallback: keep top 25 if storage is tight
      try {
        localStorage.setItem(STORAGE_GAMES_KEY, JSON.stringify(games.slice(0, 25)));
      } catch {
        // ignore
      }
    }
  }, [games]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<ReviewSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  // Incremental, debounced sync helper
  const performSync = useCallback(
    async (username: string, forceManual = false) => {
      const clean = username.trim().toLowerCase();
      if (!clean) return;
      if (isSyncingRef.current) return;

      // Debounce background syncs to once every 15 minutes for the same user
      const sameUser = syncState?.username.toLowerCase() === clean;
      if (
        !forceManual &&
        sameUser &&
        syncState &&
        Date.now() - syncState.lastSyncAt < BACKGROUND_SYNC_INTERVAL_MS
      ) {
        return;
      }

      isSyncingRef.current = true;
      setIsSyncing(true);
      setSyncError(null);

      try {
        const result = await syncChessComLatestMonth({
          username,
          existingSyncState: sameUser ? syncState : null,
        });

        setLastUsername(result.profile.username);
        setSyncedProfile(result.profile);
        setSyncState(result.syncState);

        try {
          localStorage.setItem(
            STORAGE_PROFILE_KEY,
            JSON.stringify({ username: result.profile.username, profile: result.profile })
          );
          localStorage.setItem(STORAGE_SYNC_KEY, JSON.stringify(result.syncState));
        } catch {
          // ignore
        }

        setGames((prev) => {
          const samples = prev.filter((g) => g.source === 'sample');
          const imported = prev.filter((g) => g.source === 'pgn');
          const existingChessCom = sameUser
            ? prev.filter((g) => g.source === 'chesscom')
            : [];
          const existingMap = new Map(existingChessCom.map((g) => [g.id, g]));

          // Insert ONLY new games not already in DB; preserve analyzed/cached entries
          const brandNew = result.newGames.filter((ng) => !existingMap.has(ng.id));
          const mergedChessCom = [...brandNew, ...existingChessCom].sort(
            (a, b) => b.endTime - a.endTime
          );
          return [...mergedChessCom, ...imported, ...samples];
        });

        if (forceManual && result.newGames.length === 0 && !sameUser) {
          setSyncError(`No recent standard chess games found for "${username}".`);
        }
      } catch (err) {
        if (forceManual) {
          setSyncError(err instanceof Error ? err.message : 'Failed to reach Chess.com.');
        }
      } finally {
        isSyncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [syncState]
  );

  // Debounced background sync on app open (max once per 15 min)
  useEffect(() => {
    if (!lastUsername) return;
    performSync(lastUsername, false);
    // Run only on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLoadOlderMonth = useCallback(async () => {
    if (!syncState || isLoadingOlderMonth || isSyncingRef.current) return;
    setIsLoadingOlderMonth(true);
    setSyncError(null);
    try {
      const { games: olderGames, nextSyncState } = await fetchOlderChessComMonth(syncState);
      setSyncState(nextSyncState);
      try {
        localStorage.setItem(STORAGE_SYNC_KEY, JSON.stringify(nextSyncState));
      } catch {
        // ignore
      }
      setGames((prev) => {
        const existingIds = new Set(prev.map((g) => g.id));
        const uniqueOlder = olderGames.filter((og) => !existingIds.has(og.id));
        const samples = prev.filter((g) => g.source === 'sample');
        const others = prev.filter((g) => g.source !== 'sample');
        return [...others, ...uniqueOlder, ...samples];
      });
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Could not load older month.');
    } finally {
      setIsLoadingOlderMonth(false);
    }
  }, [syncState, isLoadingOlderMonth]);

  const runAnalysisForGame = useCallback(
    async (targetGame: GameRecord) => {
      analysisAbortRef.current?.abort();
      backgroundAnalysisAbortRef.current?.abort();
      if (loadingDoneTimerRef.current !== null) {
        window.clearTimeout(loadingDoneTimerRef.current);
        loadingDoneTimerRef.current = null;
      }

      const pass1Controller = new AbortController();
      analysisAbortRef.current = pass1Controller;

      setIsAnalyzing(true);
      setIsPass1Complete(false);
      setAnalysisError(null);
      setAnalysisProgress({
        completed: 0,
        total: targetGame.moves.length,
        stage: 'opening',
      });

      // Pass 1: Fast shallow depth (~2s) so Highlights & Review appear quickly
      const shallowDepth = targetGame.moves.length > 90 ? 8 : 9;
      const targetDeepDepth = Math.max(12, settings.engineDepth);

      try {
        const shallowAnalyzed = await analyzeFullGameWithStockfish(
          targetGame,
          shallowDepth,
          (prog) => {
            if (!pass1Controller.signal.aborted) {
              setAnalysisProgress(prog);
            }
          },
          pass1Controller.signal
        );

        if (pass1Controller.signal.aborted) return;

        setGames((prev) =>
          prev.map((g) => (g.id === shallowAnalyzed.id ? shallowAnalyzed : g))
        );
        setIsPass1Complete(true);

        // Snap smoothly to Highlights once bar hits 100%
        loadingDoneTimerRef.current = window.setTimeout(() => {
          loadingDoneTimerRef.current = null;
          setIsAnalyzing(false);
          setView((curr) => (curr === 'loading' ? 'highlights' : curr));
        }, 180);

        // Pass 2: Silently refine at deeper depth in the background without blocking UI
        if (targetDeepDepth > shallowDepth) {
          const pass2Controller = new AbortController();
          backgroundAnalysisAbortRef.current = pass2Controller;
          analyzeFullGameWithStockfish(
            shallowAnalyzed,
            targetDeepDepth,
            undefined,
            pass2Controller.signal,
            { skipNetworkBook: true, refineCriticalDepth: true }
          )
            .then((deepAnalyzed) => {
              if (!pass2Controller.signal.aborted) {
                setGames((prev) =>
                  prev.map((g) => (g.id === deepAnalyzed.id ? deepAnalyzed : g))
                );
              }
            })
            .catch(() => {
              // ignore silent background aborts/errors
            });
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setIsAnalyzing(false);
        setIsPass1Complete(false);
        setAnalysisError(
          err instanceof Error
            ? err.message
            : 'Local Stockfish engine encountered an error.'
        );
      }
    },
    [settings.engineDepth]
  );

  // Lazy PGN hydration on tap: opens loading screen immediately, then hydrates + runs 2-pass analysis
  const handleSelectGame = useCallback(
    async (gameId: string) => {
      const target = games.find((g) => g.id === gameId);
      if (!target) return;

      backgroundAnalysisAbortRef.current?.abort();
      setSelectedGameId(gameId);
      setAnalysisError(null);

      if (target.summary && target.pgnLoaded && target.moves.length > 0) {
        setIsAnalyzing(false);
        setIsHydratingPgn(false);
        setView('highlights');
        return;
      }

      setView('loading');
      setIsPass1Complete(false);

      let readyGame = target;
      if (!target.pgnLoaded || target.moves.length === 0) {
        setIsHydratingPgn(true);
        try {
          readyGame = await hydrateGameRecordPgn(target);
          setGames((prev) =>
            prev.map((g) => (g.id === readyGame.id ? readyGame : g))
          );
        } catch (err) {
          setIsHydratingPgn(false);
          setAnalysisError(
            err instanceof Error ? err.message : 'Failed to load PGN for this game.'
          );
          return;
        }
        setIsHydratingPgn(false);
      }

      if (!readyGame.summary) {
        runAnalysisForGame(readyGame);
      } else {
        setIsAnalyzing(false);
        setView('highlights');
      }
    },
    [games, runAnalysisForGame]
  );

  const handleImportGame = useCallback(
    (newGame: GameRecord) => {
      backgroundAnalysisAbortRef.current?.abort();
      setGames((prev) => [newGame, ...prev]);
      setSelectedGameId(newGame.id);
      setView('loading');
      runAnalysisForGame(newGame);
    },
    [runAnalysisForGame]
  );

  if (view === 'loading' && activeGame) {
    return (
      <GameReviewLoadingScreen
        game={activeGame}
        coachId={settings.coachId}
        boardTheme={settings.boardTheme}
        progress={analysisProgress}
        isComplete={isPass1Complete}
        error={analysisError}
        onRetry={() => runAnalysisForGame(activeGame)}
        onBack={() => {
          analysisAbortRef.current?.abort();
          backgroundAnalysisAbortRef.current?.abort();
          if (loadingDoneTimerRef.current !== null) {
            window.clearTimeout(loadingDoneTimerRef.current);
            loadingDoneTimerRef.current = null;
          }
          setIsAnalyzing(false);
          setIsHydratingPgn(false);
          setIsPass1Complete(false);
          setView('sync');
        }}
      />
    );
  }

  if (view === 'highlights' && activeGame) {
    return (
      <HighlightsScreen
        game={activeGame}
        highlightKeyMovesFor={settings.highlightKeyMovesFor}
        isHydratingPgn={isHydratingPgn}
        isAnalyzing={isAnalyzing}
        progress={analysisProgress}
        analysisError={analysisError}
        onBack={() => {
          analysisAbortRef.current?.abort();
          backgroundAnalysisAbortRef.current?.abort();
          setIsAnalyzing(false);
          setIsHydratingPgn(false);
          setView('sync');
        }}
        onOpenReview={(startAtPly = 0) => {
          setWorkspaceInitialPly(startAtPly);
          setWorkspaceMode('review');
          setView('workspace');
        }}
        onOpenAnalysis={(startAtPly = 0) => {
          setWorkspaceInitialPly(startAtPly);
          setWorkspaceMode('analysis');
          setView('workspace');
        }}
        onReanalyze={() => {
          setView('loading');
          runAnalysisForGame(activeGame);
        }}
      />
    );
  }

  if (view === 'workspace' && activeGame) {
    return (
      <ReviewWorkspace
        key={`${activeGame.id}-${workspaceMode}-${workspaceInitialPly}`}
        game={activeGame}
        initialPly={workspaceInitialPly}
        initialMode={workspaceMode}
        settings={settings}
        onUpdateSettings={updateSettings}
        onBackToHighlights={() => setView('highlights')}
      />
    );
  }

  return (
    <GameSyncView
      games={games}
      syncedProfile={syncedProfile}
      syncState={syncState}
      lastUsername={lastUsername}
      isSyncing={isSyncing}
      isLoadingOlderMonth={isLoadingOlderMonth}
      syncError={syncError}
      onSyncUser={(u) => performSync(u, true)}
      onLoadOlderMonth={handleLoadOlderMonth}
      onImportGame={handleImportGame}
      onSelectGame={handleSelectGame}
    />
  );
}
