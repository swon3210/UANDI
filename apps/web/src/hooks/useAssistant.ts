'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { Timestamp } from 'firebase/firestore';
import { useAtomValue, useStore } from 'jotai';
import { toast } from 'sonner';
import { CashbookCategoryError } from '@uandi/cashbook-core';
import { MAX_CATEGORY_RULES } from '@uandi/ui';
import type {
  AssistantCard,
  AssistantCardAction,
  AssistantReplyMessage,
  BudgetProposalCardData,
  CategoryProposalCardData,
  ChatAttachment,
  EntryEditProposalCardData,
  EntryProposalCardData,
  ForecastProposalCardData,
  ProposalStatus,
  ReadingProgress,
  NudgeProposalCardData,
  RecurrenceMember,
  RecurrenceProposalCardData,
  SavedEntriesCardData,
} from '@/components/cashbook/assistant/assistant-types';
import { COLOR_PRESETS, recurrenceSubGroupFor } from '@/constants/default-categories';
import { AI_PREFERENCES_QUERY_KEY } from '@/hooks/useAiPreferences';
import { ANNUAL_PLAN_ITEMS_QUERY_KEY, ANNUAL_PLAN_QUERY_KEY } from '@/hooks/useAnnualPlan';
import { CASHBOOK_ENTRIES_QUERY_KEY, useResolveCategoryHints } from '@/hooks/useCashbook';
import {
  CASHBOOK_CATEGORIES_QUERY_KEY,
  followRenameInAiPreferences,
} from '@/hooks/useCashbookCategories';
import { COUPLE_MEMBERS_QUERY_KEY, getCoupleMembers } from '@/hooks/useCoupleMembers';
import { MONTHLY_BUDGET_QUERY_KEY } from '@/hooks/useMonthlyBudget';
import { NUDGE_LATEST_QUERY_KEY } from '@/hooks/useSendNudge';
import { FALLBACK_CATEGORY_ICON } from '@/lib/ai/parse-entries-core';
import { trackEntriesAdded, trackFeature } from '@/lib/analytics';
import { isAttachGuideJustShown, shouldHintAttach } from '@/lib/assistant/attach-hint';
import {
  changesForEntry,
  ENTRY_EDIT_MAX_ROWS,
  entryEditRange,
  matchEntriesForEdit,
  type EditableEntry,
  type ResolvedEntryChanges,
} from '@/lib/assistant/entry-edit';
import { messagesBeforeTurn, toAssistantHistory } from '@/lib/assistant/history';
import { guessPendingCard } from '@/lib/assistant/pending-card';
import {
  applyAiSettingChanges,
  budgetProgress,
  budgetTargets,
  currentMonthlyBudget,
  findCategoryByName,
  nextBudgetCategory,
  planAiSettingChanges,
  categoryMoveBlock,
  planCategoryUpdate,
  toAssistantCategories,
} from '@/lib/assistant/plan';
import { assistantActionSchema, type AssistantAction } from '@/lib/assistant/protocol';
import {
  disableRecurrence,
  isSameRecurrence,
  planRecurrence,
  recurrencePlacement,
  type RecurrencePlanError,
} from '@/lib/assistant/recurrence-plan';
import { enqueueTurn } from '@/lib/assistant/turn-queue';
import { CASHBOOK_ROUTES, hrefForDestination } from '@/lib/cashbook-routes';
import { AI_RATE_LIMITED } from '@/services/ai';
import { fetchAiPreferences, saveAiPreferences } from '@/services/ai-preferences';
import {
  deletePlanItem,
  getAnnualPlan,
  getPlanItems,
  setCategoryBudget,
} from '@/services/annual-plan';
import { streamAssistantTurn } from '@/services/assistant';
import {
  applyReceiptToEntry,
  applySplitChange,
  assignReceipt,
  expandSplitEntry,
  keptAfterEdit,
  withSplitProposal,
  type EntrySplitProposal,
} from '@/utils/split-entry';
import {
  addEntryDrafts,
  countEntriesByCategory,
  deleteEntry,
  findEntryDuplicates,
  getEntriesInRange,
  updateEntry,
} from '@/services/cashbook';
import { getLatestNudgeForPartner, nudgeCooldownRemainingMs, sendNudge } from '@/services/nudge';
import { setBalanceAnchor } from '@/services/cashflow-settings';
import { loadForecastRaw } from '@/services/forecast-raw';
import { addPrediction, deletePrediction, updatePrediction } from '@/services/predictions';
import { CASHFLOW_SETTINGS_QUERY_KEY } from '@/hooks/useCashflowSettings';
import { PREDICTIONS_QUERY_KEY } from '@/hooks/usePredictions';
import { useRecurrenceLabels } from '@/i18n/cashbook-labels';
import {
  applyPlanChanges,
  isSamePlan,
  matchPlans,
  resolvePlanCategory,
  toForecastSnapshot,
  toInputPlan,
} from '@/lib/assistant/forecast-plan';
import type { Forecast } from '@/utils/forecast';
import { assembleForecast } from '@/utils/forecast-assemble';
import { dateFormat } from '@/utils/date';
import type { EntryDraft } from '@/utils/cashbook-entry-draft';
import {
  addCategory,
  deleteCategory,
  getCategories,
  updateCategory,
} from '@/services/cashbook-categories';
import {
  appendMessages,
  assistantStateAtom,
  findCard,
  newAssistantId,
  selectMessages,
  updateCard,
  updateReply,
  type AssistantState,
} from '@/stores/assistant.store';
import type { AnnualPlanItem, CashbookCategory, NewCashbookEntry } from '@/types';
import {
  buildNewCategory,
  categoryDraftSchema,
  findCategoryNameConflict,
  placeNewCategory,
  SUB_GROUP_PARENT,
} from '@/utils/cashbook-category-draft';
import { categoryRenameToFollow } from '@/utils/ai-preferences-rename';
import { isSelectedByDefault } from '@/utils/cashbook-duplicate';

/** 직접 쓴 내역이라도 이보다 확신이 낮으면 바로 저장하지 않고 확인 카드로 보여 준다 */
const REVIEW_CONFIDENCE = 0.7;

/**
 * 한 턴의 요청에서 다시 보낼 때 필요한 부분.
 * 지난 대화는 여기 담지 않고 턴의 차례가 왔을 때 만든다(`messagesBeforeTurn`).
 */
type TurnRequest = {
  message: string;
  images?: string[];
  pdfs?: { name: string; pages: string[] }[];
  /** 나눌 영수증·주문 내역 사진(한 결제) */
  receiptImages?: string[];
};

const pdfPageCountOf = (request: TurnRequest) =>
  (request.pdfs ?? []).reduce((sum, pdf) => sum + pdf.pages.length, 0);

/** 읽을 첨부 수: 사진 수 + PDF 쪽수 */
const attachmentCountOf = (request: TurnRequest) =>
  (request.images?.length ?? 0) + pdfPageCountOf(request);

/** 첨부를 읽는 턴이면 처음 보여 줄 진행 상황(아직 0장). 첨부가 없으면 undefined */
function initialProgress(request: TurnRequest): ReadingProgress | undefined {
  const total = attachmentCountOf(request);
  if (total === 0) return undefined;
  return { done: 0, total, unit: pdfPageCountOf(request) > 0 ? 'page' : 'photo' };
}

/**
 * 실패한 턴의 요청(다시 시도용). 첨부 원본이 들어 있어 대화 상태에는 넣지 않고,
 * 새로고침하면 사라져도 되는 메모리에만 최근 몇 개를 둔다.
 */
const failedRequests = new Map<string, TurnRequest>();
const MAX_FAILED_REQUESTS = 3;

function rememberFailedRequest(replyId: string, request: TurnRequest) {
  failedRequests.delete(replyId);
  failedRequests.set(replyId, request);
  while (failedRequests.size > MAX_FAILED_REQUESTS) {
    const oldest = failedRequests.keys().next().value;
    if (oldest === undefined) break;
    failedRequests.delete(oldest);
  }
}

export type OutgoingAttachments = {
  images: string[];
  pdfs: { name: string; pages: string[] }[];
  /** 나눌 영수증·주문 내역 사진(한 결제). 내역으로 읽지 않는다 */
  receiptImages?: string[];
  /** 대화에 남길 기록(이름·종류) */
  records: ChatAttachment[];
};

type EntriesAction = Extract<AssistantAction, { type: 'entries' }>;

/** 카드의 내역 1건을 저장용 초안으로 바꾼다. 카드 전용 값(확신도·중복 표시 등)은 뗀다. */
function toEntryDraft(entry: EntryDraft): EntryDraft {
  const { type, amount, category, description, date, categorySource } = entry;
  return {
    type,
    amount,
    category,
    description,
    date,
    ...(categorySource ? { categorySource } : {}),
  };
}
type ReplyPatch = Partial<Omit<AssistantReplyMessage, 'id' | 'role'>>;

