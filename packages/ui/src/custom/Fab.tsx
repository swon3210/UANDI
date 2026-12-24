import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/utils';

export type FabProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** 버튼 아이콘 (lucide 아이콘 등) */
  icon: ReactNode;
  /** 스크린리더 라벨(필수). showLabel일 때는 텍스트로도 노출된다. */
  label: string;
  /** 라벨을 텍스트로 함께 노출하는 확장형(extended) FAB */
  showLabel?: boolean;
  /** showLabel일 때 문구를 접어 아이콘만 남긴다(스크롤 중). 스크린리더 이름은 그대로다. */
  collapsed?: boolean;
  /** 아이콘 자리의 크기·모양을 바꿀 때(기본 24px). 아바타처럼 아이콘보다 큰 그림을 넣는 경우 */
  iconClassName?: string;
};

/**
 * 플로팅 액션 버튼. 화면의 주요 생성(추가/작성) 액션에 사용한다.
 * 우하단 고정(전역 하단탭 바로 위), 색은 조상 `data-space` 톤(`--primary`)을 따른다.
 */
export function Fab({
  icon,
  label,
  showLabel = false,
  collapsed = false,
  iconClassName,
  className,
  ...rest
}: FabProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        'fixed right-4 z-30 flex h-12 items-center rounded-full bg-primary text-primary-foreground shadow-lg',
        'transition-transform hover:brightness-95 active:scale-95',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        // 탭 바(BottomNav)가 있으면 그 위로, 없으면 safe-area 위 여백만 확보한다 (globals.css)
        'bottom-[calc(var(--fab-gap)+var(--bottom-nav-height)+var(--safe-bottom))]',
        showLabel ? 'px-4' : 'w-12 justify-center',
        className
      )}
      {...rest}
    >
      <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center', iconClassName)}>
        {icon}
      </span>
      {showLabel ? (
        <span
          className={cn(
            'grid transition-[grid-template-columns] duration-200 motion-reduce:transition-none',
            collapsed ? 'grid-cols-[0fr]' : 'grid-cols-[1fr]'
          )}
        >
          <span className="overflow-hidden whitespace-nowrap">
            <span className="pl-2 pr-1 text-sm font-semibold">{label}</span>
          </span>
        </span>
      ) : null}
    </button>
  );
}
