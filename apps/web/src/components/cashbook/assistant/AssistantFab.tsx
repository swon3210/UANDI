'use client';

import type { ButtonHTMLAttributes } from 'react';
import { useTranslations } from 'next-intl';
import { Fab, cn } from '@uandi/ui';
import { MallangAvatar } from './MallangAvatar';

export type AssistantFabProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  /** 화면에 맞춘 문구. 생략하면 "말랑이에게 말하기" */
  label?: string;
  /** 문구를 접어 말랑이 얼굴만 남긴다(스크롤 중) */
  collapsed?: boolean;
};

/**
 * 말랑이 대화를 여는 버튼. 말랑이 얼굴과 "말랑이에게 말하기" 문구를 함께 보여 줘서,
 * 누르기 전에 무엇이 열리는지 알 수 있게 한다(+ 아이콘만으로는 대화가 열린다는 것을 알 수 없다).
 */
export function AssistantFab({ label, collapsed = false, className, ...rest }: AssistantFabProps) {
  const t = useTranslations('cashbook.assistant');
  return (
    <Fab
      icon={<MallangAvatar mood="hello" size={30} decorative />}
      iconClassName="size-9 rounded-full bg-background"
      label={label ?? t('fab')}
      showLabel
      collapsed={collapsed}
      className={cn('pl-1.5 transition-[padding]', collapsed ? 'pr-1.5' : 'pr-4', className)}
      {...rest}
    />
  );
}
