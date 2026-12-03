import { parseCustomPgnToGameRecord } from '../services/chessComApi';
import type { GameRecord } from '../types/chess';

const SAMPLE_PGN_1 = `[Event "Opera Game"]
[Site "Paris"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke Karl & Count Isouard"]
[Result "1-0"]
[ECO "C41"]
[Opening "Philidor Defense"]
[WhiteElo "2450"]
[BlackElo "1850"]
[TimeControl "600"]
[Termination "Paul Morphy won by checkmate"]

1. e4 {[%clk 0:09:58]} 1... e5 {[%clk 0:09:57]}
2. Nf3 {[%clk 0:09:55]} 2... d6 {[%clk 0:09:53]}
3. d4 {[%clk 0:09:50]} 3... Bg4 {[%clk 0:09:46]}
4. dxe5 {[%clk 0:09:41]} 4... Bxf3 {[%clk 0:09:38]}
5. Qxf3 {[%clk 0:09:36]} 5... dxe5 {[%clk 0:09:31]}
6. Bc4 {[%clk 0:09:28]} 6... Nf6 {[%clk 0:09:20]}
7. Qb3 {[%clk 0:09:15]} 7... Qe7 {[%clk 0:08:55]}
8. Nc3 {[%clk 0:09:04]} 8... c6 {[%clk 0:08:40]}
9. Bg5 {[%clk 0:08:52]} 9... b5 {[%clk 0:08:15]}
10. Nxb5 {[%clk 0:08:25]} 10... cxb5 {[%clk 0:07:58]}
11. Bxb5+ {[%clk 0:08:18]} 11... Nbd7 {[%clk 0:07:40]}
12. O-O-O {[%clk 0:08:05]} 12... Rd8 {[%clk 0:07:18]}
13. Rxd7 {[%clk 0:07:42]} 13... Rxd7 {[%clk 0:07:02]}
14. Rd1 {[%clk 0:07:30]} 14... Qe6 {[%clk 0:06:35]}
15. Bxd7+ {[%clk 0:07:12]} 15... Nxd7 {[%clk 0:06:22]}
16. Qb8+ {[%clk 0:06:55]} 16... Nxb8 {[%clk 0:06:15]}
17. Rd8# {[%clk 0:06:50]} 1-0`;

const SAMPLE_PGN_2 = `[Event "Game of the Century"]
[Site "New York"]
[Date "1956.10.17"]
[White "Donald Byrne"]
[Black "Robert James Fischer"]
[Result "0-1"]
[ECO "D92"]
[Opening "Grunfeld Defense: Three Knights Variation"]
[WhiteElo "2420"]
[BlackElo "2380"]
[TimeControl "300+3"]
[Termination "Robert James Fischer won by checkmate"]

1. Nf3 {[%clk 0:05:00]} 1... Nf6 {[%clk 0:05:00]}
2. c4 {[%clk 0:04:58]} 2... g6 {[%clk 0:04:59]}
3. Nc3 {[%clk 0:04:56]} 3... Bg7 {[%clk 0:04:58]}
4. d4 {[%clk 0:04:54]} 4... O-O {[%clk 0:04:56]}
5. Bf4 {[%clk 0:04:50]} 5... d5 {[%clk 0:04:53]}
6. Qb3 {[%clk 0:04:44]} 6... dxc4 {[%clk 0:04:49]}
7. Qxc4 {[%clk 0:04:41]} 7... c6 {[%clk 0:04:46]}
8. e4 {[%clk 0:04:36]} 8... Nbd7 {[%clk 0:04:42]}
9. Rd1 {[%clk 0:04:29]} 9... Nb6 {[%clk 0:04:36]}
10. Qc5 {[%clk 0:04:22]} 10... Bg4 {[%clk 0:04:30]}
11. Bg5 {[%clk 0:04:10]} 11... Na4 {[%clk 0:04:18]}
12. Qa3 {[%clk 0:03:58]} 12... Nxc3 {[%clk 0:04:11]}
13. bxc3 {[%clk 0:03:52]} 13... Nxe4 {[%clk 0:04:05]}
14. Bxe7 {[%clk 0:03:40]} 14... Qb6 {[%clk 0:03:56]}
15. Bc4 {[%clk 0:03:28]} 15... Nxc3 {[%clk 0:03:44]}
16. Bc5 {[%clk 0:03:15]} 16... Rfe8+ {[%clk 0:03:35]}
17. Kf1 {[%clk 0:03:05]} 17... Be6 {[%clk 0:03:19]}
18. Bxb6 {[%clk 0:02:51]} 18... Bxc4+ {[%clk 0:03:12]}
19. Kg1 {[%clk 0:02:46]} 19... Ne2+ {[%clk 0:03:06]}
20. Kf1 {[%clk 0:02:41]} 20... Nxd4+ {[%clk 0:03:01]}
21. Kg1 {[%clk 0:02:37]} 21... Ne2+ {[%clk 0:02:57]}
22. Kf1 {[%clk 0:02:32]} 22... Nc3+ {[%clk 0:02:53]}
23. Kg1 {[%clk 0:02:27]} 23... axb6 {[%clk 0:02:49]}
24. Qb4 {[%clk 0:02:14]} 24... Ra4 {[%clk 0:02:41]}
25. Qxb6 {[%clk 0:02:02]} 25... Nxd1 {[%clk 0:02:35]}
26. h3 {[%clk 0:01:51]} 26... Rxa2 {[%clk 0:02:29]}
27. Kh2 {[%clk 0:01:40]} 27... Nxf2 {[%clk 0:02:23]}
28. Re1 {[%clk 0:01:28]} 28... Rxe1 {[%clk 0:02:18]}
29. Qd8+ {[%clk 0:01:19]} 29... Bf8 {[%clk 0:02:14]}
30. Nxe1 {[%clk 0:01:12]} 30... Bd5 {[%clk 0:02:09]}
31. Nf3 {[%clk 0:01:04]} 31... Ne4 {[%clk 0:02:03]}
32. Qb8 {[%clk 0:00:55]} 32... b5 {[%clk 0:01:58]}
33. h4 {[%clk 0:00:48]} 33... h5 {[%clk 0:01:52]}
34. Ne5 {[%clk 0:00:40]} 34... Kg7 {[%clk 0:01:46]}
35. Kg1 {[%clk 0:00:32]} 35... Bc5+ {[%clk 0:01:40]}
36. Kf1 {[%clk 0:00:25]} 36... Ng3+ {[%clk 0:01:34]}
37. Ke1 {[%clk 0:00:18]} 37... Bb4+ {[%clk 0:01:28]}
38. Kd1 {[%clk 0:00:12]} 38... Bb3+ {[%clk 0:01:22]}
39. Kc1 {[%clk 0:00:08]} 39... Ne2+ {[%clk 0:01:16]}
40. Kb1 {[%clk 0:00:04]} 40... Nc3+ {[%clk 0:01:10]}
41. Kc1 {[%clk 0:00:02]} 41... Rc2# {[%clk 0:01:05]} 0-1`;

export function getSampleGames(): GameRecord[] {
  const game1 = parseCustomPgnToGameRecord(SAMPLE_PGN_1, 'w', 'sample-morphy-opera');
  game1.source = 'sample';
  game1.timeClass = 'rapid';

  const game2 = parseCustomPgnToGameRecord(SAMPLE_PGN_2, 'b', 'sample-fischer-century');
  game2.source = 'sample';
  game2.timeClass = 'blitz';

  return [game1, game2];
}
