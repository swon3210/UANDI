import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import {
  Button,
  Separator,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@uandi/ui';
import type { Announcement } from '@/content/announcements';
import { MallangAvatar } from '@/components/cashbook/assistant/MallangAvatar';
import { AnnouncementItem } from './AnnouncementItem';

/** 시트에 한 번에 보여줄 최대 공지 수. 넘치면 「지난 공지 모두 보기」 */
export const ANNOUNCEMENT_SHEET_MAX = 3;

type AnnouncementSheetProps = {
  /** 안 읽은 공지(최신순) */
  announcements: Announcement[];
  onConfirm: () => void;
  onLinkClick: (href: string) => void;
  onSeeAll: () => void;
};

/** 대시보드 진입 시 안 읽은 공지를 보여주는 바텀시트 본문. 열고 닫기는 호출 측(overlay-kit). */
export function AnnouncementSheet({
  announcements,
  onConfirm,
  onLinkClick,
  onSeeAll,
}: AnnouncementSheetProps) {
  const t = useTranslations('announcements.sheet');
  const confirmRef = useRef<HTMLButtonElement>(null);
  const visible = announcements.slice(0, ANNOUNCEMENT_SHEET_MAX);
  // 여러 공지에 붙어 있어도 시트에는 하나만 보인다
  const mallang = visible.find((a) => a.mallang)?.mallang;
  const hasMore = announcements.length > ANNOUNCEMENT_SHEET_MAX;

  return (
    <SheetContent
      side="bottom"
      className="rounded-t-[20px] max-h-[90vh] flex flex-col"
      data-testid="announcement-sheet"
      // 첫 번째 바로 가기 버튼이 자동 포커스로 강조돼 보이지 않도록 「확인」에 포커스를 준다
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        confirmRef.current?.focus();
      }}
    >
      <SheetHeader>
        {mallang ? <MallangAvatar mood={mallang} size={96} decorative className="mx-auto" /> : null}
        <SheetTitle>{t('title')}</SheetTitle>
        <SheetDescription className="sr-only">{t('description')}</SheetDescription>
      </SheetHeader>

      <div className="-mx-6 flex-1 overflow-y-auto px-6 py-2">
        {visible.map((announcement, i) => (
          <div key={announcement.id}>
            {i > 0 ? <Separator className="my-4" /> : null}
            <AnnouncementItem
              announcement={announcement}
              centered={!!mallang && visible.length === 1}
              onLinkClick={onLinkClick}
            />
          </div>
        ))}
        {hasMore ? (
          <Button
            variant="ghost"
            size="sm"
            className="mt-4 w-full"
            data-testid="announcement-see-all"
            onClick={onSeeAll}
          >
            {t('seeAll')}
          </Button>
        ) : null}
      </div>

      <SheetFooter className="pt-2">
        <Button
          ref={confirmRef}
          className="w-full"
          data-testid="announcement-confirm"
          onClick={onConfirm}
        >
          {t('confirm')}
        </Button>
      </SheetFooter>
    </SheetContent>
  );
}
