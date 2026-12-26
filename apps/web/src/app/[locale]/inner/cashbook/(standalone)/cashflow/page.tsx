'use client';

import { Suspense, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { useAtomValue } from 'jotai';
import { overlay } from 'overlay-kit';
import { Sheet } from '@uandi/ui';
import { useCategoryLabels } from '@/i18n/cashbook-labels';
import { userAtom } from '@/stores/auth.store';
import { useForecast } from '@/hooks/useForecast';
import { useForecastDate } from '@/hooks/useForecastDate';
import { useSetBalanceAnchor } from '@/hooks/useCashflowSettings';
import { usePlanMutations, type PlanInput } from '@/hooks/usePredictions';
import {
  useRecurrenceSuggestions,
  useMoveRecurrenceToNewCategory,
} from '@/hooks/useRecurrenceSuggestions';
import { PageHeader } from '@/components/shell/PageHeader';
import { ForecastSummaryCard } from '@/components/cashbook/forecast/ForecastSummaryCard';
import { ForecastDateSheet } from '@/components/cashbook/forecast/ForecastDateSheet';
import { ForecastMonthStrip } from '@/components/cashbook/forecast/ForecastMonthStrip';
import {
  ForecastUpcomingList,
  type ForecastItemView,
} from '@/components/cashbook/forecast/ForecastUpcomingList';
import {
  ForecastPlanForm,
  type PlanFormCategory,
  type PlanFormValue,
} from '@/components/cashbook/forecast/ForecastPlanForm';
import { ForecastBalanceForm } from '@/components/cashbook/forecast/ForecastBalanceForm';
import { ForecastSkeleton } from '@/components/cashbook/forecast/ForecastSkeleton';
import {
  RecurrenceSuggestionCard,
  type RecurrenceSuggestionView,
} from '@/components/cashbook/RecurrenceSuggestionCard';
import { CategoryForm } from '@/components/cashbook/CategoryForm';
import { viewForecast } from '@/utils/forecast';
import { recurrenceSubGroupFor } from '@/constants/default-categories';
import { buildRecurrencePayload } from '@/utils/recurrence-form';
import type { CashbookCategory } from '@/types';

/** 시트를 닫고 애니메이션이 끝난 뒤 오버레이를 걷어낸다. */
const SHEET_EXIT_MS = 300;

/**
 * 'move' 제안 수락 시트: 변동 카테고리의 반복 패턴을 새 고정 지출/정기 수입 카테고리로 옮긴다.
 * overlay-kit은 React 트리에서 분리된 위치에 렌더돼 서버 상태 쿼리가 안정적으로 resolve되지 않으므로,
 * 목록(takenNames·sortOrder)은 props로 주입하고 저장 mutation만 내부에서 쓴다.
 */
function MoveSuggestionSheetContent({
  coupleId,
  suggestion,
  source,
  takenNames,
  sortOrder,
  onClose,
}: {
  coupleId: string | null;
  suggestion: RecurrenceSuggestionView;
  source?: Pick<CashbookCategory, 'icon' | 'color'>;
  takenNames: string[];
  sortOrder: number;
  onClose: () => void;
}) {
  const tCf = useTranslations('cashbook.cashflow');
  const tForm = useTranslations('cashbook.categoryForm');
  const labels = useCategoryLabels();
  const moveMutation = useMoveRecurrenceToNewCategory(coupleId);
  const targetSubGroup = recurrenceSubGroupFor(suggestion.type);

  return (
    <CategoryForm
      group={suggestion.type}
      lockedSubGroup={targetSubGroup}
      title={tForm('makeTitle', { subGroup: labels.subGroup(targetSubGroup) })}
      takenNames={takenNames}
      initialValues={{
        icon: source?.icon,
        color: source?.color,
        description: tCf('movedDescription', {
          name: suggestion.categoryName,
          schedule: suggestion.scheduleLabel,
        }),
        recurrence: {
          enabled: true,
          kind: 'dayOfMonth',
          dayOfMonth: suggestion.dayOfMonth,
          expectedAmount: suggestion.amount > 0 ? suggestion.amount : null,
        },
      }}
      onSubmit={async (data) => {
        await moveMutation.mutateAsync({
          suggestion,
          category: {
            name: data.name,
            icon: data.icon,
            color: data.color,
            description: data.description,
            examples: data.examples,
            sortOrder,
            recurrence: buildRecurrencePayload(data.recurrence),
          },
        });
      }}
      onClose={onClose}
    />
  );
}

/**
 * 현금흐름 — 앞으로의 돈. "이대로 가면 언제, 얼마가 남아?"
 * 명세: docs/pages/inner/cashbook-forecast.md
 */
export default function CashflowPage() {
  const t = useTranslations('cashbook.cashflow');

  return (
    <div className="flex min-h-screen flex-col">
      <PageHeader title={t('title')} data-testid="cashflow-header" />

      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-[var(--fab-clearance)] pt-4">
        {/* 고른 날을 URL 쿼리(useSearchParams)로 읽으므로 Suspense 경계가 필요하다 */}
        <Suspense fallback={<ForecastSkeleton />}>
          <CashflowContent />
        </Suspense>
      </main>
    </div>
  );
}

function CashflowContent() {
  const user = useAtomValue(userAtom);
  const coupleId = user?.coupleId ?? null;
  const uid = user?.uid ?? null;

  const { forecast, today, horizonLast, categories, plansById, isLoading } = useForecast(coupleId);
  const [dateKey, selectDate] = useForecastDate(today);
  const setBalance = useSetBalanceAnchor(coupleId, uid);
  const plans = usePlanMutations(coupleId);
  const {
    suggestions,
    accept: acceptSuggestion,
    dismiss: dismissSuggestion,
  } = useRecurrenceSuggestions(coupleId);

  const planCategories = useMemo<PlanFormCategory[]>(
    () =>
      categories
        .filter(
          (c): c is CashbookCategory & { group: 'income' | 'expense' } =>
            c.group === 'income' || c.group === 'expense'
        )
        .map((c) => ({ name: c.name, group: c.group })),
    [categories]
  );

  const view = useMemo(
    () => (forecast ? viewForecast(forecast, dateKey) : null),
    [forecast, dateKey]
  );

  const items = useMemo<ForecastItemView[]>(() => {
    if (!view) return [];
    const meta = new Map<string, { icon: string; color: string }>();
    for (const c of categories) {
      if (!meta.has(c.name)) meta.set(c.name, { icon: c.icon, color: c.color });
    }
    return view.items.map((it) => ({ ...it, ...meta.get(it.category) }));
  }, [view, categories]);

  const closeLater = (close: () => void, unmount: () => void) => {
    close();
    setTimeout(unmount, SHEET_EXIT_MS);
  };

  const openDate = () => {
    if (!forecast || !view) return;
    overlay.open(({ isOpen, close, unmount }) => (
      <Sheet open={isOpen} onOpenChange={(open) => !open && closeLater(close, unmount)}>
        <ForecastDateSheet
          forecast={forecast}
          initialKey={view.key}
          onSelect={selectDate}
          onDone={() => closeLater(close, unmount)}
        />
      </Sheet>
    ));
  };

  const openBalance = () => {
    const initialAmount = forecast?.mode === 'balance' ? forecast.todayBalance : undefined;
    overlay.open(({ isOpen, close, unmount }) => (
      <Sheet open={isOpen} onOpenChange={(open) => !open && closeLater(close, unmount)}>
        <ForecastBalanceForm
          initialAmount={initialAmount}
          onSubmit={async (amount) => {
            await setBalance.mutateAsync(amount);
            closeLater(close, unmount);
          }}
        />
      </Sheet>
    ));
  };

  const toPlanInput = (v: PlanFormValue): PlanInput => ({
    type: v.type,
    name: v.name,
    amount: v.amount,
    date: v.date,
    category: v.category,
  });

  const openPlan = (item: ForecastItemView) => {
    const original = plansById.get(item.id);
    if (!original) return;

    overlay.open(({ isOpen, close, unmount }) => (
      <Sheet open={isOpen} onOpenChange={(open) => !open && closeLater(close, unmount)}>
        <ForecastPlanForm
          initial={{
            type: original.type,
            name: original.description,
            amount: original.amount,
            date: original.date.toDate(),
            category: original.category,
          }}
          categories={planCategories}
          today={today}
          horizonLast={horizonLast}
          onSubmit={async (value) => {
            await plans.update.mutateAsync({ id: original.id, plan: toPlanInput(value) });
            closeLater(close, unmount);
          }}
          onDelete={async () => {
            await plans.remove.mutateAsync(original.id);
            closeLater(close, unmount);
          }}
        />
      </Sheet>
    ));
  };

  const openMoveSuggestion = (s: RecurrenceSuggestionView) => {
    // 내역은 카테고리 이름으로 연결되므로 같은 group 안에서는 이름이 겹치면 안 된다.
    const takenNames = categories.filter((c) => c.group === s.type).map((c) => c.name);
    const sortOrder = categories.filter(
      (c) => c.group === s.type && c.parentCategoryId === null
    ).length;
    const source = categories.find((c) => c.id === s.categoryId);
    overlay.open(({ isOpen, close, unmount }) => (
      <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
        <MoveSuggestionSheetContent
          coupleId={coupleId}
          suggestion={s}
          source={source}
          takenNames={takenNames}
          sortOrder={sortOrder}
          onClose={() => closeLater(close, unmount)}
        />
      </Sheet>
    ));
  };

  if (isLoading || !forecast || !view) return <ForecastSkeleton />;

  return (
    <div className="space-y-4">
      <ForecastSummaryCard
        forecast={forecast}
        view={view}
        today={today}
        onDateClick={openDate}
        onBalanceClick={openBalance}
      />

      <ForecastMonthStrip
        months={forecast.months}
        mode={forecast.mode}
        selectedKey={view.key}
        onSelect={selectDate}
      />

      {suggestions.length > 0 && (
        <div className="space-y-2" data-testid="recurrence-suggestion-list">
          {suggestions.map((s) => (
            <RecurrenceSuggestionCard
              key={s.categoryId}
              suggestion={s}
              onAccept={() => (s.kind === 'move' ? openMoveSuggestion(s) : acceptSuggestion(s))}
              onDismiss={() => dismissSuggestion(s)}
            />
          ))}
        </div>
      )}

      <ForecastUpcomingList items={items} onPlanClick={openPlan} />
    </div>
  );
}
