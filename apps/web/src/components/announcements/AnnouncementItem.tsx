import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { Badge, Button, type BadgeProps } from '@uandi/ui';
import {
  localizeAnnouncement,
  type Announcement,
  type AnnouncementKind,
} from '@/content/announcements';
import { MallangAvatar } from '@/components/cashbook/assistant/MallangAvatar';

const KIND_BADGE_VARIANT: Record<AnnouncementKind, BadgeProps['variant']> = {
  new: 'default',
  changed: 'secondary',
  fixed: 'secondary',
  ended: 'outline',
};

/** 'YYYY-MM-DD' → 'YYYY.MM.DD' */
function formatAnnouncementDate(date: string) {
  return date.replaceAll('-', '.');
}

type AnnouncementItemProps = {
  announcement: Announcement;
  /** 바로 가기 버튼을 눌렀을 때. 이동(및 시트 닫기)은 호출 측이 한다 */
  onLinkClick?: (href: string) => void;
};

/** 공지 한 건 — 배지·날짜·제목·본문·바로 가기. 공지 시트와 공지사항 목록이 함께 쓴다. */
export function AnnouncementItem({ announcement, onLinkClick }: AnnouncementItemProps) {
  const t = useTranslations('announcements.kinds');
  const locale = useLocale();
  const { kind, date, title, body, link, image, mallang } = localizeAnnouncement(
    announcement,
    locale
  );

  return (
    <article className="space-y-2" data-testid="announcement-item">
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center gap-2">
            {kind ? (
              <Badge variant={KIND_BADGE_VARIANT[kind]} data-testid="announcement-badge">
                {t(kind)}
              </Badge>
            ) : null}
            <time dateTime={date} className="text-xs text-muted-foreground">
              {formatAnnouncementDate(date)}
            </time>
          </div>
          <h3
            className="break-keep text-base font-semibold leading-snug"
            data-testid="announcement-title"
          >
            {title}
          </h3>
        </div>
        {mallang ? <MallangAvatar mood={mallang} size={64} decorative /> : null}
      </div>
      <p className="whitespace-pre-line break-keep text-sm text-muted-foreground">{body}</p>
      {image ? (
        <Image
          src={image.src}
          alt={image.alt}
          width={image.width}
          height={image.height}
          sizes="(max-width: 448px) 100vw, 448px"
          className="w-full rounded-xl border border-border bg-secondary"
          data-testid="announcement-image"
        />
      ) : null}
      {link ? (
        <Button
          variant="outline"
          size="sm"
          data-testid="announcement-link"
          onClick={() => onLinkClick?.(link.href)}
        >
          {link.label}
        </Button>
      ) : null}
    </article>
  );
}
