import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
// 말랑이가 붙은 공지는 만든 사람이 쓰는 편지라 손글씨로 보여준다
import '@fontsource/gaegu/700.css';
import { Badge, Button, cn, type BadgeProps } from '@uandi/ui';
import {
  localizeAnnouncement,
  type Announcement,
  type AnnouncementKind,
} from '@/content/announcements';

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
  /** 가운데 정렬 — 말랑이 이모티콘과 함께 공지 하나만 보일 때 */
  centered?: boolean;
  /** 바로 가기 버튼을 눌렀을 때. 이동(및 시트 닫기)은 호출 측이 한다 */
  onLinkClick?: (href: string) => void;
};

/** 공지 한 건 — 배지·날짜·제목·본문·바로 가기. 공지 시트와 공지사항 목록이 함께 쓴다. */
export function AnnouncementItem({
  announcement,
  centered = false,
  onLinkClick,
}: AnnouncementItemProps) {
  const t = useTranslations('announcements.kinds');
  const locale = useLocale();
  const { kind, date, title, body, link, image, mallang } = localizeAnnouncement(
    announcement,
    locale
  );
  const letter = !!mallang;

  return (
    <article className={cn('space-y-2', centered && 'text-center')} data-testid="announcement-item">
      <div className={cn('flex items-center gap-2', centered && 'justify-center')}>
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
        className={cn(
          'break-keep',
          letter
            ? 'font-letter text-[22px] font-bold leading-tight'
            : 'text-base font-semibold leading-snug'
        )}
        data-testid="announcement-title"
      >
        {title}
      </h3>
      <div
        className={cn(
          'space-y-3 whitespace-pre-line break-keep text-muted-foreground',
          letter ? 'font-letter text-lg font-bold leading-snug' : 'text-sm'
        )}
      >
        {body.split('\n\n').map((paragraph) => (
          // 가운데 정렬에서는 두 줄로 넘어갈 때 줄 길이가 고르게 나뉘게 한다
          <p key={paragraph} className={cn(centered && 'text-balance')}>
            {paragraph}
          </p>
        ))}
      </div>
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
