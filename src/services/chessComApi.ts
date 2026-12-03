import { Chess } from 'chess.js';
import { matchLocalEcoOpening } from '../data/ecoOpenings';
import type { AnalyzedMove, GameRecord, PieceColor, SyncState } from '../types/chess';

export interface ChessComProfile {
  username: string;
  avatar?: string;
  title?: string;
  name?: string;
  countryUrl?: string;
}

interface ChessComRawGame {
  url: string;
  pgn?: string;
  time_control: string;
  time_class: 'bullet' | 'blitz' | 'rapid' | 'daily';
  end_time: number;
  rated: boolean;
  rules: string;
  eco?: string;
  white: {
    rating: number;
    result: string;
    username: string;
  };
  black: {
    rating: number;
    result: string;
    username: string;
  };
}

const PGN_CACHE_PREFIX = 'crownline_pgn_v1:';

function cacheGamePgn(gameId: string, pgn: string): void {
  if (!pgn) return;
  try {
    localStorage.setItem(`${PGN_CACHE_PREFIX}${gameId}`, pgn);
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function getCachedGamePgn(gameId: string): string | null {
  try {
    return localStorage.getItem(`${PGN_CACHE_PREFIX}${gameId}`);
  } catch {
    return null;
  }
}

function formatTimeControlLabel(raw: string): string {
  if (!raw) return 'Rapid';
  if (raw.includes('/')) {
    const parts = raw.split('/');
    const days = Math.round(Number(parts[1]) / 86400);
    return `${days || 1} day${days === 1 ? '' : 's'}`;
  }
  const [baseStr, incStr] = raw.split('+');
  const baseSec = Number(baseStr);
  if (Number.isNaN(baseSec)) return raw;
  const mins = Math.floor(baseSec / 60);
  const secs = baseSec % 60;
  const baseLabel = mins > 0 ? (secs > 0 ? `${mins}m${secs}s` : `${mins} min`) : `${secs}s`;
  return incStr && Number(incStr) > 0 ? `${baseLabel} +${incStr}s` : baseLabel;
}

function parseOpeningFromHeaders(headers: Record<string, string | null>): {
  eco: string;
  openingName: string;
} {
  const eco = headers['ECO'] || 'A00';
  const ecoUrl = headers['ECOUrl'] || '';
  if (headers['Opening']) {
    return { eco, openingName: headers['Opening'] };
  }
  if (ecoUrl) {
    const slug = ecoUrl.split('/openings/')[1] || '';
    if (slug) {
      const cleaned = decodeURIComponent(slug)
        .replace(/-\d+\..*$/, '')
        .replace(/-/g, ' ')
        .trim();
      if (cleaned) {
        return { eco, openingName: cleaned };
      }
    }
  }
  return { eco, openingName: 'Unclassified Opening' };
}

function extractPgnHeadersLightweight(pgn?: string): Record<string, string | null> {
  const headers: Record<string, string | null> = {};
  if (!pgn) return headers;
  const regex = /^\[([A-Za-z0-9_]+)\s+"([^"]*)"\]/gm;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(pgn)) !== null) {
    headers[match[1]] = match[2];
  }
  return headers;
}

function parseTermination(
  headers: Record<string, string | null>,
  whiteResult: string,
  blackResult: string
): string {
  if (headers['Termination']) return headers['Termination'];
  if (whiteResult === 'win') return `White won (${blackResult})`;
  if (blackResult === 'win') return `Black won (${whiteResult})`;
  return `Draw (${whiteResult})`;
}

