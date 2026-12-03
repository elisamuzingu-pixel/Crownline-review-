import type { AnalyzedMove, CoachId, MoveClassification } from '../types/chess';

export interface CoachPersona {
  id: CoachId;
  name: string;
  role: string;
  styleTag: string;
  accentColor: string;
  pitch: number;
  rate: number;
  preferredVoiceGender: 'male' | 'female';
}

export const COACH_PERSONAS: Record<CoachId, CoachPersona> = {
  arthur: {
    id: 'arthur',
    name: 'Coach Arthur',
    role: 'Grandmaster Mentor',
    styleTag: 'Calm & analytical',
    accentColor: '#34D399',
    pitch: 0.94,
    rate: 0.98,
    preferredVoiceGender: 'male',
  },
  maya: {
    id: 'maya',
    name: 'Coach Maya',
    role: 'Tactical Specialist',
    styleTag: 'Sharp & energetic',
    accentColor: '#E5A93C',
    pitch: 1.08,
    rate: 1.06,
    preferredVoiceGender: 'female',
  },
  viktor: {
    id: 'viktor',
    name: 'Coach Viktor',
    role: 'Structure & Endgame',
    styleTag: 'Direct & disciplined',
    accentColor: '#60A5FA',
    pitch: 0.86,
    rate: 0.95,
    preferredVoiceGender: 'male',
  },
  clara: {
    id: 'clara',
    name: 'Coach Clara',
    role: 'Practical Strategist',
    styleTag: 'Clear & encouraging',
    accentColor: '#2DD4BF',
    pitch: 1.04,
    rate: 1.0,
    preferredVoiceGender: 'female',
  },
};

export const COACH_LIST: CoachPersona[] = [
  COACH_PERSONAS.arthur,
  COACH_PERSONAS.maya,
  COACH_PERSONAS.viktor,
  COACH_PERSONAS.clara,
];

function pickByPly(options: readonly string[], ply: number): string {
  return options[Math.abs(ply) % options.length];
}

function getPersonaLeadIn(
  coachId: CoachId,
  classification: MoveClassification,
  ply: number
): string {
  if (classification === 'brilliant') {
    switch (coachId) {
      case 'arthur':
        return pickByPly(
          ['Remarkable vision.', 'Pure inspiration.', 'A masterstroke of calculation.'],
          ply
        );
      case 'maya':
        return pickByPly(
          ['What a strike!', 'Fireworks on the board!', 'Fearless chess!'],
          ply
        );
      case 'viktor':
        return pickByPly(
          ['Calculated ruthlessly.', 'Concrete and devastating.', 'No mercy in that sacrifice.'],
          ply
        );
      case 'clara':
        return pickByPly(
          ['Brilliant find!', 'What an imagination!', 'You trusted the tactics and nailed it!'],
          ply
        );
    }
  }
  if (classification === 'great') {
    switch (coachId) {
      case 'arthur':
        return pickByPly(
          ['Precise under pressure.', 'Clinical timing.', 'Ice-cold accuracy.'],
          ply
        );
      case 'maya':
        return pickByPly(
          ['Only move — and you spotted it!', 'Laser-sharp find!', 'Right on the razor edge!'],
          ply
        );
      case 'viktor':
        return pickByPly(
          ['The sole correct path.', 'Exact calculation.', 'Nothing else worked here.'],
          ply
        );
      case 'clara':
        return pickByPly(
          ['Great instinct!', 'Spot-on under pressure!', 'You found the one move that holds!'],
          ply
        );
    }
  }
  if (classification === 'blunder') {
    switch (coachId) {
      case 'arthur':
        return pickByPly(
          ['Careful here.', 'Things turn sharply here.', 'A costly slip.', 'Look closely at this moment.'],
          ply
        );
      case 'maya':
        return pickByPly(
          ['Ouch — that swings the game.', 'A sudden stumble!', 'Hold on, trouble ahead.', 'That lets the tactics loose.'],
          ply
        );
      case 'viktor':
        return pickByPly(
          ['A critical oversight.', 'This gives away too much.', 'A serious tactical lapse.', 'The position cracks here.'],
          ply
        );
      case 'clara':
        return pickByPly(
          ['This one stings.', 'Tough moment here.', 'Easy to miss in a fast game.', 'Let’s unpack what happened here.'],
          ply
        );
    }
  }
  if (classification === 'miss') {
    switch (coachId) {
      case 'arthur':
        return pickByPly(
          ['An opportunity passed by.', 'A hidden tactic was waiting.', 'So close to a breakthrough.'],
          ply
        );
      case 'maya':
        return pickByPly(
          ['You had a knockout shot!', 'Tactical gold slipped past!', 'A winning strike was right there!'],
          ply
        );
      case 'viktor':
        return pickByPly(
          ['The tactical refutation was there.', 'You let the knockout escape.', 'Precision was needed here.'],
          ply
        );
      case 'clara':
        return pickByPly(
          ['So close — there was a tactic here.', 'A winning idea just went unnoticed.', 'Almost! Look at the tactic available.'],
          ply
        );
    }
  }
  if (classification === 'mistake') {
    switch (coachId) {
      case 'arthur':
        return pickByPly(
          ['Slightly loose.', 'Concedes a step here.', 'A small detour from the plan.'],
          ply
        );
      case 'maya':
        return pickByPly(
          ['Watch out for the counter.', 'That loosens your grip.', 'Gives your opponent breathing room.'],
          ply
        );
      case 'viktor':
        return pickByPly(
          ['Concedes unnecessary ground.', 'Inaccurate calculation.', 'Surrenders the initiative.'],
          ply
        );
      case 'clara':
        return pickByPly(
          ['Not quite the cleanest move.', 'A bit too hasty here.', 'There was a sharper option.'],
          ply
        );
    }
  }
  return '';
}

