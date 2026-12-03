import { Chess } from 'chess.js';
import type { EngineEval, EngineLine, PieceColor } from '../types/chess';

export interface PositionAnalysisResult {
  fen: string;
  lines: EngineLine[];
  bestMoveUci: string;
}

function uciLineToSan(fen: string, pvUci: string[]): string[] {
  const chess = new Chess(fen);
  const sans: string[] = [];
  for (const uci of pvUci) {
    if (!uci || uci.length < 4) break;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    try {
      const move = chess.move({ from, to, promotion });
      if (!move) break;
      sans.push(move.san);
    } catch {
      break;
    }
  }
  return sans;
}

function normalizeEvalToWhite(rawType: 'cp' | 'mate', rawValue: number, turn: PieceColor): EngineEval {
  const mult = turn === 'w' ? 1 : -1;
  return {
    type: rawType,
    value: rawValue * mult,
  };
}

export class StockfishWorkerClient {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private messageListeners = new Set<(line: string) => void>();
  private queue: Promise<unknown> = Promise.resolve();

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker('/stockfish/stockfish-19-lite-single.js');
      this.worker.onmessage = (ev: MessageEvent) => {
        const text = typeof ev.data === 'string' ? ev.data : String(ev.data || '');
        for (const listener of this.messageListeners) {
          listener(text);
        }
      };
    }
    return this.worker;
  }

  public init(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;
    this.readyPromise = new Promise<void>((resolve, reject) => {
      try {
        const worker = this.ensureWorker();
        let uciOk = false;

        const onLine = (line: string) => {
          if (line === 'uciok') {
            uciOk = true;
            worker.postMessage('isready');
          } else if (line === 'readyok' && uciOk) {
            this.messageListeners.delete(onLine);
            resolve();
          }
        };

        this.messageListeners.add(onLine);
        worker.postMessage('uci');
      } catch (err) {
        this.readyPromise = null;
        reject(err);
      }
    });
    return this.readyPromise;
  }

  public async evaluatePosition(
    fen: string,
    depth = 12,
    multiPv = 2,
    onUpdate?: (lines: EngineLine[]) => void,
    signal?: AbortSignal
  ): Promise<PositionAnalysisResult> {
    const task = this.queue.then(async (): Promise<PositionAnalysisResult> => {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      await this.init();
      const worker = this.ensureWorker();

      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const chess = new Chess(fen);
      const turn: PieceColor = chess.turn();

      if (chess.isGameOver()) {
        if (chess.isCheckmate()) {
          const mateEval: EngineEval = {
            type: 'mate',
            value: turn === 'w' ? -0 : 0,
          };
          // Represent checkmated side losing: White to move & mated => negative mate
          mateEval.value = turn === 'w' ? -1 : 1;
          return {
            fen,
            lines: [{ multipv: 1, eval: mateEval, pvUci: [], pvSan: [], depth }],
            bestMoveUci: '',
          };
        }
        return {
          fen,
          lines: [{ multipv: 1, eval: { type: 'cp', value: 0 }, pvUci: [], pvSan: [], depth }],
          bestMoveUci: '',
        };
      }

      return await new Promise<PositionAnalysisResult>((resolve, reject) => {
        const linesByPv = new Map<number, EngineLine>();
        let settled = false;

        const cleanup = () => {
          this.messageListeners.delete(onLine);
          signal?.removeEventListener('abort', onAbort);
        };

        const onAbort = () => {
          if (settled) return;
          settled = true;
          worker.postMessage('stop');
          cleanup();
          reject(new DOMException('Aborted', 'AbortError'));
        };

        signal?.addEventListener('abort', onAbort, { once: true });

        const onLine = (line: string) => {
          if (line.startsWith('info ') && line.includes(' pv ')) {
            const depthMatch = line.match(/\bdepth\s+(\d+)/);
            const pvNumMatch = line.match(/\bmultipv\s+(\d+)/);
            const scoreMatch = line.match(/\bscore\s+(cp|mate)\s+(-?\d+)/);
            const pvMatch = line.match(/\bpv\s+(.+)$/);

            if (depthMatch && scoreMatch && pvMatch) {
              const infoDepth = Number(depthMatch[1]);
              const multipv = pvNumMatch ? Number(pvNumMatch[1]) : 1;
              const rawType = scoreMatch[1] as 'cp' | 'mate';
              const rawValue = Number(scoreMatch[2]);
              const pvUci = pvMatch[1].trim().split(/\s+/).slice(0, 8);

              // Skip fail-low/upperbound transient lines if we already have an exact score at same depth
              if (line.includes('upperbound') || line.includes('lowerbound')) {
                return;
              }

              const evalObj = normalizeEvalToWhite(rawType, rawValue, turn);
              const existing = linesByPv.get(multipv);
              if (!existing || infoDepth >= existing.depth) {
                linesByPv.set(multipv, {
                  multipv,
                  eval: evalObj,
                  pvUci,
                  pvSan: uciLineToSan(fen, pvUci),
                  depth: infoDepth,
                });

                if (onUpdate) {
                  const sorted = Array.from(linesByPv.values()).sort((a, b) => a.multipv - b.multipv);
                  onUpdate(sorted);
                }
              }
            }
          } else if (line.startsWith('bestmove ')) {
            if (settled) return;
            settled = true;
            cleanup();
            const parts = line.split(/\s+/);
            const bestMoveUci = parts[1] && parts[1] !== '(none)' ? parts[1] : '';
            const sorted = Array.from(linesByPv.values()).sort((a, b) => a.multipv - b.multipv);
            resolve({
              fen,
              lines: sorted,
              bestMoveUci: bestMoveUci || sorted[0]?.pvUci[0] || '',
            });
          }
        };

        this.messageListeners.add(onLine);
        worker.postMessage(`setoption name MultiPV value ${multiPv}`);
        worker.postMessage(`position fen ${fen}`);
        worker.postMessage(`go depth ${depth}`);
      });
    });

    this.queue = task.catch(() => {});
    return task;
  }

  public stopCurrent(): void {
    this.worker?.postMessage('stop');
  }

  public terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.readyPromise = null;
    }
    this.messageListeners.clear();
  }
}

// Shared singleton instances: one for full-game review, one for instant Self Analysis
export const reviewStockfish = new StockfishWorkerClient();
export const analysisStockfish = new StockfishWorkerClient();
