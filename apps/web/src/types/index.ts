import type { Timestamp } from 'firebase/firestore';
import type { CurrencyCode, MonthStart } from '@uandi/cashbook-core';
import type { Locale } from '@/lib/locale';

// ── 가계부 관련 타입: @uandi/cashbook-core에서 re-export ──
export type {
  CashbookEntry,
  NewCashbookEntry,
  EntrySplitPart,
  CashbookEntryType,
  EntryCategorySource,
  CashbookCategory,
  CategoryGroup,
  CategorySubGroup,
  RecurringSchedule,
  RecurringScheduleKind,
  CashbookPrediction,
  PredictionStatus,
  PredictionSource,
} from '@uandi/cashbook-core';

// ── 앱 전용 타입 ──

export type User = {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  coupleId: string | null;
  createdAt: Timestamp;
  /** 앱을 연 플랫폼별 마지막 사용 시각(어드민 사용자 현황용, 기기·플랫폼별 하루 1회 갱신). 구버전 문서엔 없다 */
  clientPlatforms?: Partial<Record<FcmTokenPlatform, Timestamp>>;
  /**
   * 설정에서 고른 표시 언어('ko' | 'en'). 서버(AI 라우트·Cloud Functions 푸시)가 읽는 단일 소스.
   * 없으면 쿠키/Accept-Language 로 정한다(docs/10-i18n.md). 구버전 문서엔 없다
   */
  locale?: Locale;
  /** 마지막으로 본 공지 id(docs/pages/09-announcements.md). 없으면 아직 본 적 없음 */
  lastSeenAnnouncementId?: string;
  /** 이용 기록(GA) 보내기에 대한 답(docs/09-analytics.md 「동의」). 없으면 아직 묻지 않음 = 보내지 않음 */
  analyticsConsent?: { granted: boolean; updatedAt: Timestamp };
};

export type Couple = {
  id: string;
  memberUids: string[]; // 생성 시 1명, 커플 연결 완료 후 2명
  /** 현재 유효한 초대 코드(inviteCodes/{code}). 만료·재발급 시 갱신. 구버전 문서엔 없다 */
  inviteCode?: string;
  /** 가계부 통화(docs/11-multi-currency.md). 없으면 KRW. 금액은 이 통화의 최소 단위 정수로 저장한다 */
  currency?: CurrencyCode;
  /** 한 달 시작일(docs/pages/inner/cashbook-month-start-day.md). 없으면 매월 1일, 보정 없음 */
  monthStart?: MonthStart;
  createdAt: Timestamp;
};

// 초대 코드 인덱스 (couples/ 격리 예외 — 최상위 컬렉션)
// 저장 경로: inviteCodes/{code}
// - code는 문서 id 자체 (6자리 대문자 영숫자)
// - createdBy의 자기 자신 합류 불가
// - consumedBy != null이면 합류 완료(만석)
export type InviteCode = {
  code: string;
  coupleId: string;
  createdBy: string;
  /** 생성자 표시 이름(비정규화). 합류 전 상대는 users/*를 읽을 수 없어 여기서 보여준다 */
  createdByName?: string;
  expiresAt: Timestamp;
  consumedBy: string | null;
  createdAt: Timestamp;
};

export type AnnualPlan = {
  id: string;
  coupleId: string;
  year: number;
  createdBy: string;
  updatedAt: Timestamp;
  createdAt: Timestamp;
  /** 미완 위저드의 마지막 단계 쿼리(예: `?step=income&catIdx=1&phase=avg&mode=quick`). 완료 시 null */
  wizardLastStep?: string | null;
  wizardMode?: 'quick' | 'full' | null;
};

export type AnnualPlanItem = {
  id: string;
  planId: string;
  coupleId: string;
  categoryId: string;
  group: import('@uandi/cashbook-core').CategoryGroup;
  subGroup: import('@uandi/cashbook-core').CategorySubGroup;
  /** 길이 12 (1월=index 0). Source of truth. */
  monthlyAmounts: number[];
  inputMode: 'regular' | 'irregular';
  /** regular 모드의 단일 월 평균 (재진입 시 UI 복원용) */
  baseMonthlyAmount: number | null;
  /** = sum(monthlyAmounts), write 시 동기화 */
  annualAmount: number;
  ownerUid: string | null;
  updatedAt: Timestamp;
};

