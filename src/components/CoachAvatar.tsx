import React from 'react';
import { COACH_PERSONAS } from '../services/coachService';
import type { CoachId } from '../types/chess';

interface CoachAvatarProps {
  coachId: CoachId;
  size?: 'sm' | 'md' | 'lg' | 'bust';
  isSpeaking?: boolean;
}

const COACH_AVATAR_IMAGES: Record<CoachId, string> = {
  arthur: '/assets/aistudio/male2_3d4f7290.png',
  viktor: '/assets/aistudio/male1_0ce50f6e.png',
  maya: '/assets/aistudio/female1_37d9825c.jpeg',
  clara: '/assets/aistudio/female2_68a76fcc.jpeg',
};

export const CoachAvatar: React.FC<CoachAvatarProps> = ({
  coachId,
  size = 'md',
  isSpeaking = false,
}) => {
  const persona = COACH_PERSONAS[coachId];
  const src = COACH_AVATAR_IMAGES[coachId] || COACH_AVATAR_IMAGES.arthur;
  const isBust = size === 'bust';
  const dims =
    size === 'sm'
      ? 'h-9 w-9'
      : size === 'lg'
      ? 'h-16 w-16'
      : size === 'bust'
      ? 'h-[66px] w-[62px]'
      : 'h-12 w-12';

  return (
    <div
      className={`relative shrink-0 overflow-hidden transition-all ${dims} ${
        isBust
          ? `rounded-xl bg-[#F4F1EC] shadow-md ${
              isSpeaking ? 'ring-2 ring-[#81B64C]' : 'ring-1 ring-white/15'
            }`
          : `rounded-xl border bg-[#F4F1EC] ${
              isSpeaking
                ? 'ring-2 ring-[#81B64C] border-[#81B64C]/70'
                : 'border-white/15'
            }`
      }`}
      title={persona.name}
    >
      <img
        src={src}
        alt={persona.name}
        draggable={false}
        className="h-full w-full object-cover object-top select-none"
      />
    </div>
  );
};
