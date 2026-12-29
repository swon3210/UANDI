import type { CashbookCategoryErrorCode } from '@uandi/cashbook-core';
import type { CashbookDestination } from '@/lib/cashbook-routes';
import type {
  CashbookEntryType,
  CategoryGroup,
  CategorySubGroup,
  RecurringSchedule,
} from '@/types';
import type { ResolvedEntryChanges } from '@/lib/assistant/entry-edit';
import type { CategoryDraft } from '@/utils/cashbook-category-draft';
import type { ParsedEntryCardData } from '../ParsedEntryCard';
import type { SplitReceipt } from '@/utils/split-entry';

/**
 * 말랑이 대화의 상태 모델 (docs/pages/inner/cashbook-assistant.md 「상태 모델」).
 *
 * 지금은 앱을 켜 둔 동안만 메모리에 둔다. 다음 단계에서 세션 단위 저장을 붙일 수 있게
 * 메시지·카드는 직렬화할 수 있는 값만 담는다 — 함수, File, 이미지 원본은 넣지 않는다.
 */

/** 말랑이 표정. `MallangAvatar`가 이모티콘으로 바꾼다. */
export type MallangMood = 'hello' | 'thinking' | 'ok' | 'sorry' | 'congrats' | 'curious';

/** 보낸 첨부의 기록. 원본은 전송에만 쓰고 여기에는 이름·종류만 남긴다. */
export type ChatAttachment = {
  id: string;
  kind: 'image' | 'pdf';
  name: string;
  /** PDF 쪽수 */
  pageCount?: number;
};

/** 확인 카드의 상태. pending → running → done, 또는 dismissed(취소) / failed(다시 시도 가능) */
export type ProposalStatus = 'pending' | 'running' | 'done' | 'dismissed' | 'failed';

/** 파일에서 읽은 내역의 종류 */
export type FileKind = 'card' | 'account' | 'unknown';

// ── 카드 ──

export type SavedEntry = {
  id: string;
  type: CashbookEntryType;
  amount: number;
  category: string;
  description: string;
  /** YYYY-MM-DD */
  date: string;
};

/** 직접 쓴 내역을 바로 저장한 결과 */
export type SavedEntriesCardData = {
  kind: 'savedEntries';
  id: string;
  entries: SavedEntry[];
  status: 'saved' | 'undoing' | 'undone';
};

/** 저장 전에 확인이 필요한 내역(파일에서 읽었거나 중복·송금·낮은 신뢰도) */
export type EntryProposalCardData = {
  kind: 'entryProposal';
  id: string;
  entries: ParsedEntryCardData[];
  /** 파일에서 읽었으면 그 종류, 직접 쓴 내역이면 null */
  fileKind: FileKind | null;
  /** 읽지 못한 첨부 수 / 첨부 전체 수 */
  failedCount?: number;
  totalCount?: number;
  /** 따로 올린 나눌 영수증 중 아직 어느 내역에도 쓰지 않은 것(사용자가 고른다) */
  pendingReceipt?: SplitReceipt;
  /** 나눌 영수증을 올렸지만 품목을 읽지 못했다 */
  receiptUnread?: boolean;
  status: ProposalStatus;
  /** done일 때 실제로 저장한 건수 */
  savedCount?: number;
};

/** 내역 수정·삭제 확인 카드의 한 줄. 찾은 내역의 지금 값과 고를지 여부 */
export type EntryEditRow = SavedEntry & { selected: boolean };

/** 말랑이가 찾을 조건으로 찾은 내역을 고치거나 지우기 전에 확인받는 카드 */
export type EntryEditProposalCardData = {
  kind: 'entryEditProposal';
  id: string;
  operation: 'update' | 'delete';
  /** 바꿀 값(update일 때). 카테고리는 목록에서 찾은 이름 */
  changes?: ResolvedEntryChanges;
  entries: EntryEditRow[];
  /** 조건에 맞은 전체 건수. 카드에는 앞에서부터 상한까지만 담는다 */
  matchedCount: number;
  /** 찾은 기간(YYYY-MM-DD, 양 끝 포함) */
  range: { start: string; end: string };
  status: ProposalStatus;
  /** done일 때 실제로 고치거나 지운 건수 */
  doneCount?: number;
};

