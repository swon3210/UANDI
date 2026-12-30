'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAtomValue } from 'jotai';
import { overlay } from 'overlay-kit';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import { BookOpen } from 'lucide-react';
import { Button, Sheet, EmptyState, Skeleton } from '@uandi/ui';
import { userAtom } from '@/stores/auth.store';
import {
  useCashbookEntriesInRange,
  useMonthlySummary,
  useFilteredEntries,
  matchesEntryFilter,
  expandCategoryNames,
  useGroupedEntries,
  useAddEntry,
  useUpdateEntry,
  useDeleteEntry,
  useSplitEntry,
  createDefaultFilterState,
  monthSelection,
  isDateSort,
  type CashbookFilterState,
} from '@/hooks/useCashbook';
import { useReadReceipt } from '@/hooks/useReadReceipt';
import { useCashbookCategories } from '@/hooks/useCashbookCategories';
import { useCoupleMemberMap, useCoupleMembers } from '@/hooks/useCoupleMembers';
import { useBudgetAlerts } from '@/hooks/useBudgetAlerts';
import { useIsMonthRuleSettled } from '@/hooks/useMonthStart';
import { useCurrency } from '@/hooks/useCurrency';
import { useDayPredictions, toPromptView } from '@/hooks/useDayPredictions';
import {
  useConfirmPrediction,
  useRejectPrediction,
  useDismissPrompt,
} from '@/hooks/usePredictions';
import { useRecurrencePrompts } from '@/hooks/useRecurrencePrompts';
import { useSsrSafeLocalStorage } from '@/hooks/useSsrSafeLocalStorage';
import { resolvePeriod, formatDay, isCurrentPeriod } from '@/utils/date';
import { monthCursorOf } from '@/lib/month-start';
import { getEntry } from '@/services/cashbook';
import {
  CASHBOOK_ROUTES,
  HISTORY_LINK_KEYS,
  parseHistoryLinkParams,
  type HistoryLinkParams,
} from '@/lib/cashbook-routes';
import { trackFeature } from '@/lib/analytics';
import { getHistoryStateToRestore, rememberHistoryState } from '@/lib/cashbook-tab-memory';
import { CashbookFilterBar } from '@/components/cashbook/CashbookFilterBar';
import { CashbookFilterSheet } from '@/components/cashbook/CashbookFilterSheet';
import { MonthlySummary } from '@/components/cashbook/MonthlySummary';
import { EntryList } from '@/components/cashbook/EntryList';
import { EntryCard } from '@/components/cashbook/EntryCard';
import { EntryForm } from '@/components/cashbook/EntryForm';
import { SplitEntrySheet } from '@/components/cashbook/SplitEntrySheet';
import { openConfirmDialog } from '@/components/shell/confirmDialog';
import { PredictionPromptList } from '@/components/cashbook/PredictionPromptList';
import type { PredictionPromptView } from '@/components/cashbook/PredictionPromptBox';
import { CashbookCalendar } from '@/components/cashbook/CashbookCalendar';
import { CashbookCalendarDayPanel } from '@/components/cashbook/CashbookCalendarDayPanel';
import { openQuickAddSheet } from '@/components/cashbook/QuickAddSheet';
import { HistoryViewToggle, type HistoryView } from '@/components/cashbook/HistoryViewToggle';
import { formatAmount } from '@/utils/currency';
import {
  buildCalendarDays,
  calendarDayKey,
  defaultSelectedDayKey,
} from '@/utils/cashbook-calendar';
import { SUB_GROUPS_BY_GROUP } from '@/constants/default-categories';
import { splitCategoryNames } from '@/utils/split-entry';
import type { CashbookEntry, CashbookEntryType, CashbookPrediction } from '@/types';

/**
 * 필터 시트를 쿼리 캐시의 최신 카테고리로 렌더한다.
 * overlay-kit은 open 시점의 props를 클로저로 캡처하므로, 카테고리 로드 전에 열면
 * 빈 목록이 고정되는 레이스가 있다. 시트 안에서 훅을 구독해 로드 완료 시 자동 갱신한다.
 */