export function formatCoachMessage(
  move: AnalyzedMove,
  coachId: CoachId,
  detailMode: 'key_only' | 'every_move',
  forcedReveal: boolean
): {
  headline: string;
  body: string;
  isSuppressedRoutine: boolean;
  isBoringMove: boolean;
} {
  const isLastBookMove =
    move.classification === 'book' &&
    (move.isKeyMove || move.keyMoveReason === 'Last Book Move');
  const isBoringMove =
    !isLastBookMove &&
    (move.classification === 'good' ||
      move.classification === 'book' ||
      move.classification === 'excellent');
  const showFull =
    !isBoringMove || detailMode === 'every_move' || move.isKeyMove || forcedReveal;

  if (!showFull) {
    return {
      headline: move.coachHeadline,
      body:
        move.classification === 'book'
          ? pickByPly(['Book move.', 'Opening theory.', 'Standard theory.'], move.ply)
          : move.classification === 'excellent'
          ? pickByPly(['Excellent move.', 'Very accurate.', 'Clean precision.'], move.ply)
          : pickByPly(['Good move.', 'Solid choice.', 'Steady play.'], move.ply),
      isSuppressedRoutine: true,
      isBoringMove,
    };
  }

  if (isLastBookMove) {
    return {
      headline: move.coachHeadline,
      body: move.coachExplanation,
      isSuppressedRoutine: false,
      isBoringMove: false,
    };
  }

  // Suboptimal moves (inaccuracy, mistake, miss, blunder): keep Layer 2 ultra-crisp with zero filler lead-ins
  if (
    move.classification === 'best' ||
    move.classification === 'good' ||
    move.classification === 'excellent' ||
    move.classification === 'inaccuracy' ||
    move.classification === 'mistake' ||
    move.classification === 'miss' ||
    move.classification === 'blunder'
  ) {
    return {
      headline: move.coachHeadline,
      body: move.coachExplanation,
      isSuppressedRoutine: false,
      isBoringMove,
    };
  }

  const lead = getPersonaLeadIn(coachId, move.classification, move.ply);
  const body = lead ? `${lead} ${move.coachExplanation}` : move.coachExplanation;

  return {
    headline: move.coachHeadline,
    body,
    isSuppressedRoutine: false,
    isBoringMove,
  };
}