function extractClockFromComment(comment?: string): string | undefined {
  if (!comment) return undefined;
  const match = comment.match(/%clk\s+([0-9:.]+)/);
  if (!match) return undefined;
  const raw = match[1];
  const parts = raw.split(':');
  if (parts.length === 3) {
    const hours = Number(parts[0]);
    const mins = Number(parts[1]);
    const secs = Math.floor(Number(parts[2]));
    if (hours > 0) {
      return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }
  return raw;
}

export function buildInitialMovesFromPgn(pgn: string): {
  moves: AnalyzedMove[];
  headers: Record<string, string | null>;
} {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const headers = chess.header();
  const verbose = chess.history({ verbose: true });
  const commentsMap = new Map<string, string>();
  for (const item of chess.getComments()) {
    commentsMap.set(item.fen, item.comment);
  }

  const moves: AnalyzedMove[] = verbose.map((m, idx) => {
    const ply = idx + 1;
    const moveNumber = Math.floor(idx / 2) + 1;
    const clock = extractClockFromComment(commentsMap.get(m.after));
    return {
      ply,
      moveNumber,
      color: m.color,
      san: m.san,
      uci: m.lan,
      from: m.from,
      to: m.to,
      piece: m.piece,
      captured: m.captured,
      promotion: m.promotion,
      fenBefore: m.before,
      fenAfter: m.after,
      clock,
      evalBefore: { type: 'cp', value: 20 },
      evalAfter: { type: 'cp', value: 20 },
      bestMoveUci: m.lan,
      bestMoveSan: m.san,
      bestEval: { type: 'cp', value: 20 },
      expectedLoss: 0,
      classification: 'good',
      isKeyMove: false,
      coachHeadline: `${m.san}`,
      coachExplanation: 'Run local Stockfish analysis to evaluate this position.',
      bestLineSan: [m.san],
      bestLineUci: [m.lan],
      tacticalMotifs: [],
    };
  });

  return { moves, headers };
}

export function parseCustomPgnToGameRecord(
  pgn: string,
  userSide: PieceColor = 'w',
  id?: string
): GameRecord {
  const { moves, headers } = buildInitialMovesFromPgn(pgn);
  if (moves.length === 0) {
    throw new Error('No valid chess moves found in PGN.');
  }

  const { eco: headerEco, openingName: headerName } = parseOpeningFromHeaders(headers);
  const localEco = matchLocalEcoOpening(moves.map((m) => m.san));
  const eco =
    localEco && (headerEco === 'A00' || localEco.name.length > headerName.length)
      ? localEco.eco
      : headerEco;
  const openingName =
    headerName !== 'Unclassified Opening'
      ? localEco && localEco.name.length > headerName.length
        ? localEco.name
        : headerName
      : localEco?.name || 'Unclassified Opening';
  const resultHeader = headers['Result'];
  const result: GameRecord['result'] =
    resultHeader === '1-0' || resultHeader === '0-1' || resultHeader === '1/2-1/2'
      ? resultHeader
      : '*';

  const whiteName = headers['White'] || 'White';
  const blackName = headers['Black'] || 'Black';
  const whiteRating = Number(headers['WhiteElo']) || 1500;
  const blackRating = Number(headers['BlackElo']) || 1500;
  const rawTc = headers['TimeControl'] || '600';

  return {
    id: id || `pgn-${Date.now()}`,
    source: 'pgn',
    pgnLoaded: true,
    moveCount: Math.ceil(moves.length / 2),
    white: {
      username: whiteName,
      rating: whiteRating,
      result: result === '1-0' ? 'win' : result === '0-1' ? 'lost' : 'draw',
    },
    black: {
      username: blackName,
      rating: blackRating,
      result: result === '0-1' ? 'win' : result === '1-0' ? 'lost' : 'draw',
    },
    result,
    termination: parseTermination(headers, '', ''),
    timeControl: formatTimeControlLabel(rawTc),
    timeClass: rawTc.includes('180') || rawTc.includes('300') ? 'blitz' : 'rapid',
    endTime: Math.floor(Date.now() / 1000),
    eco,
    openingName,
    pgn,
    userSide,
    moves,
    summary: null,
  };
}

export async function fetchChessComProfile(username: string): Promise<ChessComProfile> {
  const clean = username.trim().toLowerCase();
  const res = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(clean)}`);
  if (!res.ok) {
    if (res.status === 404) {
      throw new Error(`Chess.com player "${username.trim()}" was not found.`);
    }
    throw new Error(`Chess.com API returned ${res.status}.`);
  }
  const data = await res.json();
  return {
    username: data.username || username.trim(),
    avatar: data.avatar,
    title: data.title,
    name: data.name,
    countryUrl: data.country,
  };
}

function rawGameToLightweightRecord(
  raw: ChessComRawGame,
  cleanUsername: string,
  archiveUrl: string,
  indexFallback: number
): GameRecord {
  const id = raw.url || `chesscom-${raw.end_time}-${indexFallback}`;
  const headers = extractPgnHeadersLightweight(raw.pgn);
  if (raw.eco && !headers['ECOUrl']) {
    headers['ECOUrl'] = raw.eco;
  }
  const { eco, openingName } = parseOpeningFromHeaders(headers);

  const isUserWhite = raw.white.username.toLowerCase() === cleanUsername;
  const userSide: PieceColor = isUserWhite ? 'w' : 'b';

  let result: GameRecord['result'] = '*';
  if (raw.white.result === 'win') result = '1-0';
  else if (raw.black.result === 'win') result = '0-1';
  else result = '1/2-1/2';

  // Cache raw PGN individually so tapping a game opens instantaneously without holding PGNs in the game list index
  if (raw.pgn) {
    cacheGamePgn(id, raw.pgn);
  }

  return {
    id,
    source: 'chesscom',
    url: raw.url,
    archiveUrl,
    rated: raw.rated,
    pgnLoaded: false,
    white: {
      username: raw.white.username,
      rating: raw.white.rating,
      result: raw.white.result,
    },
    black: {
      username: raw.black.username,
      rating: raw.black.rating,
      result: raw.black.result,
    },
    result,
    termination: parseTermination(headers, raw.white.result, raw.black.result),
    timeControl: formatTimeControlLabel(raw.time_control),
    timeClass: raw.time_class || 'rapid',
    endTime: raw.end_time,
    eco,
    openingName,
    pgn: '',
    userSide,
    moves: [],
    summary: null,
  };
}

/**
 * Incremental, month-paginated Chess.com sync:
 * 1. Calls GET /player/{username}/games/archives
 * 2. Fetches ONLY the latest month on initial open (or months newer than lastSyncedMonthUrl)
 * 3. Filters end_time > lastGameEndTime so old games are never re-downloaded
 * 4. Saves lightweight metadata first and defers heavy PGN move parsing until tap
 */
export async function syncChessComLatestMonth(params: {
  username: string;
  existingSyncState: SyncState | null;
}): Promise<{
  profile: ChessComProfile;
  newGames: GameRecord[];
  syncState: SyncState;
  fetchedCount: number;
}> {
  const clean = params.username.trim().toLowerCase();
  if (!clean) throw new Error('Please enter a Chess.com username.');

  const isSameUser =
    params.existingSyncState?.username.toLowerCase() === clean;
  const prevEndTime = isSameUser ? params.existingSyncState!.lastGameEndTime : 0;
  const prevLastMonth = isSameUser ? params.existingSyncState!.lastSyncedMonthUrl : null;

  const [profile, archivesRes] = await Promise.all([
    fetchChessComProfile(clean),
    fetch(`https://api.chess.com/pub/player/${encodeURIComponent(clean)}/games/archives`),
  ]);

  if (!archivesRes.ok) {
    throw new Error(`Could not fetch archives for "${params.username}".`);
  }

  const archivesJson = (await archivesRes.json()) as { archives?: string[] };
  const archiveUrls = archivesJson.archives || [];
  if (archiveUrls.length === 0) {
    return {
      profile,
      newGames: [],
      fetchedCount: 0,
      syncState: {
        username: profile.username,
        lastSyncAt: Date.now(),
        lastSyncedMonthUrl: null,
        lastGameEndTime: prevEndTime,
        archiveUrls: [],
        oldestLoadedArchiveUrl: null,
      },
    };
  }

  // Determine which month(s) to fetch: only months >= lastSyncedMonthUrl, or ONLY the latest 1 month on first open
  let monthsToFetch: string[];
  if (prevLastMonth && archiveUrls.includes(prevLastMonth)) {
    const idx = archiveUrls.indexOf(prevLastMonth);
    // Fetch from lastSyncedMonthUrl up to latest month (in reverse chronological order)
    monthsToFetch = archiveUrls.slice(idx).reverse();
  } else {
    // First open: fetch ONLY the single latest month archive
    monthsToFetch = [archiveUrls[archiveUrls.length - 1]];
  }

  const collected: GameRecord[] = [];
  let maxEndTime = prevEndTime;

  for (const archiveUrl of monthsToFetch) {
    const res = await fetch(archiveUrl);
    if (!res.ok) continue;
    const monthData = (await res.json()) as { games?: ChessComRawGame[] };
    const rawGames = (monthData.games || [])
      .filter((g) => g.rules === 'chess' && Boolean(g.pgn) && g.end_time > prevEndTime)
      .sort((a, b) => b.end_time - a.end_time);

    for (let i = 0; i < rawGames.length; i++) {
      const raw = rawGames[i];
      if (raw.end_time > maxEndTime) maxEndTime = raw.end_time;
      collected.push(rawGameToLightweightRecord(raw, clean, archiveUrl, i));
    }
  }

  const latestArchiveUrl = archiveUrls[archiveUrls.length - 1];
  const oldestLoaded =
    isSameUser && params.existingSyncState?.oldestLoadedArchiveUrl
      ? params.existingSyncState.oldestLoadedArchiveUrl
      : latestArchiveUrl;

  return {
    profile,
    newGames: collected,
    fetchedCount: collected.length,
    syncState: {
      username: profile.username,
      lastSyncAt: Date.now(),
      lastSyncedMonthUrl: latestArchiveUrl,
      lastGameEndTime: maxEndTime,
      archiveUrls,
      oldestLoadedArchiveUrl: oldestLoaded,
    },
  };
}