function FilterSheetContent({
  coupleId,
  initial,
  onApply,
  onClose,
}: {
  coupleId: string | null;
  initial: CashbookFilterState;
  onApply: (next: CashbookFilterState) => void;
  onClose: () => void;
}) {
  const { data: categories } = useCashbookCategories(coupleId);
  const { data: members } = useCoupleMembers(coupleId);
  return (
    <CashbookFilterSheet
      categories={categories ?? []}
      members={(members ?? []).map((m) => ({
        uid: m.uid,
        displayName: m.displayName,
        photoURL: m.photoURL,
      }))}
      initial={initial}
      onApply={onApply}
      onClose={onClose}
    />
  );
}

/**
 * 딥링크 파라미터를 초기 필터 상태로 변환한다. 파라미터가 없으면 기본 상태(이번 달·무필터)를 그대로 쓴다.
 * 쿼리 형식과 링크 생성은 `@/lib/cashbook-routes`(buildHistoryHref)가 기준이다.
 */
function filterFromLink(link: HistoryLinkParams): CashbookFilterState {
  const base = createDefaultFilterState();
  if (link.category) base.selectedCategoryNames = [link.category];
  if (link.categories) base.selectedCategoryNames = link.categories;
  if (link.month) base.period = { mode: 'month', ...link.month };
  if (link.range) base.period = { mode: 'custom', ...link.range };
  if (link.type) base.selectedTypes = [link.type];
  if (link.keyword) base.keyword = link.keyword;
  if (link.creator) base.selectedCreatorUids = [link.creator];
  // 달력 딥링크(date)는 그 날이 든 기간을 월 모드로 연다 — month·range 보다 우선
  if (link.date) {
    base.period = monthSelection(monthCursorOf(dayjs(link.date).toDate()));
  }
  return base;
}

const HISTORY_VIEW_STORAGE_KEY = 'cashbook.history.view';