export type AnnualPlanRevision = {
  id: string;
  planId: string;
  coupleId: string;
  source: 'wizard_initial' | 'wizard_redo' | 'bulk_edit';
  createdBy: string;
  createdAt: Timestamp;
  /** itemId → number[12] 풀 스냅샷 */
  before: Record<string, number[]>;
  after: Record<string, number[]>;
  totals: {
    before: { income: number; expense: number };
    after: { income: number; expense: number };
  };
};

// 월별 예산 스냅샷 (연간 계획에서 on-the-fly 산출)
export type MonthlyBudget = {
  id: string;
  coupleId: string;
  planId: string;
  year: number;
  month: number; // 1~12
  items: MonthlyBudgetItem[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type MonthlyBudgetItem = {
  categoryId: string;
  group: import('@uandi/cashbook-core').CategoryGroup;
  subGroup: import('@uandi/cashbook-core').CategorySubGroup;
  budgetAmount: number;
  ownerUid: string | null;
};

// FCM 푸시 토큰 (다중 디바이스 지원)
export type FcmTokenPlatform = 'web' | 'android' | 'ios';

export type FcmToken = {
  id: string; // 토큰 자체의 SHA 해시 또는 토큰 prefix를 id로 사용
  userId: string;
  token: string; // FCM registration token
  userAgent: string;
  platform?: FcmTokenPlatform;
  createdAt: Timestamp;
  lastUsedAt: Timestamp;
};

// 알림 설정
export type NotificationSettings = {
  coupleId: string;
  userId: string;
  /**
   * @deprecated 화면·저장만 있고 발송 구현이 없던 설정. 2026-12 화면에서 제거했다.
   * 기존 유저 문서에만 남아 있고 더 이상 읽거나 쓰지 않는다(docs/pages/inner/cashbook-engagement-push.md).
   */
  recordReminder?: {
    enabled: boolean;
    time: string; // "21:00" (HH:mm)
    days: number[]; // [1, 2, 3, 4, 5] (1=월, 7=일)
  };
  // 미입력 리마인더(마지막 기록 후 3·7일째 저녁) on/off. 미지정 시 true 취급.
  inactivityReminder?: {
    enabled: boolean;
  };
  // 일요일 저녁 주간 요약 푸시 on/off. 미지정 시 true 취급.
  weeklySummary?: {
    enabled: boolean;
  };
  budgetWarning: {
    enabled: boolean;
    // 본인 지출로 인해 발생한 예산 경고를 in-app toast로 띄울지 여부. 미지정 시 true 취급.
    selfAlertInApp?: boolean;
  };
  // 고정 지출·수입 정기 알림 on/off. 미지정 시 true 취급(기존 유저 호환).
  recurringTransaction?: {
    enabled: boolean;
  };
  // 파트너의 가계부 입력 요청("콕 찌르기") 알림 on/off. 미지정 시 true 취급(기존 유저 호환).
  recordRequest?: {
    enabled: boolean;
  };
  // 어드민 공지 푸시 수신 on/off. 미지정 시 true 취급(docs/pages/10-announcement-push.md).
  announcement?: {
    enabled: boolean;
  };
  updatedAt: Timestamp;
};

// 가계부 입력 요청 "콕 찌르기" (docs/pages/inner/cashbook-nudge.md)
export type NudgeType = 'record-request';
export type NudgeStatus = 'pending' | 'seen' | 'done' | 'dismissed';

export type Nudge = {
  id: string;
  coupleId: string;
  fromUid: string; // 보낸 사람
  toUid: string; // 받는 사람 (파트너)
  type: NudgeType;
  message: string; // 프리셋 or 커스텀 (빈 문자열 허용)
  status: NudgeStatus;
  createdAt: Timestamp;
  respondedAt: Timestamp | null;
};

// ── 커플 접속 상태 + 서로를 위한 한마디 ──
// 저장 경로: couples/{coupleId}/meta/presence (단일 문서 — uid를 키로 각 멤버 상태 보관)
// - lastSeen: 화면이 보이는 동안 하트비트로 갱신. now - lastSeen < 임계값이면 "접속 중".
//   (Firestore엔 RTDB의 onDisconnect가 없어 오프라인은 staleness로 추론한다.)
// - message: 상대방 대시보드 커플 카드에 뜨는 한마디(최대 30자). 없으면 null.
export type CouplePresenceEntry = {
  lastSeen: Timestamp | null;
  message: string | null;
  messageUpdatedAt: Timestamp | null;
};

// uid → 멤버 상태. 두 멤버 상태를 한 문서에 모아 카드가 onSnapshot 1개로 구독한다.
export type CouplePresenceDoc = Record<string, CouplePresenceEntry>;

// 가계부 디스플레이 설정 (유저 개인)
export type CashbookDisplaySettings = {
  userId: string;
  backgroundImageUrl: string | null;
  updatedAt: Timestamp;
};

// ── 현금흐름 캘린더 설정 (커플 공동) ──
// 저장 경로: couples/{coupleId}/meta/cashflow (단일 문서 — 결정적 ID로 전체 스캔 회피)
// 결제일 목록 + 최초 현금(기준일 포함)을 한 문서에 보관한다.

export type CashflowPaydayType = 'card' | 'loan' | 'rent' | 'custom';

export type CashflowPayday = {
  id: string; // crypto.randomUUID()
  /**
   * 큰 지출이 빠지는 '지출 이벤트' 이름 (예: 월세, 관리비, 대출이자, 카드값).
   * 결제 수단(카드 이름)이 아니라 '무슨 돈이 빠지는 날'을 가리킨다.
   */
  label: string;
  /** 내부 호환용(아이콘/분류). UI에서는 더 이상 노출하지 않는다. */
  type?: CashflowPaydayType;
  dayOfMonth: number; // 1~31 (해당 월에 없는 날이면 말일로 clamp)
};

export type CashflowSettings = {
  coupleId: string;
  /** @deprecated 레거시 시작 잔액 — initialDate 시작 시점의 현금(합계). balanceAnchor가 없을 때만 읽는다. */
  initialCash: number;
  /**
   * 사람별 최초 현금(uid→금액). 각자 예상 잔액 계산의 출발점.
   * 없으면(레거시 문서) initialCash를 멤버 수로 균등 분배해 사용한다.
   * 합계 = Σ initialCashByUid = initialCash 를 항상 유지한다.
   */
  /** @deprecated 사람별 시작 잔액. 더 읽지 않는다(커플 합계 하나만 쓴다). */
  initialCashByUid?: Record<string, number>;
  /**
   * 최초 현금 기준일. 이 날부터 오늘까지 가계부에 기록된 실제 거래를 더해 오늘 잔액을 구한다.
   * 한 번 설정하면 유지되며, 거래가 쌓이면 자동으로 오늘 잔액이 맞춰진다.
   */
  initialDate?: Timestamp;
  /** @deprecated 레거시(오늘 기준 현금). 마이그레이션 시 initialCash로 승계하고 더는 쓰지 않는다. */
  currentCash?: number;
  /** @deprecated 수동 결제일(레거시). 더 읽지 않는다. */
  paydays?: CashflowPayday[];
  /** @deprecated 변동지출은 예산 기반으로 계산한다. 레거시 저장 문서 호환용으로만 잔존. */
  variableMode?: 1 | 3 | 6;
  /**
   * 잔액 기준점(docs/pages/inner/cashbook-forecast.md). 기준일 끝(그날 적은 내역까지 반영)의 커플 합계 잔액.
   * 없으면 initialCash/initialDate(레거시)를 `resolveBalanceAnchor`가 변환해 읽는다.
   */
  balanceAnchor?: {
    amount: number;
    /** 기준일 00:00 */
    date: Timestamp;
    updatedBy: string;
    updatedAt: Timestamp;
  };
  updatedAt: Timestamp;
};

// ── 재테크 자산 배분 목표 비율 (개인 소유) ──
// 저장 경로: couples/{coupleId}/sideHustles/{uid}/config/assetAllocation
// 본인만 읽기/쓰기 (재테크 sideHustles 규칙 그대로 적용). 모든 값의 합은 100이어야 한다.
export type AssetAllocationRatio = {
  uid: string;
  coupleId: string;
  savings: number; // 예적금 % (0~100 정수)
  stocks: number; // 주식 % (0~100 정수)
  realEstate: number; // 부동산 % (0~100 정수)
  crypto: number; // 코인 % (0~100 정수)
  forex: number; // 외환 % (0~100 정수)
  updatedAt: Timestamp;
};

// 자산 배분 비율 입력값 (합계 100 강제 전, UI/서비스 공용)
export type AssetAllocationInput = Pick<
  AssetAllocationRatio,
  'savings' | 'stocks' | 'realEstate' | 'crypto' | 'forex'
>;

export const DEFAULT_ASSET_ALLOCATION: AssetAllocationInput = {
  savings: 30,
  stocks: 30,
  realEstate: 25,
  crypto: 5,
  forex: 10,
};

// ── 커뮤니티 (전역 공유 공간 — couples/ 격리 예외) ──
// 자세히는 docs/pages/community/community-feed.md, docs/08-spaces.md 참고.

export type CommunityPostType = 'user' | 'scraped';
export type CommunityPostStatus = 'published' | 'pending' | 'hidden';

export type CommunityPostAuthor = {
  uid: string;
  coupleId: string | null;
  displayName: string; // 작성 시점 프로필명 스냅샷
  photoURL: string | null;
};

export type CommunityPostSource = {
  siteName: string;
  url: string; // 원문 링크(링크아웃 대상)
  ogImageUrl: string | null; // OG 이미지 URL — 우리 서버에 복제하지 않음
  originPublishedAt: Timestamp | null;
  sourceId: string; // 정규화 URL의 해시 — 중복 수집 방지 키
};

export type CommunityPost = {
  id: string;
  type: CommunityPostType;
  status: CommunityPostStatus;

  // 공통 표시
  title: string; // user: 빈 문자열 허용 / scraped: 원문 제목
  body: string; // user: 본문 / scraped: 짧은 발췌 또는 ''
  createdAt: Timestamp;
  publishedAt: Timestamp | null; // 노출 시각(정렬 키). pending이면 null
  editedAt?: Timestamp | null; // 본인 수정 시각. 없거나 null이면 미수정('수정됨' 마커 판정)
  reportCount: number; // 트리거로 갱신 (Phase 4)

  // type === 'user' 전용
  author?: CommunityPostAuthor;
  imageUrl?: string | null;

  // type === 'scraped' 전용
  source?: CommunityPostSource;
};

// ── 커뮤니티 크롤 소스 (전역 — 어드민 관리, Admin SDK/서버만 write) ──
// 저장 경로: communitySources/{sourceId}
// 크롤러(스케줄/수동)가 enabled==true인 소스의 RSS/Atom 피드만 수집한다.
// 법적 가드레일: 피드의 메타데이터(제목·링크·발췌·OG이미지 URL)만 저장, 원문/이미지 복제 금지.
export type CommunitySource = {
  id: string;
  siteName: string; // 출처 표시명 (scraped 카드 source.siteName으로 사용)
  feedUrl: string; // RSS/Atom 피드 URL
  enabled: boolean; // false면 크롤 스킵
  createdAt: Timestamp;
  lastCrawledAt: Timestamp | null; // 마지막 수집 시각 (운영 가시성)
  lastError: string | null; // 마지막 크롤 에러 메시지 (운영 가시성)
};

// ── 의견 보내기 (전역 운영 데이터 — 클라이언트는 create만, 조회·상태 변경은 어드민 API) ──
// 저장 경로: feedback/{feedbackId}  (docs/pages/07-feedback.md)
export type FeedbackType = 'bug' | 'idea' | 'other';
export type FeedbackStatus = 'new' | 'checked' | 'resolved';

export type FeedbackContext = {
  platform: 'web' | 'android' | 'ios';
  userAgent: string;
  appVersion: string | null;
  previousPath: string | null;
  viewport: string;
};

export type Feedback = {
  id: string;
  uid: string;
  coupleId: string | null;
  type: FeedbackType;
  content: string; // 10~2000자
  contactEmail: string | null;
  /** Storage 경로 feedback/{uid}/{feedbackId}-{n}.{ext}. 최대 10장, 없으면 빈 배열. */
  screenshotPaths: string[];
  /** 1장만 받던 시절(~2026-12)의 문서에만 있다. 읽을 때 `feedbackScreenshotPaths`로 합친다. */
  screenshotPath?: string | null;
  context: FeedbackContext;
  status: FeedbackStatus; // 생성 시 항상 'new'
  createdAt: Timestamp;
  statusUpdatedAt: Timestamp | null;
};
