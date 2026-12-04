'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@uandi/ui';
import type { MallangMood } from './assistant-types';

// 글자 없는 아바타(`public/brand/emoticons/plain`). 원본 이모티콘엔 한글이 들어 있어
// 영어 사용자에게 어색하므로, 언어와 상관없이 모두 이 그림을 쓴다.
const MOOD_IMAGE: Record<MallangMood, string> = {
  hello: '/brand/emoticons/plain/hello.png',
  thinking: '/brand/emoticons/plain/thinking.png',
  ok: '/brand/emoticons/plain/ok.png',
  sorry: '/brand/emoticons/plain/sorry.png',
  congrats: '/brand/emoticons/plain/congrats.png',
  curious: '/brand/emoticons/plain/curious.png',
};

type MallangAvatarProps = {
  mood?: MallangMood;
  /** 한 변 길이(px). 말풍선 옆 36, 첫 화면 인사 72 */
  size?: number;
  /** 옆에 "말랑이"라는 글이 이미 있어 그림을 따로 읽어 줄 필요가 없을 때 */
  decorative?: boolean;
  className?: string;
};

/** 표정별 말랑이 아바타. 이미지는 이모티콘에서 글자를 지운 판(`public/brand/emoticons/plain`)을 쓴다. */
export function MallangAvatar({
  mood = 'hello',
  size = 36,
  decorative = false,
  className,
}: MallangAvatarProps) {
  const t = useTranslations('cashbook.assistant');
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={MOOD_IMAGE[mood]}
      alt={decorative ? '' : t('avatarAlt')}
      aria-hidden={decorative || undefined}
      width={size}
      height={size}
      draggable={false}
      data-testid="mallang-avatar"
      data-mood={mood}
      style={{ width: size, height: size }}
      className={cn('shrink-0 select-none object-contain', className)}
    />
  );
}