export default function CashbookPage() {
  const t = useTranslations('cashbook');
  const tRec = useTranslations('cashbook.recurrence');
  const monthlyDay = (day: number) => tRec('monthlyDay', { day });
  const user = useAtomValue(userAtom);
  const coupleId = user?.coupleId ?? null;
  const uid = user?.uid ?? '';

  const searchParams = useSearchParams();
  // 딥링크 파라미터는 최초 렌더에서 한 번만 초기 필터로 반영한다(이후엔 사용자 조작이 소스).
  const [initialLink] = useState(() => parseHistoryLinkParams(searchParams));
  // 하단 탭으로 돌아왔으면 보던 기간·필터·보기를 되살린다(cashbook-bottom-nav.md).
  const [restored] = useState(() => getHistoryStateToRestore(uid));
  const [filter, setFilter] = useState<CashbookFilterState>(
    () => restored?.filter ?? filterFromLink(initialLink)
  );

  // 보기(목록 | 달력) — 마지막으로 쓴 보기를 기억하고, 딥링크가 있으면 이번 방문에서만 그 값이 이긴다.
  // 명세: docs/pages/inner/cashbook-calendar.md
  const [storedView, setStoredView] = useSsrSafeLocalStorage<HistoryView>(
    HISTORY_VIEW_STORAGE_KEY,
    'list'
  );
  const [linkView, setLinkView] = useState<HistoryView | null>(
    restored ? restored.linkView : initialLink.date ? 'calendar' : (initialLink.view ?? null)
  );
  // 달력은 월 모드에서만 뜬다.
  const view: HistoryView =
    (linkView ?? storedView) === 'calendar' && filter.period.mode === 'month' ? 'calendar' : 'list';
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(
    restored?.selectedDayKey ?? initialLink.date ?? null
  );
  // 탭 이동용 모듈 상태(React 밖)를 화면 상태에 맞춘다
  useEffect(() => {
    rememberHistoryState(uid, { filter, linkView, selectedDayKey });
  }, [uid, filter, linkView, selectedDayKey]);
  const range = useMemo(() => resolvePeriod(filter.period), [filter.period]);

  const isFilterActive =
    filter.selectedTypes.length > 0 ||
    filter.selectedCategoryNames.length > 0 ||
    filter.selectedCreatorUids.length > 0 ||
    filter.keyword.trim() !== '';

  const activeFilterCount =
    (filter.selectedTypes.length > 0 ? 1 : 0) +
    (filter.selectedCategoryNames.length > 0 ? 1 : 0) +
    (filter.selectedCreatorUids.length > 0 ? 1 : 0) +
    (filter.keyword.trim() !== '' ? 1 : 0);

  const { data: entries, isLoading: entriesLoading } = useCashbookEntriesInRange(
    coupleId,
    range.start,
    range.end
  );
  const { data: categories, isLoading: categoriesLoading } = useCashbookCategories(coupleId);
  const memberMap = useCoupleMemberMap(coupleId);
  const isLoading = entriesLoading || categoriesLoading;
  const summary = useMonthlySummary(entries);
  // 대분류를 고르면 하위 소분류 내역도 함께 보이도록 이름을 펼쳐서 넘긴다.
  const effectiveCategoryNames = useMemo(
    () => expandCategoryNames(filter.selectedCategoryNames, categories),
    [filter.selectedCategoryNames, categories]
  );
  const filterCriteria = useMemo(
    () => ({
      selectedTypes: filter.selectedTypes,
      selectedCategoryNames: effectiveCategoryNames,
      selectedCreatorUids: filter.selectedCreatorUids,
      keyword: filter.keyword,
    }),
    [filter.selectedTypes, effectiveCategoryNames, filter.selectedCreatorUids, filter.keyword]
  );
  const filteredEntries = useFilteredEntries(entries, filterCriteria);
  const filterSummary = useMonthlySummary(filteredEntries);
  const groups = useGroupedEntries(filteredEntries, filter.sort);

  // 예산 알림 토스트는 항상 현재 기간 기준(신규 내역 기본 날짜=오늘).
  const now = useMemo(() => dayjs(), []);
  const { notifyTransition } = useBudgetAlerts(coupleId);

  // 인라인 월 이동 스테퍼는 month 모드일 때만 노출되며, 이번 달 이후로는 이동 불가.
  const canGoNext =
    filter.period.mode === 'month' &&
    !isCurrentPeriod('monthly', dayjs(new Date(filter.period.year, filter.period.month, 1)));

  const handlePrevMonth = () => {
    if (filter.period.mode !== 'month') return;
    const prev = dayjs(new Date(filter.period.year, filter.period.month, 1)).subtract(1, 'month');
    setFilter((f) => ({ ...f, period: monthSelection(prev) }));
  };

  const handleNextMonth = () => {
    if (filter.period.mode !== 'month' || !canGoNext) return;
    const next = dayjs(new Date(filter.period.year, filter.period.month, 1)).add(1, 'month');
    setFilter((f) => ({ ...f, period: monthSelection(next) }));
  };

  const changeView = (next: HistoryView) => {
    setLinkView(null);
    setStoredView(next);
  };

  // 달력 보기에서 기간을 월이 아닌 것으로 바꾸면 목록으로 돌아간다.
  const handleFilterApply = (next: CashbookFilterState) => {
    setFilter(next);
    if (view === 'calendar' && next.period.mode !== 'month') changeView('list');
  };

  // 월 모드가 아닌 기간에서 달력으로 바꾸면 그 범위의 마지막 달(오늘을 넘지 않는 달)로 전환한다.
  const handleViewChange = (next: HistoryView) => {
    if (next === 'calendar') trackFeature('calendar_view', 'screen');
    if (next === 'calendar' && filter.period.mode !== 'month') {
      const rangeEnd = dayjs(range.end);
      const lastDay = rangeEnd.isAfter(now) ? now : rangeEnd;
      setFilter((f) => ({ ...f, period: monthSelection(monthCursorOf(lastDay.toDate())) }));
    }
    changeView(next);
  };

  const openFilterSheet = () => {
    overlay.open(({ isOpen, close, unmount }) => (
      <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
        <FilterSheetContent
          coupleId={coupleId}
          initial={filter}
          onApply={handleFilterApply}
          onClose={() => {
            close();
            setTimeout(unmount, 300);
          }}
        />
      </Sheet>
    ));
  };

  const handleAllFiltersReset = () => {
    setFilter(createDefaultFilterState());
  };

  const addMutation = useAddEntry(coupleId, 'history');
  const updateMutation = useUpdateEntry(coupleId);
  const deleteMutation = useDeleteEntry(coupleId);
  const splitMutation = useSplitEntry(coupleId);
  const readReceipt = useReadReceipt();
  const currency = useCurrency();

  const confirmPredictionMutation = useConfirmPrediction(coupleId);
  const rejectPredictionMutation = useRejectPrediction(coupleId);
  const dismissPromptMutation = useDismissPrompt(coupleId);

  // 표시 기간의 '오늘 이후' 미확정 예측을 날짜별로 묶는다(SYNC-02).
  const promptsByDate = useDayPredictions(coupleId, range.start, range.end);
  // 카테고리 정기 발생을 같은 화면의 "예상 수입/지출" 프롬프트로 읽기 시점에 파생(Phase 4).
  const recurrencePromptsByDate = useRecurrencePrompts(coupleId, range);
  const predictionById = useMemo(() => {
    const m = new Map<string, CashbookPrediction>();
    for (const list of promptsByDate.values()) for (const p of list) m.set(p.id, p);
    return m;
  }, [promptsByDate]);

  const categoryMap = useMemo(
    () => new Map((categories ?? []).map((c) => [c.name, c])),
    [categories]
  );

  // 예상 수입/지출 프롬프트(doc 기반 + 정기 발생 파생)를 날짜별로 묶는다. 내역과 같은 필터를 적용한다.
  const promptViewsByDate = useMemo(() => {
    const map = new Map<string, PredictionPromptView[]>();
    const pushViews = (key: string, allViews: PredictionPromptView[]) => {
      const views = allViews.filter((v) => matchesEntryFilter(v, filterCriteria));
      if (views.length === 0) return;
      map.set(key, [...(map.get(key) ?? []), ...views]);
    };
    for (const [key, preds] of promptsByDate)
      pushViews(
        key,
        preds.map((p) => toPromptView(p, monthlyDay))
      );
    for (const [key, views] of recurrencePromptsByDate) pushViews(key, views);
    return map;
    // monthlyDay 는 매 렌더 새로 만들어지는 번역 래퍼라 deps 에서 뺀다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptsByDate, recurrencePromptsByDate, filterCriteria]);

  // 날짜 정렬 모드에서 거래 그룹 + 예측 프롬프트를 같은 날짜로 합친다.
  const daySections = useMemo(() => {
    if (!isDateSort(filter.sort)) return [];
    const map = new Map<
      string,
      { date: Date; entries: CashbookEntry[]; promptViews: PredictionPromptView[] }
    >();
    for (const g of groups) {
      map.set(dayjs(g.date).format('YYYY-MM-DD'), {
        date: g.date,
        entries: g.entries,
        promptViews: [],
      });
    }
    for (const [key, views] of promptViewsByDate) {
      const existing = map.get(key);
      if (existing) existing.promptViews.push(...views);
      else map.set(key, { date: dayjs(key).toDate(), entries: [], promptViews: [...views] });
    }
    const dir = filter.sort === 'latest' ? -1 : 1;
    return [...map.values()].sort((a, b) => (a.date.getTime() - b.date.getTime()) * dir);
  }, [groups, promptViewsByDate, filter.sort]);

  // 달력 보기: 보고 있는 구간의 날짜 칸(필터된 내역·예정 기준)과 선택한 날.
  const calendarDays = useMemo(
    () =>
      view === 'calendar'
        ? buildCalendarDays(range.start, range.end, filteredEntries, promptViewsByDate)
        : [],
    [view, range, filteredEntries, promptViewsByDate]
  );
  const todayKey = calendarDayKey(now.toDate());
  // 선택한 날이 보고 있는 달 밖이면(월 이동 등) 기본 규칙으로 다시 고른다.
  const selectedDay =
    calendarDays.find((d) => d.key === selectedDayKey) ??
    calendarDays.find((d) => d.key === defaultSelectedDayKey(calendarDays, todayKey)) ??
    null;

  const handleAdd = (prefill?: {
    type?: CashbookEntryType;
    amount?: number;
    category?: string;
    description?: string;
    date?: string;
  }) => {
    overlay.open(({ isOpen, close, unmount }) => (
      <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
        <EntryForm
          categories={categories ?? []}
          coupleId={coupleId}
          createdBy={uid}
          prefill={prefill}
          onSubmit={(data) => addMutation.mutate(data, { onSuccess: () => notifyTransition(data) })}
          onClose={() => {
            close();
            setTimeout(unmount, 300);
          }}
        />
      </Sheet>
    ));
  };

  // 딥링크 파라미터는 초기 필터로 반영한 뒤 URL에서 제거한다.
  // (새로고침/뒤로가기 시 사용자가 바꾼 필터가 옛 파라미터로 되돌아가지 않도록)
  // 한 달 시작일이 확정되기 전에 지우면, 규칙이 바뀌어 화면을 다시 그릴 때 딥링크를 잃는다.
  const isRuleSettled = useIsMonthRuleSettled();
  useEffect(() => {
    if (!isRuleSettled) return;
    if (HISTORY_LINK_KEYS.some((key) => searchParams.get(key))) {
      window.history.replaceState(null, '', CASHBOOK_ROUTES.history);
    }
    // 최초 1회만 정리하면 충분(초기 상태는 이미 반영됨)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRuleSettled]);

  // 푸시 알림 딥링크(quickAdd=1)로 진입하면 prefill된 추가 시트를 1회 자동으로 연다.
  // 카테고리 로드 후 열어야 prefill 카테고리가 선택되므로 categories를 기다린다.
  // 외부 트리거(URL)에 반응하는 일회성 동작이라 effect + ref 가드를 사용한다.
  const quickAddHandledRef = useRef(false);
  useEffect(() => {
    if (quickAddHandledRef.current) return;
    if (searchParams.get('quickAdd') !== '1') return;
    if (!categories) return;
    quickAddHandledRef.current = true;

    const qaType = searchParams.get('qaType');
    const type: CashbookEntryType = qaType === 'income' ? 'income' : 'expense';
    const amountRaw = searchParams.get('qaAmount');
    const amount = amountRaw && Number.isFinite(Number(amountRaw)) ? Number(amountRaw) : undefined;

    handleAdd({
      type,
      category: searchParams.get('qaCategory') ?? undefined,
      amount,
    });

    // 새로고침/뒤로가기 시 시트가 다시 열리지 않도록 쿼리 제거
    window.history.replaceState(null, '', CASHBOOK_ROUTES.history);
    // handleAdd는 매 렌더 새로 생성되어 deps에서 제외(일회성 가드로 충분)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, categories]);

  // 내역 나누기 시트(docs/pages/inner/cashbook-split.md). 수정 시트의 [여러 카테고리로 나누기]에서 연다.
  const handleSplit = (entry: CashbookEntry) => {
    // 같은 이름이 공통·개인에 함께 있을 수 있어 이름으로 한 번만 남긴다
    // 수정 시트의 카테고리 칩과 같은 순서(세부 구분 → 정렬 순서)로 늘어놓는다
    const categoryNames = splitCategoryNames(
      categories ?? [],
      entry.type,
      SUB_GROUPS_BY_GROUP[entry.type]
    );
    overlay.open(({ isOpen, close, unmount }) => {
      const closeSheet = () => {
        close();
        setTimeout(unmount, 300);
      };
      return (
        <Sheet open={isOpen} onOpenChange={(open) => !open && closeSheet()}>
          <SplitEntrySheet
            entry={{
              type: entry.type,
              amount: entry.amount,
              category: entry.category,
              description: entry.description ?? '',
              date: entry.date.toDate(),
            }}
            categoryNames={categoryNames}
            currency={currency}
            onReadReceipt={(files) =>
              readReceipt({
                files,
                type: entry.type,
                categories: categories ?? [],
                description: entry.description,
              })
            }
            onSubmit={(parts) => {
              splitMutation.mutate({ entry, parts });
              closeSheet();
            }}
            onClose={closeSheet}
          />
        </Sheet>
      );
    });
  };

  const handleEntryClick = (entry: CashbookEntry) => {
    overlay.open(({ isOpen, close, unmount }) => (
      <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
        <EntryForm
          categories={categories ?? []}
          coupleId={coupleId}
          editingEntry={entry}
          createdBy={uid}
          onSubmit={(data) => {
            updateMutation.mutate({
              entryId: entry.id,
              data: {
                type: data.type,
                amount: data.amount,
                category: data.category,
                description: data.description,
                date: data.date,
              },
              categoryChanged: data.category !== entry.category,
            });
          }}
          onDelete={async () => {
            const confirmed = await openConfirmDialog({
              title: t('entryForm.deleteConfirmTitle'),
              description: t('entryForm.deleteConfirmDescription'),
              cancelLabel: t('entryForm.cancel'),
              confirmLabel: t('entryForm.delete'),
            });
            if (confirmed) deleteMutation.mutate(entry.id);
            return confirmed;
          }}
          onSplit={() => handleSplit(entry)}
          onClose={() => {
            close();
            setTimeout(unmount, 300);
          }}
        />
      </Sheet>
    ));
  };

  // 기록 완료 푸시 딥링크(entryId)로 진입하면 해당 내역의 편집 시트를 1회 연다.
  // 현재 조회 범위 밖(지난달 catch-up)일 수 있어 문서를 직접 읽는다 — quickAdd와 같은 일회성 URL 트리거 패턴.
  // docs/pages/inner/cashbook-recurring-auto-record.md 「UI 구성 5」
  const entryLinkHandledRef = useRef(false);
  useEffect(() => {
    if (entryLinkHandledRef.current) return;
    const entryId = searchParams.get('entryId');
    if (!entryId || !coupleId || !categories) return;
    entryLinkHandledRef.current = true;

    // 새로고침/뒤로가기 시 시트가 다시 열리지 않도록 쿼리 제거
    window.history.replaceState(null, '', CASHBOOK_ROUTES.history);
    getEntry(coupleId, entryId)
      .then((entry) => {
        if (entry) handleEntryClick(entry);
        else toast.error(t('entryLink.notFound'));
      })
      .catch(() => toast.error(t('entryLink.loadFailed')));
    // handleEntryClick은 매 렌더 새로 생성되어 deps에서 제외(일회성 가드로 충분)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, coupleId, categories]);

  // 정기 발생 파생(kind === 'recurrence') 프롬프트는 표시만 하고 액션 버튼이 없으므로
  // 아래 핸들러들은 doc 기반 예측에서만 호출된다.

  // ✓ 추가: doc 예측을 정식 거래로 확정(SYNC-03).
  const handlePromptConfirm = (view: PredictionPromptView) => {
    const p = predictionById.get(view.id);
    if (p) confirmPredictionMutation.mutate({ prediction: p });
  };

  // ✗ 아니오: calendar 출처는 프롬프트만 닫고(캘린더 잔존, SYNC-04), auto 출처는 거절(양쪽 제거).
  const handlePromptReject = (view: PredictionPromptView) => {
    const p = predictionById.get(view.id);
    if (!p) return;
    if (p.source === 'calendar') dismissPromptMutation.mutate(p.id);
    else rejectPredictionMutation.mutate(p.id);
  };

  // ✎ 수정 후 추가: EntryForm을 prefill로 열어 수정값으로 확정(시나리오 E).
  const handlePromptEdit = (view: PredictionPromptView) => {
    const p = predictionById.get(view.id);
    if (!p) return;
    overlay.open(({ isOpen, close, unmount }) => (
      <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
        <EntryForm
          categories={categories ?? []}
          coupleId={coupleId}
          createdBy={uid}
          title={t('history.editThenAdd')}
          prefill={{
            type: p.type,
            amount: p.amount,
            category: p.category,
            description: p.description,
            date: dayjs(p.date.toDate()).format('YYYY-MM-DD'),
          }}
          onSubmit={(data) =>
            confirmPredictionMutation.mutate({
              prediction: p,
              override: {
                type: data.type,
                amount: data.amount,
                category: data.category,
                description: data.description,
                date: data.date,
              },
            })
          }
          onClose={() => {
            close();
            setTimeout(unmount, 300);
          }}
        />
      </Sheet>
    ));
  };

  const listEmptyState = isFilterActive ? (
    <EmptyState
      icon={<BookOpen size={48} className="text-muted-foreground" />}
      title={t('history.noMatchTitle')}
      description={t('history.noMatchDescription')}
      action={
        <Button variant="outline" onClick={handleAllFiltersReset}>
          {t('history.resetFilters')}
        </Button>
      }
    />
  ) : (
    <EmptyState
      icon={<BookOpen size={48} className="text-muted-foreground" />}
      title={t('history.emptyTitle')}
      description={t('history.emptyDescription')}
      action={
        <Button onClick={() => handleAdd()} data-testid="empty-add-entry-button">
          {t('history.add')}
        </Button>
      }
    />
  );

  return (
    <main className="flex-1 max-w-md mx-auto w-full px-4 pt-4 pb-[var(--fab-clearance)]">
      <div className="mb-3">
        <HistoryViewToggle value={view} onChange={handleViewChange} />
      </div>
      <div>
        <CashbookFilterBar
          period={filter.period}
          periodLabel={range.label}
          rangeLabel={range.rangeLabel}
          activeCount={activeFilterCount}
          canGoNext={canGoNext}
          hideSort={view === 'calendar'}
          sort={filter.sort}
          onSortChange={(sort) => setFilter((f) => ({ ...f, sort }))}
          onPrevMonth={handlePrevMonth}
          onNextMonth={handleNextMonth}
          onOpen={openFilterSheet}
        />
      </div>

      {isLoading ? (
        <div className="mt-4 space-y-4">
          <Skeleton className="h-[108px] rounded-xl" />
          {view === 'calendar' ? (
            <Skeleton className="h-[340px] rounded-xl" />
          ) : (
            <>
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-16 rounded-lg" />
              <Skeleton className="h-16 rounded-lg" />
              <Skeleton className="h-16 rounded-lg" />
            </>
          )}
        </div>
      ) : (
        <>
          <div className="mt-4">
            <MonthlySummary
              income={summary.income}
              expense={summary.expense}
              balance={summary.balance}
            />
            {isFilterActive && (
              <div
                data-testid="filter-result-summary"
                className="mt-1.5 flex items-center justify-between rounded-md bg-muted/60 px-3 py-1.5 text-xs"
              >
                <span className="text-muted-foreground">
                  {t('history.filterResult', { count: filteredEntries.length })}
                </span>
                <span className="flex items-center gap-2 tabular-nums">
                  {filterSummary.income > 0 && (
                    <span className="text-income">
                      {formatAmount(filterSummary.income, 'income')}
                    </span>
                  )}
                  {filterSummary.expense > 0 && (
                    <span className="text-expense">
                      {formatAmount(filterSummary.expense, 'expense')}
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>

          {view === 'calendar' ? (
            <div className="mt-4 space-y-4">
              <CashbookCalendar
                days={calendarDays}
                selectedKey={selectedDay?.key ?? null}
                todayKey={todayKey}
                onSelect={setSelectedDayKey}
              />
              {isFilterActive && filteredEntries.length === 0 && promptViewsByDate.size === 0 ? (
                listEmptyState
              ) : (
                <CashbookCalendarDayPanel
                  day={selectedDay}
                  categories={categoryMap}
                  members={memberMap}
                  onEntryClick={handleEntryClick}
                  onAdd={(key) => openQuickAddSheet({ defaultDate: key })}
                  onPromptConfirm={handlePromptConfirm}
                  onPromptReject={handlePromptReject}
                  onPromptEdit={handlePromptEdit}
                />
              )}
            </div>
          ) : (
            <div className="mt-6">
              {isDateSort(filter.sort) ? (
                daySections.length > 0 ? (
                  <div className="space-y-5">
                    {daySections.map((s) => (
                      <div key={dayjs(s.date).format('YYYY-MM-DD')}>
                        <div className="mb-2 px-1 text-xs font-medium text-muted-foreground">
                          {formatDay(s.date)}
                        </div>
                        {s.promptViews.length > 0 && (
                          <div className="mb-2">
                            <PredictionPromptList
                              prompts={s.promptViews}
                              onConfirm={handlePromptConfirm}
                              onReject={handlePromptReject}
                              onEdit={handlePromptEdit}
                            />
                          </div>
                        )}
                        <div className="space-y-2">
                          {s.entries.map((entry) => (
                            <EntryCard
                              key={entry.id}
                              entry={entry}
                              category={categoryMap.get(entry.category)}
                              onClick={handleEntryClick}
                              author={memberMap.get(entry.createdBy)}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  listEmptyState
                )
              ) : groups.length > 0 ? (
                <EntryList
                  groups={groups}
                  categories={categories ?? []}
                  onEntryClick={handleEntryClick}
                  showDateHeaders={false}
                  members={memberMap}
                />
              ) : (
                listEmptyState
              )}
            </div>
          )}
        </>
      )}
    </main>
  );
}