/**
 * Paginates back by exactly 1 older monthly archive when the user explicitly requests older games.
 */
export async function fetchOlderChessComMonth(
  syncState: SyncState
): Promise<{ games: GameRecord[]; nextSyncState: SyncState; monthLabel: string }> {
  const { archiveUrls, oldestLoadedArchiveUrl, username } = syncState;
  const clean = username.trim().toLowerCase();
  if (archiveUrls.length === 0) {
    return { games: [], nextSyncState: syncState, monthLabel: '' };
  }

  const currentIdx = oldestLoadedArchiveUrl
    ? archiveUrls.indexOf(oldestLoadedArchiveUrl)
    : archiveUrls.length - 1;
  const nextOlderIdx = currentIdx - 1;
  if (nextOlderIdx < 0) {
    return { games: [], nextSyncState: syncState, monthLabel: '' };
  }

  const targetArchiveUrl = archiveUrls[nextOlderIdx];
  const res = await fetch(targetArchiveUrl);
  if (!res.ok) {
    throw new Error('Could not fetch older Chess.com archive month.');
  }

  const monthData = (await res.json()) as { games?: ChessComRawGame[] };
  const rawGames = (monthData.games || [])
    .filter((g) => g.rules === 'chess' && Boolean(g.pgn))
    .sort((a, b) => b.end_time - a.end_time);

  const games = rawGames.map((raw, idx) =>
    rawGameToLightweightRecord(raw, clean, targetArchiveUrl, idx)
  );

  const parts = targetArchiveUrl.split('/');
  const monthLabel =
    parts.length >= 2 ? `${parts[parts.length - 2]}/${parts[parts.length - 1]}` : '';

  return {
    games,
    monthLabel,
    nextSyncState: {
      ...syncState,
      oldestLoadedArchiveUrl: targetArchiveUrl,
    },
  };
}

