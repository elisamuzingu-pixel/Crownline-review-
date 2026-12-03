import { Chess } from 'chess.js';

export interface EcoBookEntry {
  eco: string;
  name: string;
  moves: string[];
}

/**
 * Built-in ECO Opening Book matching the opening phase (up to ~14 half-moves).
 * Ordered/indexed by exact SAN prefix so the longest matching line wins immediately (0ms).
 */
export const ECO_OPENINGS: EcoBookEntry[] = [
  // === 1. e4 e5 ===
  { eco: 'C20', name: "King's Pawn Game", moves: ['e4', 'e5'] },
  { eco: 'C23', name: "Bishop's Opening", moves: ['e4', 'e5', 'Bc4'] },
  { eco: 'C24', name: "Bishop's Opening: Berlin Defense", moves: ['e4', 'e5', 'Bc4', 'Nf6'] },
  { eco: 'C25', name: 'Vienna Game', moves: ['e4', 'e5', 'Nc3'] },
  { eco: 'C26', name: 'Vienna Game: Falkbeer Variation', moves: ['e4', 'e5', 'Nc3', 'Nf6'] },
  { eco: 'C30', name: "King's Gambit", moves: ['e4', 'e5', 'f4'] },
  { eco: 'C33', name: "King's Gambit Accepted", moves: ['e4', 'e5', 'f4', 'exf4'] },
  { eco: 'C31', name: "King's Gambit Declined: Falkbeer Countergambit", moves: ['e4', 'e5', 'f4', 'd5'] },
  { eco: 'C40', name: "King's Knight Opening", moves: ['e4', 'e5', 'Nf3'] },
  { eco: 'C41', name: 'Philidor Defense', moves: ['e4', 'e5', 'Nf3', 'd6'] },
  { eco: 'C41', name: 'Philidor Defense: Exchange Variation', moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'exd4', 'Nxd4'] },
  { eco: 'C41', name: 'Philidor Defense: Hanham Variation', moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nd7'] },
  { eco: 'C41', name: 'Philidor Defense: Opera Game Line', moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4'] },
  { eco: 'C42', name: "Petrov's Defense", moves: ['e4', 'e5', 'Nf3', 'Nf6'] },
  { eco: 'C42', name: "Petrov's Defense: Classical Attack", moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4'] },
  { eco: 'C43', name: "Petrov's Defense: Steinitz Attack", moves: ['e4', 'e5', 'Nf3', 'Nf6', 'd4'] },
  { eco: 'C44', name: 'Scotch Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'] },
  { eco: 'C45', name: 'Scotch Game: Classical Variation', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Bc5'] },
  { eco: 'C45', name: 'Scotch Game: Schmidt Variation', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6'] },
  { eco: 'C46', name: 'Three Knights Opening', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3'] },
  { eco: 'C47', name: 'Four Knights Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'] },
  { eco: 'C48', name: 'Four Knights Game: Spanish Variation', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5'] },
  { eco: 'C50', name: 'Italian Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
  { eco: 'C50', name: 'Italian Game: Giuoco Pianissimo', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'd3'] },
  { eco: 'C51', name: 'Italian Game: Evans Gambit', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4'] },
  { eco: 'C53', name: 'Italian Game: Giuoco Piano', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3'] },
  { eco: 'C54', name: 'Italian Game: Giuoco Piano Main Line', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4'] },
  { eco: 'C55', name: 'Italian Game: Two Knights Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'] },
  { eco: 'C57', name: 'Italian Game: Fried Liver Attack', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7'] },
  { eco: 'C58', name: 'Italian Game: Polerio Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5'] },
  { eco: 'C60', name: 'Ruy Lopez', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
  { eco: 'C63', name: 'Ruy Lopez: Schliemann Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'f5'] },
  { eco: 'C65', name: 'Ruy Lopez: Berlin Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'] },
  { eco: 'C67', name: 'Ruy Lopez: Berlin Endgame', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6', 'Bxc6', 'dxc6', 'dxe5', 'Nf5'] },
  { eco: 'C68', name: 'Ruy Lopez: Exchange Variation', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6'] },
  { eco: 'C70', name: 'Ruy Lopez: Morphy Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4'] },
  { eco: 'C78', name: 'Ruy Lopez: Morphy Defense, Arkhangelsk', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'b5', 'Bb3', 'Bb7'] },
  { eco: 'C84', name: 'Ruy Lopez: Closed Variation', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'] },
  { eco: 'C88', name: 'Ruy Lopez: Closed, Anti-Marshall', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'O-O', 'a4'] },
  { eco: 'C89', name: 'Ruy Lopez: Marshall Attack', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'O-O', 'c3', 'd5'] },
  { eco: 'C92', name: 'Ruy Lopez: Closed, Zaitsev / Chigorin', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O'] },

  // === Sicilian Defense (1. e4 c5) ===
  { eco: 'B20', name: 'Sicilian Defense', moves: ['e4', 'c5'] },
  { eco: 'B21', name: 'Sicilian Defense: Smith-Morra Gambit', moves: ['e4', 'c5', 'd4', 'cxd4', 'c3'] },
  { eco: 'B22', name: 'Sicilian Defense: Alapin Variation', moves: ['e4', 'c5', 'c3'] },
  { eco: 'B23', name: 'Sicilian Defense: Closed Sicilian', moves: ['e4', 'c5', 'Nc3'] },
  { eco: 'B27', name: 'Sicilian Defense: Hyperaccelerated Dragon', moves: ['e4', 'c5', 'Nf3', 'g6'] },
  { eco: 'B30', name: 'Sicilian Defense: Rossolimo Variation', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'Bb5'] },
  { eco: 'B32', name: 'Sicilian Defense: Open Sicilian', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4'] },
  { eco: 'B33', name: 'Sicilian Defense: Sveshnikov Variation', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5'] },
  { eco: 'B35', name: 'Sicilian Defense: Accelerated Dragon', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'g6'] },
  { eco: 'B40', name: 'Sicilian Defense: French Variation', moves: ['e4', 'c5', 'Nf3', 'e6'] },
  { eco: 'B42', name: 'Sicilian Defense: Kan Variation', moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'a6'] },
  { eco: 'B46', name: 'Sicilian Defense: Taimanov Variation', moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nc6'] },
  { eco: 'B50', name: 'Sicilian Defense: Modern Variations', moves: ['e4', 'c5', 'Nf3', 'd6'] },
  { eco: 'B51', name: 'Sicilian Defense: Moscow Variation', moves: ['e4', 'c5', 'Nf3', 'd6', 'Bb5+'] },
  { eco: 'B56', name: 'Sicilian Defense: Classical Variation', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'Nc6'] },
  { eco: 'B70', name: 'Sicilian Defense: Dragon Variation', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'] },
  { eco: 'B76', name: 'Sicilian Defense: Dragon, Yugoslav Attack', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3'] },
  { eco: 'B80', name: 'Sicilian Defense: Scheveningen Variation', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e6'] },
  { eco: 'B90', name: 'Sicilian Defense: Najdorf Variation', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'] },
  { eco: 'B92', name: 'Sicilian Defense: Najdorf, Opocensky Variation', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be2'] },
  { eco: 'B96', name: 'Sicilian Defense: Najdorf, English Attack', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3'] },

  // === Caro-Kann Defense (1. e4 c6) ===
  { eco: 'B10', name: 'Caro-Kann Defense', moves: ['e4', 'c6'] },
  { eco: 'B11', name: 'Caro-Kann Defense: Two Knights Attack', moves: ['e4', 'c6', 'Nc3', 'd5', 'Nf3'] },
  { eco: 'B12', name: 'Caro-Kann Defense: Main Line', moves: ['e4', 'c6', 'd4', 'd5'] },
  { eco: 'B12', name: 'Caro-Kann Defense: Advance Variation', moves: ['e4', 'c6', 'd4', 'd5', 'e5'] },
  { eco: 'B12', name: 'Caro-Kann Defense: Advance, Short Variation', moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6', 'Be2'] },
  { eco: 'B12', name: 'Caro-Kann Defense: Advance, Tal Variation', moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'h4'] },
  { eco: 'B13', name: 'Caro-Kann Defense: Exchange Variation', moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5'] },
  { eco: 'B14', name: 'Caro-Kann Defense: Panov-Botvinnik Attack', moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'c4'] },
  { eco: 'B15', name: 'Caro-Kann Defense: Tartakower Variation', moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nf6', 'Nxf6+', 'exf6'] },
  { eco: 'B17', name: 'Caro-Kann Defense: Karpov Variation', moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nd7'] },
  { eco: 'B18', name: 'Caro-Kann Defense: Classical Variation', moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'] },

  // === French Defense (1. e4 e6) ===
  { eco: 'C00', name: 'French Defense', moves: ['e4', 'e6'] },
  { eco: 'C01', name: 'French Defense: Exchange Variation', moves: ['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5'] },
  { eco: 'C02', name: 'French Defense: Advance Variation', moves: ['e4', 'e6', 'd4', 'd5', 'e5'] },
  { eco: 'C03', name: 'French Defense: Tarrasch Variation', moves: ['e4', 'e6', 'd4', 'd5', 'Nd2'] },
  { eco: 'C11', name: 'French Defense: Classical Variation', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6'] },
  { eco: 'C15', name: 'French Defense: Winawer Variation', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4'] },

  // === Other 1. e4 Defenses ===
  { eco: 'B01', name: 'Scandinavian Defense', moves: ['e4', 'd5'] },
  { eco: 'B01', name: 'Scandinavian Defense: Main Line', moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5'] },
  { eco: 'B01', name: 'Scandinavian Defense: Modern Variation', moves: ['e4', 'd5', 'exd5', 'Nf6'] },
  { eco: 'B02', name: "Alekhine's Defense", moves: ['e4', 'Nf6'] },
  { eco: 'B06', name: 'Modern Defense', moves: ['e4', 'g6'] },
  { eco: 'B07', name: 'Pirc Defense', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3'] },
  { eco: 'B09', name: 'Pirc Defense: Austrian Attack', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'f4'] },

  // === 1. d4 d5 ===
  { eco: 'D00', name: "Queen's Pawn Game", moves: ['d4', 'd5'] },
  { eco: 'D02', name: 'London System', moves: ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4'] },
  { eco: 'D00', name: 'London System', moves: ['d4', 'd5', 'Bf4'] },
  { eco: 'D06', name: "Queen's Gambit", moves: ['d4', 'd5', 'c4'] },
  { eco: 'D10', name: 'Slav Defense', moves: ['d4', 'd5', 'c4', 'c6'] },
  { eco: 'D15', name: 'Slav Defense: Main Line', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3'] },
  { eco: 'D20', name: "Queen's Gambit Accepted", moves: ['d4', 'd5', 'c4', 'dxc4'] },
  { eco: 'D30', name: "Queen's Gambit Declined", moves: ['d4', 'd5', 'c4', 'e6'] },
  { eco: 'D32', name: "Queen's Gambit Declined: Tarrasch Defense", moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'c5'] },
  { eco: 'D35', name: "Queen's Gambit Declined: Exchange Variation", moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5', 'exd5'] },
  { eco: 'D37', name: "Queen's Gambit Declined: Three Knights", moves: ['d4', 'd5', 'c4', 'e6', 'Nf3', 'Nf6', 'Nc3'] },
  { eco: 'D43', name: 'Semi-Slav Defense', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6'] },
  { eco: 'D53', name: "Queen's Gambit Declined: Orthodox Defense", moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7'] },

  // === 1. d4 Nf6 (Indian Systems) ===
  { eco: 'A45', name: 'Indian Defense', moves: ['d4', 'Nf6'] },
  { eco: 'A45', name: 'Trompowsky Attack', moves: ['d4', 'Nf6', 'Bg5'] },
  { eco: 'E00', name: 'Catalan Opening', moves: ['d4', 'Nf6', 'c4', 'e6', 'g3'] },
  { eco: 'E06', name: 'Catalan Opening: Closed Variation', moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'Be7'] },
  { eco: 'E12', name: "Queen's Indian Defense", moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6'] },
  { eco: 'E20', name: 'Nimzo-Indian Defense', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'] },
  { eco: 'E32', name: 'Nimzo-Indian Defense: Classical Variation', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'Qc2'] },
  { eco: 'E46', name: 'Nimzo-Indian Defense: Rubinstein System', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O'] },
  { eco: 'D80', name: 'Grünfeld Defense', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'] },
  { eco: 'D85', name: 'Grünfeld Defense: Exchange Variation', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3'] },
  { eco: 'D92', name: 'Grünfeld Defense: Hungarian Variation', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'Bf4', 'Bg7', 'e3', 'O-O'] },
  { eco: 'A60', name: 'Benoni Defense', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5'] },
  { eco: 'E60', name: "King's Indian Defense", moves: ['d4', 'Nf6', 'c4', 'g6'] },
  { eco: 'E70', name: "King's Indian Defense: Classical", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6'] },
  { eco: 'E80', name: "King's Indian Defense: Sämisch Variation", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'f3'] },
  { eco: 'E92', name: "King's Indian Defense: Gligorić System", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'Be3'] },

  // === Flank Openings, Transpositions & Gambits ===
  { eco: 'A80', name: 'Dutch Defense', moves: ['d4', 'f5'] },
  { eco: 'A87', name: 'Dutch Defense: Leningrad Variation', moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'g6'] },
  { eco: 'A10', name: 'English Opening', moves: ['c4'] },
  { eco: 'A15', name: 'English Opening: Anglo-Indian', moves: ['c4', 'Nf6'] },
  { eco: 'A16', name: 'English Opening: Anglo-Grünfeld', moves: ['c4', 'Nf6', 'Nc3', 'd5'] },
  { eco: 'A20', name: 'English Opening: Reversed Sicilian', moves: ['c4', 'e5'] },
  { eco: 'A22', name: 'English Opening: Bremen System', moves: ['c4', 'e5', 'Nc3', 'Nf6', 'g3'] },
  { eco: 'A30', name: 'English Opening: Symmetrical Variation', moves: ['c4', 'c5'] },
  { eco: 'A04', name: 'Réti Opening', moves: ['Nf3', 'd5'] },
  { eco: 'A06', name: "Réti Opening: King's Indian Attack", moves: ['Nf3', 'd5', 'g3'] },
  { eco: 'A07', name: "King's Indian Attack", moves: ['Nf3', 'd5', 'g3', 'Nf6', 'Bg2'] },
  { eco: 'A02', name: "Bird's Opening", moves: ['f4'] },
  { eco: 'A00', name: 'Irregular Opening', moves: ['e3'] },
  { eco: 'B00', name: "King's Pawn Opening", moves: ['e4'] },
  { eco: 'A40', name: "Queen's Pawn Opening", moves: ['d4'] },
  { eco: 'B00', name: "Owen's Defense", moves: ['e4', 'b6'] },
  // Common transpositions (e.g., 1.d4 e6 2.c4 d5 -> QGD; 1.c4 e6 2.d4 d5 -> QGD; 1.Nf3 d5 2.e4 -> Scandinavian/Tennison)
  { eco: 'D30', name: "Queen's Gambit Declined", moves: ['d4', 'e6', 'c4', 'd5'] },
  { eco: 'D30', name: "Queen's Gambit Declined", moves: ['c4', 'e6', 'd4', 'd5'] },
  { eco: 'D37', name: "Queen's Gambit Declined: Three Knights", moves: ['c4', 'Nf6', 'Nc3', 'e6', 'd4', 'd5', 'Nf3'] },
  { eco: 'B12', name: 'Caro-Kann Defense: Advance Variation', moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6', 'Be2', 'c5'] },
  { eco: 'C65', name: 'Ruy Lopez: Berlin Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'Re1', 'Nd6', 'Nxe5'] },
  { eco: 'B90', name: 'Sicilian Defense: Najdorf Variation', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5', 'e6', 'f4'] },
];

function normalizeSanToken(san: string): string {
  return san.replace(/[!?]+$/, '');
}

/**
 * Strips halfmove clock and fullmove number so transposed positions map to the same key.
 */
export function normalizeFenPositionKey(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  return parts.slice(0, 4).join(' ');
}

export interface PositionBookEntry {
  eco: string;
  name: string;
  isEndpoint: boolean;
  bookMovesUci: Set<string>;
}

const POSITION_BOOK: Map<string, PositionBookEntry> = (() => {
  const map = new Map<string, PositionBookEntry>();
  const startChess = new Chess();
  const startKey = normalizeFenPositionKey(startChess.fen());
  map.set(startKey, {
    eco: 'A00',
    name: 'Starting Position',
    isEndpoint: true,
    bookMovesUci: new Set(),
  });

  for (const entry of ECO_OPENINGS) {
    const chess = new Chess();
    for (let idx = 0; idx < entry.moves.length; idx++) {
      const rawMove = entry.moves[idx];
      const isEndpoint = idx === entry.moves.length - 1;
      const beforeKey = normalizeFenPositionKey(chess.fen());
      let mv;
      try {
        mv = chess.move(rawMove);
      } catch {
        break;
      }
      if (!mv) break;

      let beforeEntry = map.get(beforeKey);
      if (!beforeEntry) {
        beforeEntry = {
          eco: entry.eco,
          name: entry.name,
          isEndpoint: false,
          bookMovesUci: new Set(),
        };
        map.set(beforeKey, beforeEntry);
      }
      beforeEntry.bookMovesUci.add(mv.lan);

      const afterKey = normalizeFenPositionKey(chess.fen());
      const existingAfter = map.get(afterKey);
      if (!existingAfter || existingAfter.name === 'Starting Position') {
        map.set(afterKey, {
          eco: entry.eco,
          name: entry.name,
          isEndpoint,
          bookMovesUci: existingAfter?.bookMovesUci ?? new Set(),
        });
      } else if (isEndpoint && (!existingAfter.isEndpoint || entry.name.length >= existingAfter.name.length)) {
        map.set(afterKey, {
          eco: entry.eco,
          name: entry.name,
          isEndpoint: true,
          bookMovesUci: existingAfter.bookMovesUci,
        });
      }
    }
  }

  return map;
})();

/**
 * Checks the Position Book by normalized FEN (ignoring move counters) so transpositions work automatically.
 */
export function lookupPositionBook(
  fenBefore: string,
  fenAfter: string,
  moveUci: string
): {
  inBook: boolean;
  eco: string | null;
  name: string | null;
  bookMovesUci: string[];
} {
  const keyBefore = normalizeFenPositionKey(fenBefore);
  const keyAfter = normalizeFenPositionKey(fenAfter);
  const entryBefore = POSITION_BOOK.get(keyBefore);
  const entryAfter = POSITION_BOOK.get(keyAfter);

  const inBook = Boolean(
    entryBefore?.bookMovesUci.has(moveUci) || entryAfter !== undefined
  );
  const hasExactAfter = Boolean(
    entryAfter && entryAfter.name !== 'Starting Position' && entryAfter.isEndpoint
  );

  return {
    inBook,
    eco: hasExactAfter && entryAfter ? entryAfter.eco : null,
    name: hasExactAfter && entryAfter ? entryAfter.name : null,
    bookMovesUci: entryBefore ? Array.from(entryBefore.bookMovesUci) : [],
  };
}

/**
 * Matches SAN sequence against the position-keyed ECO book in 0ms (transposition-aware).
 */
export function matchLocalEcoOpening(sans: string[]): {
  eco: string;
  name: string;
  matchedPly: number;
} | null {
  if (sans.length === 0) return null;
  const chess = new Chess();
  let bestEco = 'A00';
  let bestName = '';
  let matchedPly = 0;

  const limit = Math.min(sans.length, 24);
  for (let i = 0; i < limit; i++) {
    const beforeFen = chess.fen();
    let mv;
    try {
      mv = chess.move(normalizeSanToken(sans[i]));
    } catch {
      break;
    }
    if (!mv) break;
    const res = lookupPositionBook(beforeFen, chess.fen(), mv.lan);
    if (!res.inBook) break;
    matchedPly = i + 1;
    if (res.eco) bestEco = res.eco;
    if (res.name) {
      bestName = res.name;
    }
  }

  if (matchedPly === 0 || !bestName) return null;
  return { eco: bestEco, name: bestName, matchedPly };
}