export type NavigationCardData = {
  kind: 'navigation';
  id: string;
  destination: CashbookDestination;
  /**
   * - 없음: 화면을 열어 달라는 말에 바로 이동하고 대화에 남는 카드(NavigationCard)
   * - details: 데이터로 답한 뒤 붙는 "자세히 보기" 링크(DetailsLink). 누르기 전에는 이동하지 않는다
   */
  variant?: 'details';
  /** 작성자 조건(나/짝꿍)을 브라우저가 찾은 uid. 링크를 열 때 내역 화면의 작성자 필터로 넘긴다 */
  creatorUid?: string;
  /** 작성자 조건을 조건 줄에 보여 줄 이름("나" 또는 짝꿍 이름) */
  authorName?: string;
};

/** 말랑이가 읽고 답한 내역 목록의 한 줄(읽기 전용). 금액은 커플 통화의 최소 단위 */
export type EntryListRow = {
  type: CashbookEntryType;
  amount: number;
  category: string;
  description: string;
  /** YYYY-MM-DD */
  date: string;
  /** 누가 적었는지(나 / 짝꿍 이름). 커플 멤버를 모르면 없다 */
  authorName?: string;
};

/** 내역을 묻는 말에 답할 때 답 아래에 붙는 목록 */
export type EntryListCardData = {
  kind: 'entryList';
  id: string;
  entries: EntryListRow[];
  /** 조건에 맞은 전체 건수 */
  matchedCount: number;
};

/** 짝꿍에게 콕 찌르기(가계부 입력 요청)를 보내기 전에 확인받는 카드 */
export type NudgeProposalCardData = {
  kind: 'nudgeProposal';
  id: string;
  partnerUid: string;
  partnerName?: string;
  message: string;
  /** 카드를 띄울 때 남아 있던 쿨다운(분). 0이면 바로 보낼 수 있다 */
  cooldownMinutes: number;
  status: ProposalStatus;
};

export type CategoryChangeField =
  | 'name'
  | 'description'
  | 'icon'
  | 'color'
  | 'examples'
  | 'subGroup';

export type CategoryFieldChange = {
  field: CategoryChangeField;
  before: string;
  after: string;
};

/** 카테고리 수정으로 바꾸는 값 (바뀌는 것만) */
export type CategoryProposalUpdate = {
  name?: string;
  description?: string;
  icon?: string;
  examples?: string[];
  subGroup?: CategorySubGroup;
  /** 정기 발생을 둘 수 없는 구분으로 옮길 때 끈다 */
  recurrence?: null;
};

export type CategoryProposalCardData = {
  kind: 'categoryProposal';
  id: string;
  mode: 'add' | 'update' | 'delete';
  /** 수정·삭제할 카테고리 id (mode가 update·delete일 때) */
  categoryId?: string;
  /** 추가할 카테고리의 초안 (mode가 add일 때). 확정하면 이 값으로 만든다 */
  draft?: CategoryDraft;
  /** 수정할 값 (mode가 update일 때) */
  update?: CategoryProposalUpdate;
  /** 추가할 이름, 또는 수정 대상의 지금 이름 */
  name: string;
  icon: string;
  color: string;
  group: CategoryGroup;
  subGroup: CategorySubGroup;
  /** 하위 카테고리면 부모 이름 */
  parentName: string | null;
  /** 수정일 때 바뀌는 항목 */
  changes: CategoryFieldChange[];
  /** 함께 지워지거나(삭제) 함께 구분이 바뀌는(수정) 하위 카테고리 이름 */
  childNames?: string[];
  /** 구분을 옮기면서 정해 둔 정기 발생이 꺼지는지 */
  clearsRecurrence?: boolean;
  /** 삭제일 때 이 카테고리로 적힌 내역 수(내역은 남는다) */
  usedCount?: number;
  status: ProposalStatus;
  /** failed일 때의 사유. 규칙 위반이 아니면 없다 */
  errorCode?: CashbookCategoryErrorCode;
};

export type AiSettingSection = 'analyzeSpending' | 'parseEntries';
export type AiSettingOptionField = 'enabled' | 'tone' | 'focus' | 'length';