/**
 * Converts SAN chess moves inside spoken coach text into natural English
 * so Web Speech synthesis reads "Knight f3" instead of "N f 3".
 */
export function formatTextForSpeech(rawText: string): string {
  let out = rawText;

  // Castling first
  out = out.replace(/\bO-O-O\b/g, 'castles queenside');
  out = out.replace(/\bO-O\b/g, 'castles kingside');

  // Algebraic moves like Qxe5+, Nf3, exd5, g8=Q#
  out = out.replace(
    /\b([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(=([QRBN]))?([+#])?/g,
    (full, piece, disambigFile, disambigRank, capture, dest, _eq, promo, check) => {
      // Ignore normal English words like "a1" false positives? Only match if piece/capture/promo/check OR valid square with chess context
      if (!piece && !capture && !promo && !check && !disambigFile) {
        // Bare square like e4 or f7 -> pronounce cleanly as e4
        return dest;
      }
      const pieceNames: Record<string, string> = {
        K: 'King',
        Q: 'Queen',
        R: 'Rook',
        B: 'Bishop',
        N: 'Knight',
      };
      const parts: string[] = [];
      if (piece && pieceNames[piece]) parts.push(pieceNames[piece]);
      if (disambigFile && !piece) parts.push(disambigFile);
      else if (disambigFile) parts.push(disambigFile);
      if (disambigRank) parts.push(disambigRank);
      if (capture) parts.push('takes');
      parts.push(dest);
      if (promo && pieceNames[promo]) parts.push(`promotes to ${pieceNames[promo]}`);
      if (check === '+') parts.push(', check');
      if (check === '#') parts.push(', checkmate');
      return parts.join(' ').replace(/\s+,/g, ',') || full;
    }
  );

  // Clean symbols
  out = out.replace(/!!|!\?|!|\?\?|\?/g, '');
  out = out.replace(/·/g, ',');
  return out;
}

let activeFallbackTimer: number | null = null;

export function stopCoachSpeech(): void {
  if (activeFallbackTimer !== null) {
    window.clearTimeout(activeFallbackTimer);
    activeFallbackTimer = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function speakCoachMessage(
  text: string,
  coachId: CoachId,
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
  }
): void {
  stopCoachSpeech();

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    callbacks?.onEnd?.();
    return;
  }

  const persona = COACH_PERSONAS[coachId];
  const spoken = formatTextForSpeech(text);
  const utterance = new SpeechSynthesisUtterance(spoken);
  utterance.lang = 'en-US';
  utterance.pitch = persona.pitch;
  utterance.rate = persona.rate;

  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) {
    const englishVoices = voices.filter((v) => v.lang.startsWith('en'));
    const femaleHints = ['samantha', 'karen', 'victoria', 'zira', 'aria', 'jenny', 'female', 'google us english'];
    const maleHints = ['daniel', 'alex', 'david', 'guy', 'ryan', 'arthur', 'male', 'google uk english male'];
    const hints = persona.preferredVoiceGender === 'female' ? femaleHints : maleHints;

    const match = englishVoices.find((v) =>
      hints.some((h) => v.name.toLowerCase().includes(h))
    );
    if (match) {
      utterance.voice = match;
    } else if (englishVoices[0]) {
      utterance.voice = englishVoices[0];
    }
  }

  let finished = false;
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    if (activeFallbackTimer !== null) {
      window.clearTimeout(activeFallbackTimer);
      activeFallbackTimer = null;
    }
    callbacks?.onEnd?.();
  };

  utterance.onstart = () => {
    callbacks?.onStart?.();
  };
  utterance.onend = finishOnce;
  utterance.onerror = finishOnce;

  // Safety timeout in case browser speechSynthesis stalls without firing onend
  const estMs = Math.max(2500, Math.min(12000, spoken.length * 75));
  activeFallbackTimer = window.setTimeout(finishOnce, estMs);

  try {
    callbacks?.onStart?.();
    window.speechSynthesis.speak(utterance);
  } catch {
    finishOnce();
  }
}