/**
 * 말랑이 대화의 동작 (docs/pages/inner/cashbook-assistant.md).
 *
 * 서버에는 모델 호출만 맡기고, 모델이 고른 동작은 여기서 검증해 기존 서비스로 실행한다.
 * - 직접 쓴 내역은 바로 저장하고, 그 밖의 쓰기는 확인 카드의 버튼(`handleCardAction`)으로만 실행한다.
 * - 상태는 Jotai 스토어에 직접 쓴다. 답을 기다리는 중에 다른 페이지로 가도 끝까지 반영된다.
 * - 답을 기다리는 중에도 다음 말을 보낼 수 있다. 턴은 보낸 순서대로 하나씩 처리한다(`enqueueTurn`).
 */
export function useAssistant({ uid, coupleId }: { uid: string | null; coupleId: string | null }) {
  const t = useTranslations('cashbook.assistant.replies');
  const tToast = useTranslations('cashbook.toasts');
  const tList = useTranslations('cashbook.assistant.entryList');
  const store = useStore();
  const state = useAtomValue(assistantStateAtom);
  const qc = useQueryClient();
  const router = useRouter();
  const resolveCategoryHints = useResolveCategoryHints(coupleId);
  const recurrenceLabels = useRecurrenceLabels();

  const messages = selectMessages(state, uid);

  // ── 상태 쓰기 ──

  const write = (update: (prev: AssistantState) => AssistantState) =>
    store.set(assistantStateAtom, update);

  const patchReply = (replyId: string, patch: ReplyPatch) => {
    if (!uid) return;
    write((prev) => updateReply(prev, uid, replyId, (reply) => ({ ...reply, ...patch })));
  };

  const finishReply = (replyId: string, patch: ReplyPatch) =>
    patchReply(replyId, { ...patch, state: 'done', progress: undefined, pending: undefined });

  const failReply = (replyId: string, notice: 'rateLimited' | 'failed' = 'failed') =>
    finishReply(replyId, { text: '', mood: 'sorry', cards: [], notice });

  const patchCard = (
    messageId: string,
    cardId: string,
    update: (card: AssistantCard) => AssistantCard
  ) => {
    if (!uid) return;
    write((prev) => updateCard(prev, uid, messageId, cardId, update));
  };

  /** 확인 카드의 상태를 바꾼다. 다시 시도할 때는 지난 실패 사유를 지운다. */
  const setProposalStatus = (messageId: string, cardId: string, status: ProposalStatus) =>
    patchCard(messageId, cardId, (card) => {
      if (card.kind === 'savedEntries' || card.kind === 'navigation' || card.kind === 'entryList') {
        return card;
      }
      if (card.kind === 'categoryProposal' || card.kind === 'recurrenceProposal') {
        return { ...card, status, errorCode: undefined };
      }
      return { ...card, status };
    });

  const appendReply = (patch: ReplyPatch) => {
    if (!uid) return;
    const reply: AssistantReplyMessage = {
      id: newAssistantId('reply'),
      role: 'assistant',
      text: '',
      state: 'done',
      mood: 'ok',
      tone: 'default',
      cards: [],
      ...patch,
    };
    write((prev) => appendMessages(prev, uid, [reply]));
  };

  // ── 가계부 읽기 ──

  const loadCategories = (fresh = false): Promise<CashbookCategory[]> =>
    qc.fetchQuery({
      queryKey: [CASHBOOK_CATEGORIES_QUERY_KEY, coupleId],
      queryFn: () => getCategories(coupleId!),
      staleTime: fresh ? 0 : 30_000,
    });

  const loadPlanItems = async (year: number): Promise<AnnualPlanItem[]> => {
    const plan = await getAnnualPlan(coupleId!, year);
    return plan ? getPlanItems(coupleId!, plan.id) : [];
  };

  /** 자동 기록 작성자를 보여 주고 고르는 데 쓰는 커플 멤버(나·짝꿍) */
  const loadMembers = async (): Promise<RecurrenceMember[]> => {
    const members = await qc.fetchQuery({
      queryKey: [COUPLE_MEMBERS_QUERY_KEY, coupleId],
      queryFn: () => getCoupleMembers(coupleId!),
      staleTime: 5 * 60 * 1000,
    });
    return members.map((m) => ({
      uid: m.uid,
      isMe: m.uid === uid,
      ...(m.displayName ? { name: m.displayName } : {}),
    }));
  };

  const invalidateEntries = () =>
    qc.invalidateQueries({ queryKey: [CASHBOOK_ENTRIES_QUERY_KEY, coupleId] });

  // ── 동작 → 답 ──

  /** 내역 올리는 방법 안내가 붙은 답. 글은 앱이 정한 문장이다 */
  const attachGuideReply = () =>
    ({ text: t('attachGuide'), mood: 'ok', hint: 'attachGuide' }) satisfies ReplyPatch;

  const replyWithEntries = async (replyId: string, action: EntriesAction) => {
    if (action.entries.length === 0) {
      finishReply(replyId, {
        text: action.fileKind ? t('noEntriesInFile') : t('noEntries'),
        mood: 'curious',
      });
      return;
    }

    const duplicates = await findEntryDuplicates(coupleId!, action.entries);
    // 따로 올린 나눌 영수증: 금액이 같은 지출이 한 건이면 붙이고, 아니면 카드에서 고르게 한다
    const assigned = assignReceipt(action.entries, action.receipt);
    const annotated = assigned.entries.map((entry, index) => ({
      ...withSplitProposal(entry),
      duplicate: duplicates[index] ?? null,
      selected: isSelectedByDefault(entry, duplicates[index]),
    }));
    const receiptUnread = action.receiptStatus === 'empty' || action.receiptStatus === 'failed';
    const hasDuplicate = annotated.some((e) => e.duplicate);
    // 파일에서 읽었거나, 한 건이라도 걸리면(중복 의심·송금·낮은 확신) 묶음 전체를 확인받는다
    const needsReview =
      action.fileKind !== null ||
      action.failedCount > 0 ||
      // 영수증을 붙였으면 나눠진 모습(또는 고를 내역)을 보여 주고 확인받는다
      !!action.receipt ||
      hasDuplicate ||
      annotated.some((e) => e.isTransfer || e.isCardPayment || e.confidence < REVIEW_CONFIDENCE);

    if (needsReview) {
      const card: EntryProposalCardData = {
        kind: 'entryProposal',
        id: newAssistantId('card'),
        entries: annotated,
        fileKind: action.fileKind,
        failedCount: action.failedCount,
        totalCount: action.totalCount,
        ...(assigned.unassigned ? { pendingReceipt: assigned.unassigned } : {}),
        ...(receiptUnread ? { receiptUnread: true } : {}),
        status: 'pending',
      };
      finishReply(replyId, {
        text: hasDuplicate ? t('reviewDuplicate') : t('review', { count: annotated.length }),
        mood: 'curious',
        cards: [card],
      });
      return;
    }

    const drafts = action.entries.map(toEntryDraft);
    const ids = await addEntryDrafts(coupleId!, uid!, drafts);
    trackEntriesAdded('assistant', ids.length);
    invalidateEntries();
    const card: SavedEntriesCardData = {
      kind: 'savedEntries',
      id: newAssistantId('card'),
      entries: drafts.map((draft, index) => ({ ...draft, id: ids[index] })),
      status: 'saved',
    };
    // 여러 건을 손으로 적고 있으면 내역을 통째로 올리는 길을 한 번 알려 준다
    const hint = shouldHintAttach(selectMessages(store.get(assistantStateAtom), uid), ids.length)
      ? ('attachStatement' as const)
      : undefined;
    finishReply(replyId, { text: t('saved'), mood: 'ok', cards: [card], hint });
  };

  const replyWithCategoryAdd = async (
    replyId: string,
    action: Extract<AssistantAction, { type: 'addCategory' }>
  ) => {
    const categories = await loadCategories();
    const parent = action.parentName ? findCategoryByName(categories, action.parentName) : null;
    if (action.parentName && !parent) {
      finishReply(replyId, {
        text: t('categoryNotFound', { name: action.parentName }),
        mood: 'curious',
      });
      return;
    }
    const draft = {
      name: action.name,
      subGroup: action.subGroup,
      parentCategoryId: parent?.id ?? null,
      icon: action.icon ?? FALLBACK_CATEGORY_ICON,
      color: parent?.color ?? COLOR_PRESETS[categories.length % COLOR_PRESETS.length],
      description: action.description,
      examples: action.examples,
    };
    // 자리를 정할 수 없는 경우(부모가 이미 하위 카테고리 등)는 확정할 때 사유와 함께 알려 준다
    const placed = placeNewCategory(categories, draft);
    const card: CategoryProposalCardData = {
      kind: 'categoryProposal',
      id: newAssistantId('card'),
      mode: 'add',
      draft,
      name: draft.name,
      icon: draft.icon,
      color: draft.color,
      group: placed.ok ? placed.placement.group : SUB_GROUP_PARENT[draft.subGroup],
      subGroup: placed.ok ? placed.placement.subGroup : draft.subGroup,
      parentName: parent?.name ?? null,
      changes: [],
      status: 'pending',
    };
    finishReply(replyId, { text: t('categoryAdd'), mood: 'curious', cards: [card] });
  };

  const replyWithCategoryUpdate = async (
    replyId: string,
    action: Extract<AssistantAction, { type: 'updateCategory' }>
  ) => {
    const categories = await loadCategories();
    const category = findCategoryByName(categories, action.target, action.targetSubGroup);
    if (!category) {
      finishReply(replyId, {
        text: t('categoryNotFound', { name: action.target }),
        mood: 'curious',
      });
      return;
    }
    const block = categoryMoveBlock(category, action.subGroup);
    if (block) {
      finishReply(replyId, {
        text: t(block === 'child' ? 'categoryMoveChild' : 'categoryMoveOtherGroup', {
          name: category.name,
        }),
        mood: 'curious',
      });
      return;
    }
    const { update, changes } = planCategoryUpdate(category, action);
    if (changes.length === 0) {
      finishReply(replyId, { text: t('alreadySo'), mood: 'ok' });
      return;
    }
    const parent = categories.find((c) => c.id === category.parentCategoryId);
    // 구분을 옮기면 하위 카테고리도 따라간다(`updateCategory`)
    const moved = update.subGroup
      ? categories.filter((c) => c.parentCategoryId === category.id)
      : [];
    const card: CategoryProposalCardData = {
      kind: 'categoryProposal',
      id: newAssistantId('card'),
      mode: 'update',
      categoryId: category.id,
      update,
      name: category.name,
      icon: update.icon ?? category.icon,
      color: category.color,
      group: category.group,
      subGroup: category.subGroup,
      parentName: parent?.name ?? null,
      changes,
      childNames: moved.map((c) => c.name),
      clearsRecurrence:
        update.recurrence === null && [category, ...moved].some((c) => c.recurrence?.enabled),
      status: 'pending',
    };
    finishReply(replyId, { text: t('categoryUpdate'), mood: 'curious', cards: [card] });
  };

  const replyWithAiSettings = async (
    replyId: string,
    action: Extract<AssistantAction, { type: 'updateAiSettings' }>
  ) => {
    const prefs = await qc.fetchQuery({
      queryKey: [AI_PREFERENCES_QUERY_KEY, coupleId],
      queryFn: fetchAiPreferences,
    });
    const changes = planAiSettingChanges(prefs, action.changes);
    if (changes.length === 0) {
      finishReply(replyId, { text: t('alreadySo'), mood: 'ok' });
      return;
    }
    // 규칙이 상한을 넘으면 저장할 때 뒤에서 잘린다. 잘리기 전에 먼저 지우라고 알린다
    const ruleCountAfter = applyAiSettingChanges(prefs, changes).parseEntries.categoryRules.length;
    if (ruleCountAfter > MAX_CATEGORY_RULES) {
      finishReply(replyId, { text: t('rulesFull', { max: MAX_CATEGORY_RULES }), mood: 'curious' });
      return;
    }
    finishReply(replyId, {
      text: t('aiSettings'),
      mood: 'curious',
      cards: [
        { kind: 'aiSettingsProposal', id: newAssistantId('card'), changes, status: 'pending' },
      ],
    });
  };

  const replyWithBudget = async (
    replyId: string,
    action: Extract<AssistantAction, { type: 'setBudget' }>
  ) => {
    const categories = await loadCategories();
    const category = findCategoryByName(categories, action.category, action.categorySubGroup);
    if (!category) {
      finishReply(replyId, {
        text: t('categoryNotFound', { name: action.category }),
        mood: 'curious',
      });
      return;
    }
    const year = dayjs().year();
    const items = await loadPlanItems(year);
    const card: BudgetProposalCardData = {
      kind: 'budgetProposal',
      id: newAssistantId('card'),
      categoryId: category.id,
      categoryName: category.name,
      icon: category.icon,
      color: category.color,
      year,
      amount: action.amount,
      previousMonthly: currentMonthlyBudget(items, category.id),
      progress: category.group === 'expense' ? budgetProgress(categories, items) : undefined,
      status: 'pending',
    };
    finishReply(replyId, { text: t('budget'), mood: 'curious', cards: [card] });
  };

  /** 찾을 조건으로 내역을 찾아 고치거나 지울지 확인받는다. 말랑이는 내역을 못 보므로 여기서 고른다 */
  const replyWithEntryEdit = async (
    replyId: string,
    action: Extract<AssistantAction, { type: 'editEntries' }>
  ) => {
    const { filter } = action;
    const changes: ResolvedEntryChanges = {};
    let newCategoryGroup: CashbookCategory['group'] | null = null;
    if (action.operation === 'update') {
      const requested = action.changes;
      if (requested.category !== null) {
        const categories = await loadCategories();
        const category = findCategoryByName(
          categories,
          requested.category,
          requested.categorySubGroup
        );
        if (!category) {
          finishReply(replyId, {
            text: t('categoryNotFound', { name: requested.category }),
            mood: 'curious',
          });
          return;
        }
        changes.category = category.name;
        newCategoryGroup = category.group;
      }
      if (requested.type !== null) changes.type = requested.type;
      if (requested.amount !== null) changes.amount = requested.amount;
      if (requested.date !== null) changes.date = requested.date;
      if (requested.description !== null) changes.description = requested.description;
    }

    const range = entryEditRange(filter, dayjs().format('YYYY-MM-DD'));
    const inRange = await getEntriesInRange(
      coupleId!,
      dayjs(range.start).startOf('day').toDate(),
      dayjs(range.end).endOf('day').toDate()
    );
    const editable: EditableEntry[] = inRange.map((entry) => ({
      id: entry.id,
      type: entry.type,
      amount: entry.amount,
      category: entry.category,
      description: entry.description ?? '',
      date: dayjs(entry.date.toDate()).format('YYYY-MM-DD'),
    }));
    const matched = matchEntriesForEdit(editable, filter);
    if (matched.length === 0) {
      finishReply(replyId, { text: t('entryEditNoMatch'), mood: 'curious' });
      return;
    }

    // 수입 카테고리로 옮기면 내역도 수입이 된다(반대도 같다). 유형을 따로 말하지 않았을 때만
    if (
      newCategoryGroup &&
      changes.type === undefined &&
      matched.some((entry) => entry.type !== newCategoryGroup)
    ) {
      changes.type = newCategoryGroup;
    }
    // 고칠 때는 이미 그렇게 되어 있는 내역을 뺀다
    const targets =
      action.operation === 'update'
        ? matched.filter((entry) => Object.keys(changesForEntry(entry, changes)).length > 0)
        : matched;
    if (targets.length === 0) {
      finishReply(replyId, { text: t('alreadySo'), mood: 'ok' });
      return;
    }

    const card: EntryEditProposalCardData = {
      kind: 'entryEditProposal',
      id: newAssistantId('card'),
      operation: action.operation,
      changes: action.operation === 'update' ? changes : undefined,
      entries: targets.slice(0, ENTRY_EDIT_MAX_ROWS).map((entry) => ({ ...entry, selected: true })),
      matchedCount: targets.length,
      range,
      status: 'pending',
    };
    finishReply(replyId, {
      text:
        action.operation === 'update'
          ? t('entryEditFound', { count: targets.length })
          : t('entryDeleteFound', { count: targets.length }),
      mood: 'curious',
      cards: [card],
    });
  };

  const replyWithCategoryDelete = async (
    replyId: string,
    action: Extract<AssistantAction, { type: 'deleteCategory' }>
  ) => {
    const categories = await loadCategories();
    const category = findCategoryByName(categories, action.target, action.targetSubGroup);
    if (!category) {
      finishReply(replyId, {
        text: t('categoryNotFound', { name: action.target }),
        mood: 'curious',
      });
      return;
    }
    // 카테고리 설정 화면의 삭제 확인과 같은 내용: 함께 지워지는 하위 카테고리, 남는 내역 수
    const childNames = categories
      .filter((c) => c.parentCategoryId === category.id)
      .map((c) => c.name);
    const usedCount = await countEntriesByCategory(coupleId!, category.name);
    const parent = categories.find((c) => c.id === category.parentCategoryId);
    const card: CategoryProposalCardData = {
      kind: 'categoryProposal',
      id: newAssistantId('card'),
      mode: 'delete',
      categoryId: category.id,
      name: category.name,
      icon: category.icon,
      color: category.color,
      group: category.group,
      subGroup: category.subGroup,
      parentName: parent?.name ?? null,
      changes: [],
      childNames,
      usedCount,
      status: 'pending',
    };
    finishReply(replyId, { text: t('categoryDelete'), mood: 'curious', cards: [card] });
  };

  const replyWithBudgetDelete = async (
    replyId: string,
    action: Extract<AssistantAction, { type: 'deleteBudget' }>
  ) => {
    const categories = await loadCategories();
    const category = findCategoryByName(categories, action.category, action.categorySubGroup);
    if (!category) {
      finishReply(replyId, {
        text: t('categoryNotFound', { name: action.category }),
        mood: 'curious',
      });
      return;
    }
    const year = dayjs().year();
    const previousMonthly = currentMonthlyBudget(await loadPlanItems(year), category.id);
    if (previousMonthly === null) {
      finishReply(replyId, { text: t('budgetNone', { category: category.name }), mood: 'ok' });
      return;
    }
    const card: BudgetProposalCardData = {
      kind: 'budgetProposal',
      id: newAssistantId('card'),
      mode: 'delete',
      categoryId: category.id,
      categoryName: category.name,
      icon: category.icon,
      color: category.color,
      year,
      // 없앨 때는 금액을 쓰지 않는다
      amount: { kind: 'monthly', value: previousMonthly },
      previousMonthly,
      status: 'pending',
    };
    finishReply(replyId, { text: t('budgetDelete'), mood: 'curious', cards: [card] });
  };

  /** 고정 지출·정기 수입의 정기 발생을 등록·수정·해제할지 확인받는다(설정 화면의 정기 발생과 같은 값) */
  const replyWithRecurrence = async (
    replyId: string,
    action: Extract<AssistantAction, { type: 'setRecurrence' }>
  ) => {
    const categories = await loadCategories();
    const category = findCategoryByName(categories, action.target, action.targetSubGroup);
    const members = await loadMembers();
    const visual = category
      ? { name: category.name, icon: category.icon, color: category.color }
      : null;

    if (action.operation === 'remove') {
      if (!category) {
        finishReply(replyId, {
          text: t('categoryNotFound', { name: action.target }),
          mood: 'curious',
        });
        return;
      }
      if (!category.recurrence?.enabled) {
        finishReply(replyId, {
          text: t('recurrenceNone', { category: category.name }),
          mood: 'ok',
        });
        return;
      }
      const card: RecurrenceProposalCardData = {
        kind: 'recurrenceProposal',
        id: newAssistantId('card'),
        mode: 'remove',
        categoryId: category.id,
        ...visual!,
        group: category.group,
        subGroup: category.subGroup,
        before: category.recurrence,
        after: disableRecurrence(category.recurrence),
        members,
        status: 'pending',
      };
      finishReply(replyId, { text: t('recurrenceRemove'), mood: 'curious', cards: [card] });
      return;
    }

    // 정기 발생을 둘 카테고리: 있으면 그대로(필요하면 고정 지출로 옮김), 없으면 같은 카드에서 만든다
    let target: Pick<
      RecurrenceProposalCardData,
      'categoryId' | 'newCategory' | 'moveFrom' | 'name' | 'icon' | 'color' | 'group' | 'subGroup'
    >;
    if (category) {
      const placement = recurrencePlacement(categories, category);
      if (!placement.ok) {
        finishReply(replyId, {
          text: t('recurrenceWrongGroup', { name: category.name }),
          mood: 'curious',
        });
        return;
      }
      target = {
        categoryId: category.id,
        ...visual!,
        group: category.group,
        subGroup: placement.moveTo ?? category.subGroup,
        ...(placement.moveTo ? { moveFrom: category.subGroup } : {}),
      };
    } else {
      const group = action.newCategoryGroup ?? 'expense';
      const newCategory = {
        name: action.target,
        subGroup: recurrenceSubGroupFor(group),
        parentCategoryId: null,
        icon: action.icon ?? FALLBACK_CATEGORY_ICON,
        color: COLOR_PRESETS[categories.length % COLOR_PRESETS.length],
        description: '',
        examples: [],
      };
      target = {
        newCategory,
        name: newCategory.name,
        icon: newCategory.icon,
        color: newCategory.color,
        group,
        subGroup: newCategory.subGroup,
      };
    }

    const before = category?.recurrence ?? null;
    const planned = planRecurrence(before, action.changes, {
      thisMonth: dayjs().format('YYYY-MM'),
      uid: uid!,
      partnerUid: members.find((m) => !m.isMe)?.uid ?? null,
    });
    if (!planned.ok) {
      const message: Record<RecurrencePlanError, string> = {
        dayRequired: t('recurrenceDayRequired'),
        autoRecordNeedsAmount: t('recurrenceNeedsAmount'),
        noPartner: t('recurrenceNoPartner'),
      };
      finishReply(replyId, { text: message[planned.error], mood: 'curious' });
      return;
    }
    if (category && !target.moveFrom && isSameRecurrence(before, planned.schedule)) {
      finishReply(replyId, { text: t('alreadySo'), mood: 'ok' });
      return;
    }

    const card: RecurrenceProposalCardData = {
      kind: 'recurrenceProposal',
      id: newAssistantId('card'),
      mode: 'set',
      ...target,
      before,
      after: planned.schedule,
      members,
      status: 'pending',
    };
    finishReply(replyId, {
      text: before?.enabled ? t('recurrenceUpdate') : t('recurrenceRegister'),
      mood: 'curious',
      cards: [card],
    });
  };

  /** 예산을 하나씩 정하는 흐름의 다음 질문(또는 끝 인사). */
  const budgetQuestion = (
    categories: CashbookCategory[],
    items: AnnualPlanItem[],
    afterCategoryId: string | null,
    messageKey: 'budgetAsk' | 'budgetNext'
  ): ReplyPatch => {
    if (budgetTargets(categories).length === 0) {
      return { text: t('budgetNoCategories'), mood: 'curious' };
    }
    // 방금 다룬 카테고리 다음부터 찾고, 끝까지 없으면 앞에서 건너뛴 것으로 돌아간다
    const next =
      nextBudgetCategory(categories, items, afterCategoryId) ??
      nextBudgetCategory(
        categories.filter((c) => c.id !== afterCategoryId),
        items
      );
    return next
      ? { text: t(messageKey, { category: next.name }), mood: 'curious' }
      : { text: t('budgetAllDone'), mood: 'congrats' };
  };

  const replyWithNextBudget = async (
    replyId: string,
    action: Extract<AssistantAction, { type: 'nextBudget' }>
  ) => {
    const categories = await loadCategories();
    const items = await loadPlanItems(dayjs().year());
    const skipped = action.skipCategory
      ? findCategoryByName(budgetTargets(categories), action.skipCategory)
      : null;
    finishReply(replyId, budgetQuestion(categories, items, skipped?.id ?? null, 'budgetAsk'));
  };

  /** 말한 사람 기준의 작성자(나 / 짝꿍)를 커플 멤버에서 찾는다. 짝꿍이 없으면 partner는 null */
  const resolvePeople = async () => {
    const members = await loadMembers().catch(() => [] as RecurrenceMember[]);
    const me = members.find((m) => m.isMe) ?? null;
    const partner = members.find((m) => !m.isMe) ?? null;
    return { me, partner };
  };

  /**
   * 데이터를 읽고 쓴 답. 글은 말랑이가 쓴 그대로(스트림)이고, 내역을 읽었으면 목록 카드를,
   * 그 아래에 근거 화면의 "자세히 보기" 링크를 붙인다. 이동은 링크를 눌러야 한다.
   * 작성자 조건은 uid가 있어야 거를 수 있어 여기서 커플 멤버의 uid·이름으로 바꿔 둔다.
   */
  const replyWithDetails = async (
    replyId: string,
    action: Extract<AssistantAction, { type: 'showDetails' }>,
    streamedText: string
  ) => {
    const { destination, list } = action;
    const author = destination.page === 'history' ? destination.author : undefined;
    const needsPeople = !!author || (list?.entries.length ?? 0) > 0;
    const { me, partner } = needsPeople ? await resolvePeople() : { me: null, partner: null };
    const partnerName = partner?.name || t('partnerFallback');
    const nameOf = (who: 'me' | 'partner') => (who === 'me' ? tList('me') : partnerName);
    const creator = author === 'me' ? me : author === 'partner' ? partner : null;

    const cards: AssistantCard[] = [];
    if (list && list.entries.length > 0) {
      cards.push({
        kind: 'entryList',
        id: newAssistantId('card'),
        matchedCount: list.matchedCount,
        entries: list.entries.map((e) => ({
          type: e.type,
          amount: e.amount,
          category: e.category,
          description: e.description,
          date: e.date,
          // 짝꿍이 없는 커플이면 작성자는 늘 나라 굳이 적지 않는다
          ...(partner ? { authorName: nameOf(e.author) } : {}),
        })),
      });
    }
    cards.push({
      kind: 'navigation',
      id: newAssistantId('card'),
      destination,
      variant: 'details',
      ...(creator ? { creatorUid: creator.uid } : {}),
      ...(author ? { authorName: nameOf(author) } : {}),
    });
    finishReply(replyId, { text: streamedText, mood: 'ok', cards });
  };

  /** 콕 찌르기 확인 카드. 짝꿍이 없으면 카드 없이 글로 답하고, 쿨다운이 남았으면 카드에 알린다 */
  const replyWithNudge = async (
    replyId: string,
    action: Extract<AssistantAction, { type: 'nudge' }>
  ) => {
    const { partner } = await resolvePeople();
    if (!partner) {
      finishReply(replyId, { text: t('nudgeNoPartner'), mood: 'sorry' });
      return;
    }
    const latest = await getLatestNudgeForPartner(coupleId!, uid!, partner.uid).catch(() => null);
    const remaining = nudgeCooldownRemainingMs(latest, Date.now());
    finishReply(replyId, {
      text: t('nudge'),
      mood: 'ok',
      cards: [
        {
          kind: 'nudgeProposal',
          id: newAssistantId('card'),
          partnerUid: partner.uid,
          ...(partner.name ? { partnerName: partner.name } : {}),
          message: action.message,
          cooldownMinutes: Math.ceil(remaining / 60_000),
          status: 'pending',
        },
      ],
    });
  };

  const confirmNudge = async (messageId: string, card: NudgeProposalCardData) => {
    setProposalStatus(messageId, card.id, 'running');
    try {
      // 카드를 띄운 뒤 대시보드에서 먼저 보냈을 수 있어 보내기 직전에 다시 확인한다
      const latest = await getLatestNudgeForPartner(coupleId!, uid!, card.partnerUid);
      const remaining = nudgeCooldownRemainingMs(latest, Date.now());
      if (remaining > 0) {
        patchCard(messageId, card.id, (c) =>
          c.kind === 'nudgeProposal'
            ? { ...c, status: 'pending', cooldownMinutes: Math.ceil(remaining / 60_000) }
            : c
        );
        return;
      }
      await sendNudge({
        coupleId: coupleId!,
        fromUid: uid!,
        toUid: card.partnerUid,
        message: card.message,
      });
      trackFeature('nudge', 'assistant');
      qc.invalidateQueries({ queryKey: [NUDGE_LATEST_QUERY_KEY] });
      setProposalStatus(messageId, card.id, 'done');
    } catch (error) {
      console.error('[assistant] sending nudge failed:', error);
      setProposalStatus(messageId, card.id, 'failed');
    }
  };

  /**
   * 앞으로의 돈 — 계획 넣기·바꾸기·지우기, 실제 잔액 저장. 지금 예측과 반영 후 예측을 함께 계산해
   * 확인 카드로 보여 준다(docs/pages/inner/cashbook-forecast.md 「브라우저 처리」).
   */
  const replyWithForecast = async (
    replyId: string,
    action: Extract<AssistantAction, { type: 'setPlan' | 'setBalance' }>
  ) => {
    const categories = await loadCategories();
    const { raw, predictions, horizonLast } = await loadForecastRaw(
      coupleId!,
      categories,
      recurrenceLabels
    );
    const today = dayjs(raw.today).format('YYYY-MM-DD');
    const lastDay = dayjs(horizonLast).format('YYYY-MM-DD');
    const before = assembleForecast(raw);
    const visual = (category: string) => {
      const found = categories.find((c) => c.name === category);
      return found ? { icon: found.icon, color: found.color } : {};
    };
    /** planDates: 카드가 보여 줄 기간에 들어와야 하는 계획 날짜 */
    const show = (
      text: string,
      after: Forecast,
      planDates: string[],
      patch: Omit<ForecastProposalCardData, 'kind' | 'id' | 'status' | 'before' | 'after'>
    ) => {
      const card: ForecastProposalCardData = {
        kind: 'forecastProposal',
        id: newAssistantId('card'),
        status: 'pending',
        before: toForecastSnapshot(before, planDates),
        after: toForecastSnapshot(after, planDates),
        ...patch,
      };
      finishReply(replyId, { text, mood: 'curious', cards: [card] });
    };
    const tooEarly = (date: string) => {
      if (date >= today) return false;
      finishReply(replyId, {
        text: t('planPast', { date: dayjs(date).format(dateFormat('monthDay')) }),
        mood: 'curious',
      });
      return true;
    };

    if (action.type === 'setBalance') {
      const previous = before.mode === 'balance' ? before.todayBalance : null;
      const anchoredToday = raw.anchor !== null && dayjs(raw.anchor.date).isSame(raw.today, 'day');
      if (previous === action.amount && anchoredToday) {
        finishReply(replyId, { text: t('alreadySo'), mood: 'ok' });
        return;
      }
      const after = assembleForecast({
        ...raw,
        anchor: { amount: action.amount, date: raw.today },
      });
      show(t('balanceSet'), after, [], {
        mode: 'balance',
        balance: { amount: action.amount, previous },
      });
      return;
    }

    if (action.operation === 'add') {
      const { plan } = action;
      if (tooEarly(plan.date)) return;
      const category = resolvePlanCategory(categories, plan.type, plan.category);
      if (!category) {
        finishReply(replyId, { text: t(`planNoCategory.${plan.type}`), mood: 'curious' });
        return;
      }
      const draft = { ...plan, category, ...visual(category) };
      const after = assembleForecast({
        ...raw,
        plans: [...raw.plans, toInputPlan('draft', draft)],
      });
      show(t('planAdd'), after, [plan.date], {
        mode: 'addPlan',
        plan: draft,
        outOfRange: plan.date > lastDay,
      });
      return;
    }

    // 바꾸기·지우기: 사용자가 만든 계획에서 이름(+날짜)으로 찾는다
    const matches = matchPlans(
      predictions.map((p) => ({ ...p, date: p.date.toDate() })),
      action.target
    );
    if (matches.length === 0) {
      finishReply(replyId, {
        text: t('planNotFound', { name: action.target.name }),
        mood: 'curious',
      });
      return;
    }
    if (matches.length > 1) {
      const dates = matches
        .slice(0, 5)
        .map((p) => dayjs(p.date).format(dateFormat('monthDay')))
        .join(', ');
      finishReply(replyId, {
        text: t('planAmbiguous', { name: action.target.name, count: matches.length, dates }),
        mood: 'curious',
      });
      return;
    }
    const found = matches[0];
    const current = {
      name: found.description,
      type: found.type,
      amount: found.amount,
      date: dayjs(found.date).format('YYYY-MM-DD'),
      category: found.category,
      ...visual(found.category),
    };
    const others = raw.plans.filter((p) => p.id !== found.id);

    if (action.operation === 'remove') {
      const after = assembleForecast({ ...raw, plans: others });
      show(t('planRemove'), after, [current.date], {
        mode: 'removePlan',
        predictionId: found.id,
        plan: current,
        outOfRange: current.date > lastDay,
      });
      return;
    }

    const changed = applyPlanChanges(current, action.changes, categories);
    if (!changed) {
      finishReply(replyId, {
        text: t(`planNoCategory.${action.changes.type ?? current.type}`),
        mood: 'curious',
      });
      return;
    }
    if (isSamePlan(current, changed)) {
      finishReply(replyId, { text: t('alreadySo'), mood: 'ok' });
      return;
    }
    if (changed.date !== current.date && tooEarly(changed.date)) return;
    const next = { ...changed, ...visual(changed.category) };
    const after = assembleForecast({ ...raw, plans: [...others, toInputPlan(found.id, next)] });
    show(t('planUpdate'), after, [current.date, next.date], {
      mode: 'updatePlan',
      predictionId: found.id,
      previousPlan: current,
      plan: next,
      outOfRange: current.date > lastDay || next.date > lastDay,
    });
  };

  /** 계획·잔액 확인 카드의 [넣기]·[바꾸기]·[지우기]·[저장] — 현금흐름 화면의 시트와 같은 값으로 저장한다 */
  const confirmForecast = async (messageId: string, card: ForecastProposalCardData) => {
    setProposalStatus(messageId, card.id, 'running');
    try {
      const plan = card.plan;
      const fields = plan
        ? {
            type: plan.type,
            amount: plan.amount,
            category: plan.category,
            description: plan.name,
            date: Timestamp.fromDate(dayjs(plan.date).startOf('day').toDate()),
          }
        : null;
      if (card.mode === 'balance') {
        await setBalanceAnchor(coupleId!, { amount: card.balance!.amount, updatedBy: uid! });
      } else if (card.mode === 'addPlan') {
        await addPrediction(coupleId!, {
          createdBy: uid!,
          source: 'calendar',
          status: 'predicted',
          ...fields!,
          recurrenceKey: null,
          confidence: 1,
          rejectedUntil: null,
          linkedEntryId: null,
          promptDismissed: false,
        });
      } else if (card.mode === 'updatePlan') {
        await updatePrediction(coupleId!, card.predictionId!, fields!);
      } else {
        await deletePrediction(coupleId!, card.predictionId!);
      }
      trackFeature(card.mode === 'balance' ? 'forecast_balance' : 'forecast_plan', 'assistant');
      qc.invalidateQueries({ queryKey: [PREDICTIONS_QUERY_KEY, coupleId] });
      qc.invalidateQueries({ queryKey: [CASHFLOW_SETTINGS_QUERY_KEY, coupleId] });
      setProposalStatus(messageId, card.id, 'done');
    } catch (error) {
      console.error('[assistant] saving forecast change failed:', error);
      setProposalStatus(messageId, card.id, 'failed');
    }
  };

  /** 서버가 보낸 동작을 검증해 답(카드)으로 만든다. 검증에 걸리면 아무것도 실행하지 않는다. */
  const applyAction = async (replyId: string, raw: unknown, streamedText: string) => {
    const parsed = assistantActionSchema.safeParse(raw);
    if (!parsed.success) {
      failReply(replyId);
      return;
    }
    const action = parsed.data;
    switch (action.type) {
      case 'navigate':
        finishReply(replyId, {
          text: t('navigate'),
          mood: 'ok',
          cards: [
            { kind: 'navigation', id: newAssistantId('card'), destination: action.destination },
          ],
        });
        // 답을 기다리는 사이 다른 페이지로 갔으면 끌고 가지 않는다(카드는 대화에 남는다)
        if (window.location.pathname === CASHBOOK_ROUTES.assistant) {
          router.push(hrefForDestination(action.destination));
        }
        return;
      case 'showDetails':
        // 답은 말랑이가 데이터를 읽고 쓴 글(스트림)이다. 화면은 링크로만 붙이고 이동하지 않는다
        if (!streamedText.trim()) {
          failReply(replyId);
          return;
        }
        return replyWithDetails(replyId, action, streamedText);
      case 'entries':
        return replyWithEntries(replyId, action);
      case 'nudge':
        return replyWithNudge(replyId, action);
      case 'addCategory':
        return replyWithCategoryAdd(replyId, action);
      case 'updateCategory':
        return replyWithCategoryUpdate(replyId, action);
      case 'updateAiSettings':
        return replyWithAiSettings(replyId, action);
      case 'setBudget':
        return replyWithBudget(replyId, action);
      case 'nextBudget':
        return replyWithNextBudget(replyId, action);
      case 'editEntries':
        return replyWithEntryEdit(replyId, action);
      case 'deleteCategory':
        return replyWithCategoryDelete(replyId, action);
      case 'deleteBudget':
        return replyWithBudgetDelete(replyId, action);
      case 'setPlan':
      case 'setBalance':
        return replyWithForecast(replyId, action);
      case 'setRecurrence':
        return replyWithRecurrence(replyId, action);
      case 'showAttachGuide': {
        // 바로 위에 같은 안내가 있으면 또 붙이지 않고 위를 가리킨다
        const before = messagesBeforeTurn(
          selectMessages(store.get(assistantStateAtom), uid),
          replyId
        );
        finishReply(
          replyId,
          isAttachGuideJustShown(before)
            ? { text: t('attachGuideAbove'), mood: 'ok' }
            : attachGuideReply()
        );
        return;
      }
    }
  };

  // ── 한 턴 ──

  const runTurn = async (replyId: string, request: TurnRequest) => {
    let text = '';
    let action: { raw: unknown } | null = null;
    let refused = false;
    let failed = false;

    try {
      const [categories, categoryHints] = await Promise.all([
        loadCategories(),
        resolveCategoryHints(),
      ]);
      await streamAssistantTurn(
        {
          ...request,
          // 차례가 온 지금의 대화로 만든다 — 앞서 보낸 말의 결과가 들어 있다
          history: toAssistantHistory(
            messagesBeforeTurn(selectMessages(store.get(assistantStateAtom), uid), replyId)
          ),
          categories: toAssistantCategories(categories),
          categoryHints,
          // 기기 로컬 날짜. 서버(UTC)의 오늘은 한국 시간 0~9시에 하루 늦다
          today: dayjs().format('YYYY-MM-DD'),
          // 데이터를 읽을 때 "이번 달"의 경계를 기기 시간대로 맞춘다
          utcOffsetMinutes: -new Date().getTimezoneOffset(),
        },
        (event) => {
          if (event.type === 'text') {
            text += event.delta;
            patchReply(replyId, { text, state: 'streaming', mood: 'ok' });
          } else if (event.type === 'progress') {
            // 몇 장을 보냈는지는 브라우저가 안다. 서버가 알려 주는 것은 읽은 장수뿐이다
            if (uid) {
              write((prev) =>
                updateReply(prev, uid, replyId, (reply) =>
                  reply.progress && reply.state === 'thinking'
                    ? {
                        ...reply,
                        progress: {
                          ...reply.progress,
                          done: Math.max(
                            reply.progress.done,
                            Math.min(event.done, reply.progress.total)
                          ),
                        },
                      }
                    : reply
                )
              );
            }
          } else if (event.type === 'action') {
            action = { raw: event.action };
          } else if (event.type === 'refusal') {
            refused = true;
          } else if (event.type === 'error') {
            failed = true;
          }
        }
      );
    } catch (error) {
      rememberFailedRequest(replyId, request);
      const rateLimited = error instanceof Error && error.message === AI_RATE_LIMITED;
      failReply(replyId, rateLimited ? 'rateLimited' : 'failed');
      return;
    }

    if (failed) {
      rememberFailedRequest(replyId, request);
      failReply(replyId);
      return;
    }
    if (refused) {
      failedRequests.delete(replyId);
      finishReply(replyId, { text: t('refusal'), tone: 'refusal', mood: 'sorry', cards: [] });
      return;
    }
    // 콜백에서 대입한 값이라 타입 좁히기가 따라오지 못한다
    const received = action as { raw: unknown } | null;
    if (received) {
      try {
        await applyAction(replyId, received.raw, text);
        failedRequests.delete(replyId);
      } catch (error) {
        console.error('[assistant] action handling failed:', error);
        rememberFailedRequest(replyId, request);
        failReply(replyId);
      }
      return;
    }
    if (text.trim()) {
      failedRequests.delete(replyId);
      finishReply(replyId, { text, mood: /[?？]\s*$/.test(text) ? 'curious' : 'ok' });
      return;
    }
    rememberFailedRequest(replyId, request);
    failReply(replyId);
  };

  /**
   * 메시지를 보낸다. 말랑이가 답하는 중이어도 바로 대화에 올리고, 앞의 답이 끝나면 차례로 처리한다.
   */
  const send = async (text: string, attachments?: OutgoingAttachments) => {
    if (!uid || !coupleId) return;
    const message = text.trim();
    const hasFiles =
      !!attachments && (attachments.images.length > 0 || attachments.pdfs.length > 0);
    if (!message && !hasFiles) return;

    const replyId = newAssistantId('reply');
    const request: TurnRequest = {
      message,
      ...(hasFiles ? { images: attachments.images, pdfs: attachments.pdfs } : {}),
      ...(attachments?.receiptImages?.length ? { receiptImages: attachments.receiptImages } : {}),
    };
    const current = selectMessages(store.get(assistantStateAtom), uid);
    write((prev) =>
      appendMessages(prev, uid, [
        {
          id: newAssistantId('user'),
          role: 'user',
          text: message,
          attachments: attachments?.records ?? [],
        },
        {
          id: replyId,
          role: 'assistant',
          text: '',
          state: 'thinking',
          mood: 'thinking',
          tone: 'default',
          cards: [],
          progress: initialProgress(request),
          // 답이 오기 전에 카드 자리를 먼저 잡아 둔다(글만 보고 짐작한 것)
          pending: guessPendingCard({
            message,
            attachmentCount: attachmentCountOf(request),
            previous: current[current.length - 1],
          }),
        },
      ])
    );
    trackFeature('assistant_chat', 'assistant');
    await enqueueTurn(uid, () => runTurn(replyId, request));
  };

  /**
   * 내역 올리는 방법을 바로 보여 준다(첫 화면의 링크, 올리기 안내의 버튼).
   * 모델을 부르지 않는다 — 한도를 쓰지 않고, 한도를 다 쓴 날에도 볼 수 있다.
   * `question`은 대화에 남길 사용자 말이다.
   */
  const showAttachGuide = (question: string) => {
    if (!uid) return;
    write((prev) =>
      appendMessages(prev, uid, [
        { id: newAssistantId('user'), role: 'user', text: question, attachments: [] },
        {
          id: newAssistantId('reply'),
          role: 'assistant',
          state: 'done',
          tone: 'default',
          cards: [],
          ...attachGuideReply(),
        },
      ])
    );
  };

  /** 실패한 답을 같은 요청으로 다시 받는다. */
  const retry = async (replyId: string) => {
    const request = failedRequests.get(replyId);
    if (!uid || !coupleId || !request) return;
    // 다시 받는 중인 답을 또 누르지 않게 요청을 꺼내 둔다(실패하면 runTurn이 다시 기억한다)
    failedRequests.delete(replyId);
    patchReply(replyId, {
      text: '',
      state: 'thinking',
      mood: 'thinking',
      cards: [],
      notice: undefined,
      progress: initialProgress(request),
      pending: guessPendingCard({
        message: request.message,
        attachmentCount: attachmentCountOf(request),
      }),
    });
    await enqueueTurn(uid, () => runTurn(replyId, request));
  };

  // ── 카드 버튼 ──

  const confirmEntries = async (messageId: string, card: EntryProposalCardData) => {
    const selected = card.entries.filter((e) => e.selected);
    if (selected.length === 0) return;
    setProposalStatus(messageId, card.id, 'running');
    try {
      // 나눠진 내역은 조각마다 1건으로 편다(같은 splitGroup)
      const drafts = selected.flatMap((entry) => expandSplitEntry(entry));
      const ids = await addEntryDrafts(coupleId!, uid!, drafts);
      trackEntriesAdded('assistant', ids.length);
      invalidateEntries();
      patchCard(messageId, card.id, (c) =>
        c.kind === 'entryProposal' ? { ...c, status: 'done', savedCount: ids.length } : c
      );
    } catch (error) {
      console.error('[assistant] saving entries failed:', error);
      setProposalStatus(messageId, card.id, 'failed');
    }
  };

  const confirmEntryEdit = async (messageId: string, card: EntryEditProposalCardData) => {
    const selected = card.entries.filter((e) => e.selected);
    if (selected.length === 0) return;
    setProposalStatus(messageId, card.id, 'running');
    try {
      if (card.operation === 'delete') {
        await Promise.all(selected.map((entry) => deleteEntry(coupleId!, entry.id)));
      } else {
        await Promise.all(
          selected.map((entry) => {
            const { date, ...rest } = changesForEntry(entry, card.changes ?? {});
            if (date === undefined && Object.keys(rest).length === 0) return null;
            return updateEntry(
              coupleId!,
              entry.id,
              {
                ...rest,
                ...(date !== undefined && { date: Timestamp.fromDate(dayjs(date).toDate()) }),
              },
              // 카테고리를 바꾸면 AI 출처 표시를 지워 사용자가 정한 내역으로 만든다
              { clearCategorySource: rest.category !== undefined }
            );
          })
        );
      }
      invalidateEntries();
      patchCard(messageId, card.id, (c) =>
        c.kind === 'entryEditProposal' ? { ...c, status: 'done', doneCount: selected.length } : c
      );
    } catch (error) {
      console.error('[assistant] editing entries failed:', error);
      invalidateEntries();
      setProposalStatus(messageId, card.id, 'failed');
    }
  };

  const confirmCategory = async (messageId: string, card: CategoryProposalCardData) => {
    const fail = (errorCode?: CategoryProposalCardData['errorCode']) =>
      patchCard(messageId, card.id, (c) =>
        c.kind === 'categoryProposal' ? { ...c, status: 'failed', errorCode } : c
      );
    setProposalStatus(messageId, card.id, 'running');
    try {
      const categories = await loadCategories(true);
      if (card.mode === 'add') {
        const built = buildNewCategory(categories, categoryDraftSchema.parse(card.draft));
        if (!built.ok) {
          fail(built.error);
          return;
        }
        await addCategory(coupleId!, built.data);
      } else if (card.mode === 'delete') {
        // 이미 지워졌으면 할 일이 없다. 하위 카테고리는 함께 지워진다(설정 화면과 같다)
        if (categories.some((c) => c.id === card.categoryId)) {
          await deleteCategory(coupleId!, card.categoryId!);
        }
      } else {
        const current = categories.find((c) => c.id === card.categoryId);
        if (!current || !card.update) {
          fail('CATEGORY_NOT_FOUND');
          return;
        }
        if (
          card.update.name !== undefined &&
          card.update.name !== current.name &&
          findCategoryNameConflict(categories, { ...current, name: card.update.name }, current.id)
        ) {
          fail('DUPLICATE_NAME');
          return;
        }
        await updateCategory(coupleId!, current.id, card.update);
        // 이름을 바꿨으면 그 이름을 가리키던 분류 규칙도 따라 바꾼다(카테고리 설정 화면과 같다)
        // 규칙 따라가기는 기다리지 않는다(실패해도 카테고리 수정은 끝난 것으로 둔다)
        const rename = categoryRenameToFollow(categories, current.id, card.update.name);
        if (rename) void followRenameInAiPreferences(qc, coupleId, rename);
      }
      await qc.invalidateQueries({ queryKey: [CASHBOOK_CATEGORIES_QUERY_KEY, coupleId] });
      setProposalStatus(messageId, card.id, 'done');
    } catch (error) {
      // 규칙 위반(같은 이름 등)은 사유를 보여 주고, 그 밖의 오류는 다시 시도할 수 있게만 한다
      fail(error instanceof CashbookCategoryError ? error.code : undefined);
    }
  };

  const confirmRecurrence = async (messageId: string, card: RecurrenceProposalCardData) => {
    const fail = (errorCode?: RecurrenceProposalCardData['errorCode']) =>
      patchCard(messageId, card.id, (c) =>
        c.kind === 'recurrenceProposal' ? { ...c, status: 'failed', errorCode } : c
      );
    setProposalStatus(messageId, card.id, 'running');
    try {
      const categories = await loadCategories(true);
      if (card.newCategory) {
        const built = buildNewCategory(categories, categoryDraftSchema.parse(card.newCategory));
        if (!built.ok) {
          fail(built.error);
          return;
        }
        await addCategory(coupleId!, { ...built.data, recurrence: card.after });
      } else {
        const current = categories.find((c) => c.id === card.categoryId);
        if (!current) {
          fail('CATEGORY_NOT_FOUND');
          return;
        }
        await updateCategory(coupleId!, current.id, {
          recurrence: card.after,
          ...(card.moveFrom ? { subGroup: card.subGroup } : {}),
        });
      }
      trackFeature('recurrence', 'assistant');
      await qc.invalidateQueries({ queryKey: [CASHBOOK_CATEGORIES_QUERY_KEY, coupleId] });
      setProposalStatus(messageId, card.id, 'done');
    } catch (error) {
      console.error('[assistant] saving recurrence failed:', error);
      fail(error instanceof CashbookCategoryError ? error.code : undefined);
    }
  };

  const confirmAiSettings = async (
    messageId: string,
    card: Extract<AssistantCard, { kind: 'aiSettingsProposal' }>
  ) => {
    setProposalStatus(messageId, card.id, 'running');
    try {
      // 확인을 누르는 사이 설정이 바뀌었을 수 있어 지금 값에 적용한다
      const prefs = await fetchAiPreferences();
      const saved = await saveAiPreferences(applyAiSettingChanges(prefs, card.changes));
      qc.setQueryData([AI_PREFERENCES_QUERY_KEY, coupleId], saved);
      setProposalStatus(messageId, card.id, 'done');
    } catch (error) {
      console.error('[assistant] saving AI settings failed:', error);
      setProposalStatus(messageId, card.id, 'failed');
    }
  };

  const confirmBudgetDelete = async (messageId: string, card: BudgetProposalCardData) => {
    setProposalStatus(messageId, card.id, 'running');
    try {
      const plan = await getAnnualPlan(coupleId!, card.year);
      if (plan) {
        const items = await getPlanItems(coupleId!, plan.id);
        await Promise.all(
          items
            .filter((item) => item.categoryId === card.categoryId)
            .map((item) => deletePlanItem(coupleId!, plan.id, item.id))
        );
      }
      trackFeature('budget', 'assistant');
      qc.invalidateQueries({ queryKey: [ANNUAL_PLAN_QUERY_KEY, coupleId] });
      qc.invalidateQueries({ queryKey: [ANNUAL_PLAN_ITEMS_QUERY_KEY, coupleId] });
      qc.invalidateQueries({ queryKey: [MONTHLY_BUDGET_QUERY_KEY, coupleId] });
      setProposalStatus(messageId, card.id, 'done');
    } catch (error) {
      console.error('[assistant] deleting budget failed:', error);
      setProposalStatus(messageId, card.id, 'failed');
    }
  };

  const confirmBudget = async (messageId: string, card: BudgetProposalCardData) => {
    if (card.mode === 'delete') return confirmBudgetDelete(messageId, card);
    setProposalStatus(messageId, card.id, 'running');
    let categories: CashbookCategory[];
    let category: CashbookCategory | undefined;
    try {
      categories = await loadCategories(true);
      category = categories.find((c) => c.id === card.categoryId);
      if (!category) {
        setProposalStatus(messageId, card.id, 'failed');
        return;
      }
      await setCategoryBudget(coupleId!, {
        year: card.year,
        createdBy: uid!,
        category,
        amount: card.amount,
      });
      trackFeature('budget', 'assistant');
      qc.invalidateQueries({ queryKey: [ANNUAL_PLAN_QUERY_KEY, coupleId] });
      qc.invalidateQueries({ queryKey: [ANNUAL_PLAN_ITEMS_QUERY_KEY, coupleId] });
      qc.invalidateQueries({ queryKey: [MONTHLY_BUDGET_QUERY_KEY, coupleId] });
      setProposalStatus(messageId, card.id, 'done');
    } catch (error) {
      console.error('[assistant] saving budget failed:', error);
      setProposalStatus(messageId, card.id, 'failed');
      return;
    }

    // 예산은 하나씩 이어서 정한다: 정하고 나면 다음 카테고리를 묻는다
    if (category.group !== 'expense') return;
    try {
      const items = await loadPlanItems(card.year);
      appendReply(budgetQuestion(categories, items, category.id, 'budgetNext'));
    } catch (error) {
      console.error('[assistant] next budget question failed:', error);
    }
  };

  const undoSavedEntries = async (messageId: string, card: SavedEntriesCardData) => {
    const setStatus = (status: SavedEntriesCardData['status']) =>
      patchCard(messageId, card.id, (c) => (c.kind === 'savedEntries' ? { ...c, status } : c));
    setStatus('undoing');
    try {
      await Promise.all(card.entries.map((entry) => deleteEntry(coupleId!, entry.id)));
      setStatus('undone');
    } catch (error) {
      console.error('[assistant] undo failed:', error);
      setStatus('saved');
      toast.error(tToast('deleteFailed'));
    }
    invalidateEntries();
  };

  /** 카드의 버튼·스위치. 내역 수정(`editEntry`)은 폼을 여는 쪽이 `applyEntryEdit`으로 넘긴다. */
  const handleCardAction = async (
    messageId: string,
    cardId: string,
    action: AssistantCardAction
  ) => {
    if (!uid || !coupleId) return;
    const card = findCard(store.get(assistantStateAtom), uid, messageId, cardId);
    if (!card) return;

    if (card.kind === 'navigation') {
      if (action.type === 'go') {
        router.push(hrefForDestination(card.destination, { creatorUid: card.creatorUid }));
      }
      return;
    }
    if (card.kind === 'savedEntries') {
      if (action.type === 'undo' && card.status === 'saved') {
        await undoSavedEntries(messageId, card);
      }
      return;
    }
    if (card.kind === 'entryList') return;
    if (card.kind === 'forecastProposal' && action.type === 'go') {
      router.push(CASHBOOK_ROUTES.cashflow);
      return;
    }

    // 확인 카드: 대기 중이거나 실패한(다시 시도) 카드만 움직인다
    const actionable = card.status === 'pending' || card.status === 'failed';
    if (!actionable) return;

    if (action.type === 'cancel') {
      setProposalStatus(messageId, cardId, 'dismissed');
      return;
    }
    if (
      action.type === 'toggleEntry' &&
      (card.kind === 'entryProposal' || card.kind === 'entryEditProposal')
    ) {
      patchCard(messageId, cardId, (c) => {
        if (c.kind === 'entryProposal') {
          return {
            ...c,
            entries: c.entries.map((entry, index) =>
              index === action.index ? { ...entry, selected: action.selected } : entry
            ),
          };
        }
        if (c.kind === 'entryEditProposal') {
          return {
            ...c,
            entries: c.entries.map((entry, index) =>
              index === action.index ? { ...entry, selected: action.selected } : entry
            ),
          };
        }
        return c;
      });
      return;
    }
    if (action.type !== 'confirm') return;

    switch (card.kind) {
      case 'entryProposal':
        return confirmEntries(messageId, card);
      case 'entryEditProposal':
        return confirmEntryEdit(messageId, card);
      case 'categoryProposal':
        return confirmCategory(messageId, card);
      case 'aiSettingsProposal':
        return confirmAiSettings(messageId, card);
      case 'budgetProposal':
        return confirmBudget(messageId, card);
      case 'recurrenceProposal':
        return confirmRecurrence(messageId, card);
      case 'nudgeProposal':
        return confirmNudge(messageId, card);
      case 'forecastProposal':
        return confirmForecast(messageId, card);
    }
  };

  /**
   * 수정 폼에서 고친 내역을 카드에 반영한다.
   * 저장 카드면 저장된 내역도 함께 고치고, 확인 카드면 카드의 값만 바꾼다(아직 저장 전).
   */
  const applyEntryEdit = async (
    messageId: string,
    cardId: string,
    index: number,
    data: NewCashbookEntry
  ) => {
    if (!uid || !coupleId) return;
    const card = findCard(store.get(assistantStateAtom), uid, messageId, cardId);
    const edited = {
      type: data.type,
      amount: data.amount,
      category: data.category,
      description: data.description,
      date: dayjs(data.date.toDate()).format('YYYY-MM-DD'),
    };

    if (card?.kind === 'entryProposal') {
      patchCard(messageId, cardId, (c) =>
        c.kind === 'entryProposal'
          ? {
              ...c,
              entries: c.entries.map((entry, i) =>
                // 사람이 직접 고쳤으니 중복·송금 표시를 떼고 포함한다.
                // 카테고리를 바꿨으면 AI 출처 표시도 뗀다(사용자가 정한 내역이 된다).
                i === index
                  ? {
                      ...edited,
                      confidence: 1,
                      duplicate: null,
                      selected: true,
                      ...keptAfterEdit(entry, edited),
                    }
                  : entry
              ),
            }
          : c
      );
      return;
    }

    if (card?.kind === 'savedEntries' && card.status === 'saved') {
      const target = card.entries[index];
      if (!target) return;
      try {
        await updateEntry(
          coupleId,
          target.id,
          {
            type: data.type,
            amount: data.amount,
            category: data.category,
            description: data.description,
            date: data.date,
          },
          // 카테고리를 바꿨으면 AI 출처 표시를 지워 사용자가 정한 내역으로 만든다
          { clearCategorySource: data.category !== target.category }
        );
        patchCard(messageId, cardId, (c) =>
          c.kind === 'savedEntries'
            ? {
                ...c,
                entries: c.entries.map((entry, i) =>
                  i === index ? { ...edited, id: entry.id } : entry
                ),
              }
            : c
        );
        invalidateEntries();
      } catch (error) {
        console.error('[assistant] editing entry failed:', error);
        toast.error(tToast('updateFailed'));
      }
    }
  };

  /** 확인 카드의 나눠진 내역 조각을 바꾼다. null이면 나누지 않는다(보통 내역 한 건). */
  const applyEntrySplit = (
    messageId: string,
    cardId: string,
    index: number,
    split: EntrySplitProposal | null
  ) => {
    patchCard(messageId, cardId, (c) =>
      c.kind === 'entryProposal'
        ? {
            ...c,
            entries: c.entries.map((entry, i) =>
              i === index ? applySplitChange(entry, split) : entry
            ),
          }
        : c
    );
  };

  /** 따로 올린 영수증을 카드의 한 내역에 쓴다. 그 영수증으로 나눌 수 없으면 false. */
  const applyPendingReceipt = (messageId: string, cardId: string, index: number): boolean => {
    const card = uid ? findCard(store.get(assistantStateAtom), uid, messageId, cardId) : null;
    if (card?.kind !== 'entryProposal' || !card.pendingReceipt) return false;
    const target = card.entries[index];
    if (!target) return false;
    const next = applyReceiptToEntry(target, card.pendingReceipt);
    if (!next) return false;
    patchCard(messageId, cardId, (c) =>
      c.kind === 'entryProposal'
        ? {
            ...c,
            pendingReceipt: undefined,
            entries: c.entries.map((entry, i) => (i === index ? next : entry)),
          }
        : c
    );
    return true;
  };

  /** 따로 올린 영수증을 쓰지 않는다. */
  const dismissPendingReceipt = (messageId: string, cardId: string) => {
    patchCard(messageId, cardId, (c) =>
      c.kind === 'entryProposal' ? { ...c, pendingReceipt: undefined } : c
    );
  };

  return {
    applyPendingReceipt,
    dismissPendingReceipt,
    messages,
    send,
    retry,
    showAttachGuide,
    handleCardAction,
    applyEntryEdit,
    applyEntrySplit,
  };
}
