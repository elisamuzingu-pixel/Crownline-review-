import React from 'react';
import {
  BookOpen,
  Check,
  Sparkles,
  Star,
  ThumbsUp,
  X,
} from 'lucide-react';
import type { MoveClassification } from '../types/chess';

export interface ClassificationMeta {
  label: string;
  symbol: string;
  color: string;
  bgTint: string;
  textClass: string;
  iconSrc: string;
}

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: {
    label: 'Brilliant',
    symbol: '!!',
    color: '#1BADA6',
    bgTint: 'rgba(27, 173, 166, 0.16)',
    textClass: 'text-[#2DD4BF]',
    iconSrc: '/assets/aistudio/Brilliant__48bc72f7.png',
  },
  great: {
    label: 'Great',
    symbol: '!',
    color: '#5C8BB0',
    bgTint: 'rgba(92, 139, 176, 0.18)',
    textClass: 'text-[#6CA2CC]',
    iconSrc: '/assets/aistudio/great_e818d09f.png',
  },
  best: {
    label: 'Best',
    symbol: '★',
    color: '#81B64C',
    bgTint: 'rgba(129, 182, 76, 0.18)',
    textClass: 'text-[#8EC856]',
    iconSrc: '/assets/aistudio/best_645b0819.png',
  },
  excellent: {
    label: 'Excellent',
    symbol: '✓',
    color: '#96BC4B',
    bgTint: 'rgba(150, 188, 75, 0.16)',
    textClass: 'text-[#A0C955]',
    iconSrc: '/assets/aistudio/excellent_af5ddd47.png',
  },
  good: {
    label: 'Good',
    symbol: '✓',
    color: '#81B64C',
    bgTint: 'rgba(129, 182, 76, 0.14)',
    textClass: 'text-[#8EC856]',
    iconSrc: '/assets/aistudio/good_0a9d8c87.png',
  },
  book: {
    label: 'Book',
    symbol: '📖',
    color: '#B58963',
    bgTint: 'rgba(181, 137, 99, 0.18)',
    textClass: 'text-[#C89B73]',
    iconSrc: '/assets/aistudio/book_a75c6bc2.png',
  },
  inaccuracy: {
    label: 'Inaccuracy',
    symbol: '!?',
    color: '#F7C631',
    bgTint: 'rgba(247, 198, 49, 0.18)',
    textClass: 'text-[#F7C631]',
    iconSrc: '/assets/aistudio/innacuracy_0fc0d495.png',
  },
  mistake: {
    label: 'Mistake',
    symbol: '?',
    color: '#E6912C',
    bgTint: 'rgba(230, 145, 44, 0.2)',
    textClass: 'text-[#EE9B38]',
    iconSrc: '/assets/aistudio/mistake_e9945d6f.png',
  },
  miss: {
    label: 'Miss',
    symbol: 'X',
    color: '#E05252',
    bgTint: 'rgba(224, 82, 82, 0.2)',
    textClass: 'text-[#EE6464]',
    iconSrc: '/assets/aistudio/miss_44af9bdc.png',
  },
  blunder: {
    label: 'Blunder',
    symbol: '??',
    color: '#CA3431',
    bgTint: 'rgba(202, 52, 49, 0.22)',
    textClass: 'text-[#E34643]',
    iconSrc: '/assets/aistudio/blunder_a2e0d84a.png',
  },
};

export const ClassificationGlyph: React.FC<{
  type: MoveClassification;
  size?: number;
}> = ({ type, size = 14 }) => {
  switch (type) {
    case 'brilliant':
      return <Sparkles size={size} strokeWidth={2.4} />;
    case 'great':
      return <span className="font-mono font-black leading-none">!</span>;
    case 'best':
      return <Star size={size} fill="currentColor" strokeWidth={2} />;
    case 'excellent':
      return <ThumbsUp size={size} fill="currentColor" strokeWidth={1.8} />;
    case 'good':
      return <Check size={size} strokeWidth={3} />;
    case 'book':
      return <BookOpen size={size} strokeWidth={2.2} />;
    case 'inaccuracy':
      return <span className="font-mono font-black leading-none">!?</span>;
    case 'mistake':
      return <span className="font-mono font-black leading-none">?</span>;
    case 'miss':
      return <X size={size} strokeWidth={3} />;
    case 'blunder':
      return <span className="font-mono font-black leading-none">??</span>;
  }
};

export const ClassificationCircleIcon: React.FC<{
  type: MoveClassification;
  size?: number;
}> = ({ type, size = 22 }) => {
  const meta = CLASSIFICATION_META[type];
  return (
    <img
      src={meta.iconSrc}
      alt={meta.label}
      title={meta.label}
      draggable={false}
      width={size}
      height={size}
      className="inline-block shrink-0 select-none object-contain"
      style={{ width: size, height: size }}
    />
  );
};

export const MoveListIcon: React.FC<{ type: MoveClassification }> = ({ type }) => {
  return <ClassificationCircleIcon type={type} size={18} />;
};

export const SquareClassificationBadge: React.FC<{
  type: MoveClassification;
  horizontalEdge?: 'left' | 'right';
  verticalEdge?: 'top' | 'bottom';
}> = ({ type, horizontalEdge = 'right', verticalEdge = 'top' }) => {
  const meta = CLASSIFICATION_META[type];
  const posStyle: React.CSSProperties = {
    ...(horizontalEdge === 'left' ? { left: '-5px' } : { right: '-5px' }),
    ...(verticalEdge === 'bottom' ? { bottom: '-5px' } : { top: '-5px' }),
  };

  return (
    <div
      className="pointer-events-none absolute z-30 h-[40%] w-[40%] overflow-hidden rounded-full border-[1.5px] border-white select-none shadow-[0_2px_6px_rgba(0,0,0,0.55)]"
      style={{ ...posStyle, backgroundColor: meta.color }}
      title={meta.label}
    >
      <img
        src={meta.iconSrc}
        alt={meta.label}
        draggable={false}
        className="h-full w-full object-contain scale-[1.06]"
      />
    </div>
  );
};
