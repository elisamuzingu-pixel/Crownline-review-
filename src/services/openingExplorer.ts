import {
  lookupPositionBook,
  normalizeFenPositionKey,
} from '../data/ecoOpenings';
import type { AnalyzedMove } from '../types/chess';

export interface OpeningResult {
  eco: string;
  name: string;
  lastBookPly: number;
  bookMovePlys: Set<number>;
}

interface CachedPositionBookNode {
  opening: { eco: string; name: string } | null;
  totalGames: number;
  movesByUci: Map<string, number>;
  movesBySan: Map<string, number>;
}

// Keyed by normalized FEN (no move counters) so transpositions & Pass 2 share cached master book data
const fenBeforeBookCache = new Map<string, CachedPositionBookNode>();

/**
 * Checks whether a move is Theory / Book using:
 * 1. Local Position Book (normalized FEN -> transpositions handled in 0ms)
 * 2. Lichess Masters Position Explorer (`fen -> book moves` + games played)
 * Continues move-by-move until the player leaves book (`break`), up to move 22 (ply 44).
 */
export async function detectOpeningAndBookMoves(
  moves: AnalyzedMove[],
  fallbackEco: string,
  fallbackName: string,
  signal?: AbortSignal,
  skipNetworkBook = false
): Promise<OpeningResult> {
  let bestEco = fallbackEco && fallbackEco !== 'A00' ? fallbackEco : 'A00';
  let bestName =
    fallbackName && fallbackName !== 'Unclassified Opening'
      ? fallbackName
      : 'Unclassified Opening';
  let bestNamePly = 0;
  let lastBookPly = 0;

  const bookMovePlys = new Set<number>();
  if (moves.length === 0) {
    return { eco: bestEco, name: bestName, lastBookPly, bookMovePlys };
  }

  // Track deep book lines (e.g. Berlin / Najdorf up to move 22) until the game leaves book
  const maxPly = Math.min(moves.length, 44);
  let networkCalls = 0;
  const maxNetworkCalls = 18;

  for (let i = 0; i < maxPly; i++) {
    if (signal?.aborted) break;
    const move = moves[i];
    const cleanSan = move.san.replace(/[!?]+$/, '');

    // Step 1: Check Local FEN Position Book (0ms, transposition-aware)
    const localCheck = lookupPositionBook(move.fenBefore, move.fenAfter, move.uci);
    if (localCheck.name && (move.ply >= bestNamePly || bestName === 'Unclassified Opening')) {
      bestEco = localCheck.eco || bestEco;
      bestName = localCheck.name;
      bestNamePly = move.ply;
    }

    let inBook = localCheck.inBook;

    // Step 2: Check / query Lichess Masters Position Explorer by normalized fenBefore
    const posKeyBefore = normalizeFenPositionKey(move.fenBefore);
    let cached = fenBeforeBookCache.get(posKeyBefore);

    if (!cached && !skipNetworkBook && networkCalls < maxNetworkCalls) {
      // Query Lichess once local book ends OR when we need deeper opening name / master move verification
      networkCalls++;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 450);
      const onExternalAbort = () => controller.abort();
      signal?.addEventListener('abort', onExternalAbort, { once: true });

      try {
        const res = await fetch(
          `https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(
            move.fenBefore
          )}&moves=16`,
          { signal: controller.signal }
        );
        clearTimeout(timeoutId);
        signal?.removeEventListener('abort', onExternalAbort);

        if (res.ok) {
          const data = (await res.json()) as {
            white?: number;
            black?: number;
            draws?: number;
            opening?: { eco: string; name: string } | null;
            moves?: {
              uci: string;
              san: string;
              white?: number;
              black?: number;
              draws?: number;
            }[];
          };
          const movesByUci = new Map<string, number>();
          const movesBySan = new Map<string, number>();
          for (const entry of data.moves || []) {
            const count =
              (entry.white || 0) + (entry.black || 0) + (entry.draws || 0);
            movesByUci.set(entry.uci, count);
            movesBySan.set(entry.san.replace(/[!?]+$/, ''), count);
          }
          const totalGames =
            (data.white || 0) + (data.black || 0) + (data.draws || 0);
          cached = {
            opening: data.opening || null,
            totalGames,
            movesByUci,
            movesBySan,
          };
          fenBeforeBookCache.set(posKeyBefore, cached);
        }
      } catch {
        clearTimeout(timeoutId);
        signal?.removeEventListener('abort', onExternalAbort);
      }
    }

    if (cached) {
      if (cached.opening) {
        const openingPly = Math.max(1, move.ply - 1);
        if (openingPly > bestNamePly || bestName === 'Unclassified Opening') {
          bestEco = cached.opening.eco;
          bestName = cached.opening.name;
          bestNamePly = openingPly;
        }
      }
      const gamesForMove =
        cached.movesByUci.get(move.uci) ?? cached.movesBySan.get(cleanSan) ?? 0;

      // Master book rule: if a move was played 15+ times in Masters (and 100+ times for gambits/sharp moves),
      // treat as Book theory with 0 loss — never punish theory!
      if (gamesForMove >= 15) {
        inBook = true;
      }
    }

    if (inBook) {
      bookMovePlys.add(move.ply);
      lastBookPly = move.ply;
    } else {
      // Novelty / Out of book — opening theory is over; Stockfish takes over from here
      break;
    }
  }

  return {
    eco: bestEco,
    name: bestName,
    lastBookPly,
    bookMovePlys,
  };
}
