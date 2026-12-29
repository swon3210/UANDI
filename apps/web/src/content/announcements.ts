// 공지사항 원본 — docs/pages/09-announcements.md
// 사용자가 꼭 알아야 할 변경만 골라 적는다(작은 개선·리팩터링·어드민은 올리지 않는다).
// - 새 공지는 배열 맨 앞에 추가한다(최신순 — 읽음 판정 기준).
// - 배포된 공지의 id는 바꾸거나 지우지 않는다. 문구는 고쳐도 된다.
// - E2E가 이 파일을 직접 가져오므로 '@/' 경로 import를 쓰지 않는다.
// - 영어 화면용 문구는 en 에 적는다(docs/10-i18n.md 「공지」). 비워 두면 영어 화면에도 한국어가 보인다.

import type { MallangMood } from '../components/cashbook/assistant/assistant-types';

export type AnnouncementKind = 'new' | 'changed' | 'fixed' | 'ended';

export type Announcement = {
  /** 고유 id. 한 번 배포한 id는 바꾸거나 지우지 않는다 */
  id: string;
  /** 공지 날짜 'YYYY-MM-DD'(KST). 목록 표시와 신규 가입자 판정에 쓴다 */
  date: string;
  kind?: AnnouncementKind;
  /** 한 문장 */
  title: string;
  /** 줄바꿈(\n)은 문장 단위로, 문단은 빈 줄(\n\n)로 나눈다. 문장 중간에서 끊지 않는다. 마크다운 아님 */
  body: string;
  /** 선택: "바로 가기" 버튼 */
  link?: { label: string; href: string };
  /**
   * 선택: 설명 스크린샷(public/announcements/*.png). 본문 아래, 바로 가기 위에 보인다.
   * 캡처는 e2e/screenshots/announcement-*.screenshots.spec.ts 로 만든다(에뮬레이터 데모 데이터, 실제 사용자 데이터 아님).
   */
  image?: { src: string; alt: string; width: number; height: number };
  /** 선택: 공지 시트 맨 위에 보이는 말랑이 이모티콘 하나(글자 없는 그림이라 언어와 무관) */
  mallang?: MallangMood;
  /** 선택: 영어 화면용 문구. 없는 필드는 한국어로 보인다 */
  en?: AnnouncementTranslation;
};

/** 공지의 번역 가능한 문구 — 날짜·이미지 파일·링크 주소는 언어와 무관하다 */
export type AnnouncementTranslation = {
  title: string;
  body: string;
  linkLabel?: string;
  imageAlt?: string;
};

/** 표시 언어에 맞춘 공지. 한국어가 원문이고, en 이 있으면 영어 화면에서 그 문구를 쓴다 */
export function localizeAnnouncement(announcement: Announcement, locale: string): Announcement {
  const t = locale === 'en' ? announcement.en : undefined;
  if (!t) return announcement;
  return {
    ...announcement,
    title: t.title,
    body: t.body,
    link: announcement.link && {
      ...announcement.link,
      label: t.linkLabel ?? announcement.link.label,
    },
    image: announcement.image && {
      ...announcement.image,
      alt: t.imageAlt ?? announcement.image.alt,
    },
  };
}

