export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface EngineEval {
  type: 'cp' | 'mate';
  /** Normalized from White's perspective: positive = White advantage, negative = Black advantage */
  value: number;
}

export interface EngineLine {
  multipv: number;
  eval: EngineEval;
  pvUci: string[];
  pvSan: string[];
  depth: number;
}

export interface AnalyzedMove {
  ply: number; // 1-indexed half-move
  moveNumber: number; // 1, 2, 3...
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  piece: PieceType;
  captured?: PieceType;
  promotion?: PieceType;
  fenBefore: string;
  fenAfter: string;
  clock?: string;
  evalBefore: EngineEval;
  evalAfter: EngineEval;
  bestMoveUci: string;
  bestMoveSan: string;
  bestEval: EngineEval;
  secondBestEval?: EngineEval;
  expectedLoss: number; // 0..1
  expectedPointsBest?: number; // 0..1
  expectedPointsAfter?: number; // 0..1
  classification: MoveClassification;
  isKeyMove: boolean;
  keyMoveReason?: string;
  coachHeadline: string;
  coachExplanation: string;
  coachBestReason?: string;
  coachEvalSummary?: string;
  coachDetails?: string;
  bestLineSan: string[];
  bestLineUci: string[];
  tacticalMotifs: string[];
}

export type ClassificationCounts = Record<MoveClassification, number>;

export interface PhaseAccuracy {
  opening: number | null;
  middlegame: number | null;
  endgame: number | null;
}

export interface GameSummary {
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteEstimatedRating: number;
  blackEstimatedRating: number;
  whiteCounts: ClassificationCounts;
  blackCounts: ClassificationCounts;
  whitePhaseAccuracy: PhaseAccuracy;
  blackPhaseAccuracy: PhaseAccuracy;
  keyMomentPly: number | null;
  keyMomentTitle: string;
  keyMomentSubtitle: string;
  openingName: string;
  eco: string;
  lastBookPly: number;
  totalMoves: number;
  depthAnalyzed: number;
}

export interface PlayerInfo {
  username: string;
  rating: number;
  result: string;
  avatarUrl?: string;
  country?: string;
}

export interface GameRecord {
  id: string;
  source: 'chesscom' | 'pgn' | 'sample';
  url?: string;
  archiveUrl?: string;
  rated?: boolean;
  moveCount?: number;
  pgnLoaded?: boolean;
  white: PlayerInfo;
  black: PlayerInfo;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  termination: string;
  timeControl: string;
  timeClass: 'bullet' | 'blitz' | 'rapid' | 'daily' | 'classical';
  endTime: number; // unix timestamp seconds
  eco: string;
  openingName: string;
  pgn: string;
  userSide: PieceColor;
  moves: AnalyzedMove[];
  summary: GameSummary | null;
}

export interface SyncState {
  username: string;
  lastSyncAt: number; // ms timestamp
  lastSyncedMonthUrl: string | null;
  lastGameEndTime: number; // unix seconds
  archiveUrls: string[];
  oldestLoadedArchiveUrl: string | null;
}

export type BoardTheme = 'sage' | 'walnut' | 'slate';
export type EvalBarLocation = 'top' | 'left' | 'bottom';
export type CoachId = 'arthur' | 'maya' | 'viktor' | 'clara';
export type CoachDetailMode = 'key_only' | 'every_move';
export type AutoPlayMode = 'all_moves' | 'key_moves';
export type HighlightSideMode = 'both' | 'you' | 'opponent';

export interface ReviewSettings {
  showBestMoves: boolean;
  showArrows: boolean;
  evalBarLocation: EvalBarLocation;
  engineDepth: 10 | 14 | 18;
  boardTheme: BoardTheme;
  soundEnabled: boolean;
  coachId: CoachId;
  showCoachAvatar: boolean;
  coachVoiceEnabled: boolean;
  coachDetailMode: CoachDetailMode;
  autoPlayMode: AutoPlayMode;
  highlightKeyMovesFor: HighlightSideMode;
  analysisMultiPv: 1 | 2 | 3;
  autoplayShowMoves: boolean;
  delayBetweenMovesMs: 200 | 300 | 500;
  pieceAnimationMs: 120 | 200 | 280;
}