export type AiSettingChange =
  | { kind: 'addCategoryRule' | 'removeCategoryRule'; match: string; category: string }
  | { kind: 'addTransferKeyword' | 'removeTransferKeyword'; keyword: string }
  | {
      kind: 'setOption';
      section: AiSettingSection;
      field: AiSettingOptionField;
      /** 옵션 값 그대로(예: 'friendly'). enabled는 'true' / 'false' */
      before: string;
      after: string;
    };

export type AiSettingsProposalCardData = {
  kind: 'aiSettingsProposal';
  id: string;
  changes: AiSettingChange[];
  status: ProposalStatus;
};

export type BudgetAmount = { kind: 'monthly' | 'annual'; value: number };

export type BudgetProposalCardData = {
  kind: 'budgetProposal';
  id: string;
  /** set: 금액을 정한다(없으면 set) / delete: 예산을 없앤다(amount는 쓰지 않는다) */
  mode?: 'set' | 'delete';
  categoryId: string;
  categoryName: string;
  icon: string;
  color: string;
  year: number;
  amount: BudgetAmount;
  /** 지금 정해져 있는 월 평균 예산. 없으면 null */
  previousMonthly: number | null;
  /** 예산을 하나씩 정하는 중일 때의 진행 상황 */
  progress?: { done: number; total: number };
  status: ProposalStatus;
};

/** 자동 기록 작성자를 보여 주려고 담는 커플 멤버(나·짝꿍) */
export type RecurrenceMember = { uid: string; isMe: boolean; name?: string };

/** 고정 지출·정기 수입의 정기 발생을 등록·수정(set)하거나 끄기(remove) 전에 확인받는 카드 */
export type RecurrenceProposalCardData = {
  kind: 'recurrenceProposal';
  id: string;
  mode: 'set' | 'remove';
  /** 이미 있는 카테고리의 id. 새로 만들 때는 없다 */
  categoryId?: string;
  /** 카테고리가 없어 같은 카드에서 만들 때의 초안 */
  newCategory?: CategoryDraft;
  /** 고정 지출(정기 수입)로 옮기는 경우 옮기기 전 구분 */
  moveFrom?: CategorySubGroup;
  name: string;
  icon: string;
  color: string;
  group: CategoryGroup;
  /** 확정한 뒤의 구분 */
  subGroup: CategorySubGroup;
  /** 지금의 정기 발생. 없으면 null */
  before: RecurringSchedule | null;
  /** 저장할 정기 발생 */
  after: RecurringSchedule;
  members: RecurrenceMember[];
  status: ProposalStatus;
  errorCode?: CashbookCategoryErrorCode;
};

/** 확인 카드에 담는 예측 요약(반영 전 또는 후). 날짜는 YYYY-MM-DD, 금액은 최소 단위 */
export type ForecastSnapshot = {
  /** balance: 잔액 / delta: 잔액이 없어 오늘부터 늘고 준 양 */
  mode: 'balance' | 'delta';
  /** 일별 잔액(오늘 ~ 기간 끝, 하루 하나) */
  series: number[];
  /** series[0]의 날짜 */
  startDate: string;
  end: { date: string; balance: number };
  lowest: { date: string; balance: number };
};

/** 확인 카드에 보여 줄 계획 한 줄 */
export type ForecastProposalPlan = {
  name: string;
  type: CashbookEntryType;
  amount: number;
  /** YYYY-MM-DD */
  date: string;
  category: string;
  icon?: string;
  color?: string;
};

export type ForecastProposalMode = 'addPlan' | 'updatePlan' | 'removePlan' | 'balance';

/** 앞으로의 돈 — 계획 넣기·바꾸기·지우기, 실제 잔액 저장 전에 반영 전/후를 보여 주고 확인받는 카드 */
export type ForecastProposalCardData = {
  kind: 'forecastProposal';
  id: string;
  mode: ForecastProposalMode;
  /** 바꾸거나 지울 계획(예측 문서) id */
  predictionId?: string;
  /** 넣을 계획 / 바꾼 뒤의 계획 / 지울 계획 */
  plan?: ForecastProposalPlan;
  /** 바꾸기 전의 계획 */
  previousPlan?: ForecastProposalPlan;
  /** 실제 잔액 저장: 새 잔액과 지금 잔액(처음이면 null) */
  balance?: { amount: number; previous: number | null };
  before: ForecastSnapshot;
  after: ForecastSnapshot;
  /** 계획 날짜(전·후 중 하나라도)가 그래프 기간 뒤 */
  outOfRange?: boolean;
  status: ProposalStatus;
};