/**
 * Hydrates and parses full PGN moves for a SINGLE game only when the user taps it.
 * Checks local PGN cache first; falls back to fetching that game's single archive month if needed.
 */
export async function hydrateGameRecordPgn(game: GameRecord): Promise<GameRecord> {
  if (game.moves.length > 0 && game.pgnLoaded !== false) {
    return game;
  }

  let pgn = game.pgn || getCachedGamePgn(game.id) || '';

  if (!pgn && game.archiveUrl) {
    const res = await fetch(game.archiveUrl);
    if (!res.ok) {
      throw new Error('Could not load game PGN from Chess.com archive.');
    }
    const monthData = (await res.json()) as { games?: ChessComRawGame[] };
    const match = (monthData.games || []).find(
      (g) => (game.url && g.url === game.url) || g.end_time === game.endTime
    );
    if (match?.pgn) {
      pgn = match.pgn;
      cacheGamePgn(game.id, pgn);
    }
  }

  if (!pgn) {
    throw new Error('PGN data is unavailable for this game.');
  }

  const { moves, headers } = buildInitialMovesFromPgn(pgn);
  if (moves.length === 0) {
    throw new Error('This game contains no standard moves.');
  }
  const { eco: headerEco, openingName: headerName } = parseOpeningFromHeaders(headers);
  const localEco = matchLocalEcoOpening(moves.map((m) => m.san));
  const fallbackEco = game.eco !== 'A00' ? game.eco : headerEco;
  const fallbackName =
    game.openingName !== 'Unclassified Opening' ? game.openingName : headerName;

  return {
    ...game,
    pgn,
    pgnLoaded: true,
    moveCount: Math.ceil(moves.length / 2),
    eco:
      localEco && (fallbackEco === 'A00' || localEco.name.length > fallbackName.length)
        ? localEco.eco
        : fallbackEco,
    openingName:
      fallbackName !== 'Unclassified Opening'
        ? localEco && localEco.name.length > fallbackName.length
          ? localEco.name
          : fallbackName
        : localEco?.name || 'Unclassified Opening',
    moves,
  };
}
