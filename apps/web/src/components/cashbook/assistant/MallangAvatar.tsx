'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@uandi/ui';
import type { MallangMood } from './assistant-types';

const MOOD_IMAGE: Record<MallangMood, string> = {
  hello: '/brand/emoticons/1-03-hello.png',
  thinking: '/brand/emoticons/1-12-thinking.png',
  ok: '/brand/emoticons/1-10-cheer.png',
  sorry: '/brand/emoticons/1-09-sorry.png',
  congrats: '/brand/emoticons/3-03-congrats.png',
  curious: '/brand/emoticons/3-06-curious.png',
};

type MallangAvatarProps = {
  mood?: MallangMood;
  /** 한 변 길이(px). 말풍선 옆 36, 첫 화면 인사 72 */
  size?: number;
  /** 옆에 "말랑이"라는 글이 이미 있어 그림을 따로 읽어 줄 필요가 없을 때 */
  decorative?: boolean;
  className?: string;
};

/** 표정별 말랑이 아바타. 이미지는 기존 이모티콘(`public/brand/emoticons`)을 쓴다. */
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