export type AssistantCard =
  | SavedEntriesCardData
  | EntryProposalCardData
  | EntryEditProposalCardData
  | NavigationCardData
  | CategoryProposalCardData
  | AiSettingsProposalCardData
  | BudgetProposalCardData
  | RecurrenceProposalCardData
  | EntryListCardData
  | NudgeProposalCardData
  | ForecastProposalCardData;

/** 카드에서 올라오는 동작. 실행은 페이지가 한다. */
export type AssistantCardAction =
  | { type: 'confirm' }
  | { type: 'cancel' }
  | { type: 'undo' }
  | { type: 'go' }
  | { type: 'toggleEntry'; index: number; selected: boolean }
  | { type: 'editEntry'; index: number }
  /** 나눠진 내역의 조각 줄을 눌렀다(나누기 시트를 연다) */
  | { type: 'editSplit'; index: number }
  /** 따로 올린 영수증을 이 내역에 쓴다 / 쓰지 않는다 */
  | { type: 'applyReceipt'; index: number }
  | { type: 'dismissReceipt' };

// ── 메시지 ──

export type AssistantNoticeVariant = 'rateLimited' | 'failed';

/** attachStatement: 내역을 올려 보라고 권한다 / attachGuide: 올리는 방법을 알려 준다 */
export type AssistantHint = 'attachStatement' | 'attachGuide';

export type AssistantUserMessage = {
  id: string;
  role: 'user';
  text: string;
  attachments: ChatAttachment[];
};

/**
 * 첨부를 읽는 진행 상황. 전체 `total`장(쪽) 중 `done`장을 읽었다.
 * PDF가 섞여 있으면 쪽(`page`)으로, 사진뿐이면 장(`photo`)으로 센다.
 */
export type ReadingProgress = {
  done: number;
  total: number;
  unit: 'photo' | 'page';
};

/**
 * 답이 오기 전에 먼저 띄워 두는 카드(보낸 즉시 자리 잡기). 글만 보고 짐작한 것이라 실제 답과 다를 수 있다.
 * - writing: 글로 적은 내역을 적는 중 — `rows`줄을 뼈대로 그린다
 * - reading: 첨부를 읽는 중 — 진행 상황(`progress`)을 함께 보여 준다
 */
export type PendingCard = { kind: 'writing'; rows: number } | { kind: 'reading' };

export type AssistantReplyMessage = {
  id: string;
  role: 'assistant';
  text: string;
  /** thinking: 아직 글자가 없다 / streaming: 글자가 흘러나오는 중 / done: 끝 */
  state: 'thinking' | 'streaming' | 'done';
  mood: MallangMood;
  /** refusal: 악의적인 요청으로 판단해 처리하지 않았다 */
  tone: 'default' | 'refusal';
  cards: AssistantCard[];
  notice?: AssistantNoticeVariant;
  /** 이 답 아래에 붙이는 안내 */
  hint?: AssistantHint;
  /** 첨부를 읽는 턴에서, 답을 기다리는 동안 보여 줄 진행 상황 */
  progress?: ReadingProgress;
  /** 답을 기다리는 동안 먼저 띄워 두는 카드 */
  pending?: PendingCard;
};

export type AssistantMessage = AssistantUserMessage | AssistantReplyMessage;

/** 대화 한 묶음. 지금은 하나만 쓰고, 다음 단계에서 여러 개로 늘린다. */
export type AssistantSession = {
  id: string;
  startedAt: number;
  messages: AssistantMessage[];
};

export type SuggestionKey =
  | 'addEntry'
  /** 사진·캡처로 내역 남기기 — 영수증처럼 카드·계좌 내역이 아닌 사진. attachFile과 같은 파일 선택을 연다 */
  | 'attachPhoto'
  | 'attachFile'
  | 'viewThisMonth'
  | 'setBudget'
  /** 내역 올리는 방법 보기 — 칩이 아니라 인사 아래의 링크와 올리기 안내의 버튼에서 온다 */
  | 'howToAttach';
