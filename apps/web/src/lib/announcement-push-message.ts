import type { Announcement, AnnouncementKind } from '../content/announcements';

// 공지 푸시 문구 — docs/pages/10-announcement-push.md 「푸시 메시지」
// 제목은 종류별로 정해진 문구, 본문은 공지 제목(한 문장 요약). 자세한 내용은 푸시를 눌러 공지사항에서 본다.
// E2E가 이 파일을 직접 가져오므로 '@/' 경로 import를 쓰지 않는다.

// 영어 화면 사용자는 영어 제목 + 공지의 en 제목(없으면 한국어 원문)을 받는다 — docs/10-i18n.md 「푸시 알림」

type PushLocale = 'ko' | 'en';

const TITLE_BY_KIND: Record<PushLocale, Record<AnnouncementKind, string>> = {
  ko: {
    new: '[공지] 새 기능이 생겼어요',
    changed: '[공지] 바뀐 점이 있어요',
    fixed: '[공지] 버그를 고쳤어요',
    ended: '[공지] 종료 안내',
  },
  en: {
    new: '[Notice] New feature',
    changed: '[Notice] Something changed',
    fixed: '[Notice] Bug fixed',
    ended: '[Notice] Ending soon',
  },
};

const DEFAULT_TITLE: Record<PushLocale, string> = {
  ko: '[공지] 말랑 가계부 소식',
  en: '[Notice] News from Malang Budget',
};

export function buildAnnouncementPushText(
  announcement: Announcement,
  locale: PushLocale = 'ko'
): {
  title: string;
  body: string;
} {
  return {
    title: announcement.kind ? TITLE_BY_KIND[locale][announcement.kind] : DEFAULT_TITLE[locale],
    body: (locale === 'en' && announcement.en?.title) || announcement.title,
  };
}