/** 최신순(배열 앞이 최신) */
export const ANNOUNCEMENTS: Announcement[] = [
  {
    id: '2026-12-privacy-feature-usage',
    date: '2026-12-29',
    title: '어떤 기능을 쓰시는지 봐도 될까요?',
    body: '안녕하세요!\n말랑 가계부를 만들고 있는 부부예요.\n\n뭐부터 고치면 좋을지 알고 싶은데, 많이 쓰시는 기능을 저희가 잘 몰라요.\n\n그래서 조만간 앱에서 이용 기록을 모아도 될지 여쭤보려고 해요.\n내키지 않으면 거절하셔도 괜찮아요.\n\n금액이나 메모, 말랑이 대화 같은 민감한 내용은 절대 담지 않아요.\n\n개인정보처리방침도 1월 6일에 바뀌어요.\n\n말랑 부부 드림',
    mallang: 'hello',
    link: { label: '방침 보기', href: '/privacy' },
    en: {
      title: 'May we see which features you use?',
      body: "Hi there!\nWe're the couple who make Malang Budget.\n\nWe'd like to know what to fix first, but we can't really tell which features you use most.\n\nSo we'll be asking in the app soon if we may collect your usage data.\nIf you'd rather not, it's fine to say no.\n\nWe never include sensitive details like amounts, memos or your chats with Mallang.\n\nOur Privacy Policy also changes on January 6.\n\nThank you, the Malang couple",
      linkLabel: 'View policy',
    },
  },
  {
    id: '2026-12-entry-split',
    date: '2026-12-17',
    kind: 'new',
    title: '한 번에 결제한 내역을 카테고리별로 나눌 수 있어요',
    body: '내역을 눌러 「여러 카테고리로 나누기」를 누르면 돼요.\n영수증을 올리면 품목을 읽어 알아서 나눠 드려요.',
    image: {
      src: '/announcements/entry-split.png',
      alt: '내역 나누기 화면. 코스트코 140,000원을 식비 92,000원과 소비 48,000원, 두 건으로 나눈다.',
      width: 824,
      height: 710,
    },
    link: { label: '내역 보러 가기', href: '/inner/cashbook/history' },
    en: {
      title: 'You can now split a single payment into several categories',
      body: 'Tap an entry, then tap "Split across categories".\nUpload a receipt and the items are read and split for you.',
      linkLabel: 'Go to history',
      imageAlt:
        'The split screen. A ₩140,000 Costco payment is split into two entries: food ₩92,000 and spending ₩48,000.',
    },
  },
  {
    id: '2026-12-mallang-chat',
    date: '2026-12-04',
    kind: 'new',
    title: '말랑이에게 말하면 내역을 적어 줘요',
    body: '가계부 오른쪽 아래 버튼이 「말랑이에게 말하기」로 바뀌었어요. 눌러서 "점심 김밥 5천원"처럼 말하면 바로 적어 둬요.\n영수증 사진이나 카드·계좌 내역 캡처·PDF를 올리면, 읽은 내역을 먼저 보여 드리고 저장해요. 내역 보기, 카테고리 추가, 예산 정하기도 말로 부탁할 수 있어요.\n+ 버튼으로 열던 빠른 추가 화면은 이 대화로 바뀌었어요. 적어 둔 내역을 누르면 금액과 카테고리를 고칠 수 있어요.',
    image: {
      src: '/announcements/mallang-chat.png',
      alt: '말랑이 대화 화면. "점심 김치찌개 9000원"이라고 보내자 말랑이가 식비 9,000원 내역을 적어 두고 되돌리기 버튼을 보여 준다.',
      width: 824,
      height: 1120,
    },
    link: { label: '말랑이에게 말하기', href: '/inner/cashbook/assistant' },
    en: {
      title: 'Tell Mallang what you spent and it logs it for you',
      body: 'The button at the bottom right of your budget is now "Ask Mallang". Tap it and say something like "lunch kimbap 5,000 won" and it\'s logged right away.\nUpload a receipt photo, or a screenshot or PDF of your card or bank activity, and Mallang shows you what it read before saving. You can also ask it to show entries, add a category or set a budget.\nThe quick-add screen that the + button used to open has been replaced by this chat. Tap a logged entry to change its amount or category.',
      linkLabel: 'Ask Mallang',
      imageAlt:
        'The Mallang chat screen. After sending "점심 김치찌개 9000원", Mallang logs a ₩9,000 food entry and shows an undo button.',
    },
  },
  {
    id: '2026-12-privacy-apple-login',
    date: '2026-12-02',
    kind: 'changed',
    title: '개인정보처리방침을 고쳤어요',
    body: 'Apple 계정으로 로그인할 때 수집하는 정보를 방침에 적었어요. 수집하는 정보가 새로 늘어난 것은 아니에요.',
    en: {
      title: "We've updated our Privacy Policy",
      body: 'The policy now lists the information collected when you sign in with an Apple account. No new information is being collected.',
    },
  },
  {
    id: '2026-11-recurring-auto-record',
    date: '2026-11-22',
    kind: 'new',
    title: '매달 똑같이 나가는 고정 지출을 자동으로 기록해 드려요',
    body: '월세·보험료·구독처럼 금액이 매달 같은 항목은 이제 직접 적지 않아도 돼요.\n카테고리 설정에서 고정 지출 카테고리를 열고 정기 발생을 켠 뒤 「발생일에 자동으로 기록」을 켜 주세요. 발생일 아침에 내역이 생기고 알림으로 알려 드려요. 누구 지출로 적을지(기록자)도 고를 수 있어요.\n의견 보내기로 요청해 주신 분, 고마워요.',
    image: {
      src: '/announcements/recurring-auto-record.png',
      alt: '카테고리 편집 화면의 정기 발생 설정. 매월 25일 · 예상 금액 800,000원 아래에 「발생일에 자동으로 기록」 스위치와 기록자(나/현우) 선택이 켜져 있다.',
      width: 776,
      height: 1252,
    },
    link: { label: '카테고리 설정 열기', href: '/inner/cashbook/categories' },
    en: {
      title: 'Fixed expenses that are the same every month are now recorded for you',
      body: 'Items with the same amount every month, like rent, insurance or subscriptions, no longer need to be entered by hand.\nOpen a fixed-expense category in category settings, turn on the recurring schedule, then turn on "Record automatically on the date". The entry is created on the morning of the date and you\'ll get a notification. You can also choose who it\'s recorded for.\nThank you to everyone who asked for this through Send feedback.',
      linkLabel: 'Open category settings',
      imageAlt:
        'Recurring schedule settings on the category edit screen. Under "Monthly on the 25th · expected amount ₩800,000", the "Record automatically on the date" switch and the recorded-for choice (Me/Hyunwoo) are on.',
    },
  },
  {
    id: '2026-11-invite-code-input-fix',
    date: '2026-11-16',
    kind: 'fixed',
    title: '초대 코드에 영문을 입력할 수 없던 문제를 고쳤어요',
    body: '초대 코드 입력칸에 숫자 키패드만 떠서, 영문이 섞인 코드를 넣을 수 없었어요.\n이제 영문과 숫자를 모두 입력할 수 있어요. 짝꿍이 코드를 넣지 못해 연결을 미뤄 두셨다면 다시 시도해 주세요.',
    en: {
      title: "Fixed: you couldn't type letters in the invite code",
      body: "The invite code field only showed a number pad, so codes with letters couldn't be entered.\nYou can now type both letters and numbers. If your partner couldn't enter the code and you put off connecting, please try again.",
    },
  },
  {
    id: '2026-11-feedback',
    date: '2026-11-15',
    kind: 'new',
    title: '앱 안에서 의견을 보낼 수 있어요',
    body: '불편한 점이나 바라는 점이 있으면 설정 → 의견 보내기로 알려 주세요.\n스크린샷도 한 장 함께 보낼 수 있어요.',
    link: { label: '의견 보내러 가기', href: '/settings/feedback' },
    en: {
      title: 'You can now send feedback from inside the app',
      body: "If something bothers you or there's something you'd like to see, let us know in Settings → Send feedback.\nYou can attach one screenshot too.",
      linkLabel: 'Send feedback',
    },
  },
  {
    id: '2026-11-couple-link-fix',
    date: '2026-11-15',
    kind: 'fixed',
    title: '짝꿍 연결이 풀리던 문제를 고쳤어요',
    body: '다시 로그인했을 때 짝꿍과의 연결이 끊긴 것처럼 보이던 문제가 있었어요. 불편을 드려 죄송해요.\n아직 연결이 풀려 있다면 의견 보내기로 알려 주세요.',
    en: {
      title: 'Fixed: your partner connection appeared to drop',
      body: "After signing in again, it could look like you were no longer connected to your partner. Sorry for the trouble.\nIf you're still disconnected, please let us know through Send feedback.",
    },
  },
];
