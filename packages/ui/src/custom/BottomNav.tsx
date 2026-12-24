import type { ComponentType, HTMLAttributes, MouseEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../lib/utils';
import type { SidebarLinkProps } from './AppSidebar';

export type BottomNavItem = {
  id: string;
  label: string;
  href: string;
  Icon: LucideIcon;
  'data-testid'?: string;
};

export type BottomNavProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  items: BottomNavItem[];
  /** 지금 보고 있는 항목의 id */
  activeId?: string;
  /** 내비게이션 이름(스크린리더용, 필수) */
  label: string;
  /** next/link 또는 호환 컴포넌트. 생략 시 기본 <a>. */
  LinkComponent?: ComponentType<SidebarLinkProps>;
  /** 기본 이동을 막고(preventDefault) 직접 이동하려면 여기서 처리한다. */
  onItemClick?: (item: BottomNavItem, event: MouseEvent<HTMLAnchorElement>) => void;
};

const DefaultLink: ComponentType<SidebarLinkProps> = (props) => <a {...props} />;

/**
 * 화면 아래 고정 탭 바. 한 서비스 안에서 나란한 화면 3~5개를 오갈 때 쓴다.
 * `data-bottom-nav`가 문서에 있으면 globals.css가 `--bottom-nav-height`를 채워 FAB가 탭 바 위로 올라간다.
 */
export function BottomNav({
  items,
  activeId,
  label,
  LinkComponent = DefaultLink,
  onItemClick,
  className,
  ...rest
}: BottomNavProps) {
  return (
    <nav
      aria-label={label}
      data-bottom-nav=""
      className={cn(
        'fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background pb-[var(--safe-bottom)]',
        className
      )}
      {...rest}
    >
      <ul className="mx-auto flex h-14 max-w-md">
        {items.map((item) => {
          const { Icon } = item;
          const active = item.id === activeId;
          return (
            <li key={item.id} className="min-w-0 flex-1">
              <LinkComponent
                href={item.href}
                data-testid={item['data-testid']}
                aria-current={active ? 'page' : undefined}
                onClick={(event) => onItemClick?.(item, event)}
                className={cn(
                  'flex h-full flex-col items-center justify-center gap-0.5 px-1 text-[11px] transition-colors',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  active ? 'font-semibold text-foreground' : 'text-muted-foreground'
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-12 items-center justify-center rounded-full transition-colors',
                    active && 'bg-primary/15 text-primary'
                  )}
                >
                  <Icon size={20} aria-hidden />
                </span>
                <span className="max-w-full truncate">{item.label}</span>
              </LinkComponent>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
