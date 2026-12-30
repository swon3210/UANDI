'use client';

import { useMemo } from 'react';
import { toast } from 'sonner';
import { useSubjectParticle } from '@/i18n/cashbook-labels';
import { useTranslations } from 'next-intl';
import { useAtomValue } from 'jotai';
import { Timestamp } from 'firebase/firestore';
import { isSavingEntry, savingCategoryNames } from '@uandi/cashbook-core';
import { userAtom } from '@/stores/auth.store';
import { useCashbookEntriesInRange } from './useCashbook';
import { useMonthlyBudget, getBudgetThreshold, type BudgetThreshold } from './useMonthlyBudget';
import { useCashbookCategories } from './useCashbookCategories';
import { useNotificationSettings } from './useNotificationSettings';
import { useSsrSafeLocalStorage } from './useSsrSafeLocalStorage';
import type { BudgetAlert } from '@/components/cashbook/BudgetAlertBanner';
import type { CashbookEntry, MonthlyBudgetItem, CashbookCategory } from '@/types';
import { currentCursor, getPeriodRange } from '@/utils/date';

type Threshold = Exclude<BudgetThreshold, 'safe'>;

function makeKey(scopeId: string, threshold: Threshold): string {
  return `${scopeId}-${threshold}`;
}

type AlertT = ReturnType<typeof useTranslations<'cashbook.budgetAlert'>>;

/** 저축·투자는 많이 할수록 좋은 돈이라 예산 경고에서 뺀다(카테고리의 현재 구분 기준). */
function computeAlerts(
  allEntries: CashbookEntry[],
  budgetItems: MonthlyBudgetItem[],
  categories: CashbookCategory[],
  allLabel: string
): BudgetAlert[] {
  const alerts: BudgetAlert[] = [];

  const savingNames = savingCategoryNames(categories);
  const savingIds = new Set(categories.filter((c) => c.subGroup === 'saving').map((c) => c.id));
  const entries = allEntries.filter((e) => !isSavingEntry(e, savingNames));
  const expenseBudgets = budgetItems.filter(
    (b) => b.group === 'expense' && !savingIds.has(b.categoryId)
  );
  const actualByCategoryId = new Map<string, number>();
  for (const entry of entries) {
    if (entry.type !== 'expense') continue;
    const cat = categories.find((c) => c.name === entry.category);
    if (!cat) continue;
    actualByCategoryId.set(cat.id, (actualByCategoryId.get(cat.id) ?? 0) + entry.amount);
  }

  for (const b of expenseBudgets) {
    const cat = categories.find((c) => c.id === b.categoryId);
    if (!cat) continue;
    const actual = actualByCategoryId.get(b.categoryId) ?? 0;
    const t = getBudgetThreshold(b.budgetAmount, actual);
    if (t === 'safe') continue;
    alerts.push({
      key: makeKey(b.categoryId, t),
      scope: 'category',
      label: cat.name,
      threshold: t,
    });
  }

  const totalBudget = expenseBudgets.reduce((sum, b) => sum + b.budgetAmount, 0);
  const totalActual = entries
    .filter((e) => e.type === 'expense')
    .reduce((sum, e) => sum + e.amount, 0);
  const totalT = getBudgetThreshold(totalBudget, totalActual);
  if (totalT !== 'safe') {
    alerts.push({
      key: makeKey('total', totalT),
      scope: 'total',
      label: allLabel,
      threshold: totalT,
    });
  }

  return alerts;
}

function toastMessageForAlert(
  alert: BudgetAlert,
  t: AlertT,
  subject: (label: string) => string
): string {
  if (alert.scope === 'total') {
    if (alert.threshold === 'warn80') return t('toastTotalWarn');
    if (alert.threshold === 'over100') return t('toastTotalOver');
    return t('toastTotalOver120');
  }
  if (alert.threshold === 'warn80') return t('toastWarn', { subject: subject(alert.label) });
  if (alert.threshold === 'over100') return t('toastOver', { subject: subject(alert.label) });
  return t('toastOver120', { subject: subject(alert.label) });
}

type AddedExpense = {
  type: string;
  amount: number;
  category: string;
  date?: Timestamp | Date;
};

/** 현재 기간의 지출을 그 이름 달의 예산과 비교한다 */
export function useBudgetAlerts(coupleId: string | null) {
  const t = useTranslations('cashbook.budgetAlert');
  const subject = useSubjectParticle();
  const user = useAtomValue(userAtom);
  const uid = user?.uid ?? null;

  const cursor = currentCursor('monthly');
  const year = cursor.year();
  const month1 = cursor.month() + 1;
  const { start, end } = getPeriodRange('monthly', cursor);
  const { data: entries } = useCashbookEntriesInRange(coupleId, start, end);
  const { data: budget } = useMonthlyBudget(coupleId, year, month1);
  const { data: categories } = useCashbookCategories(coupleId);
  const { data: settings } = useNotificationSettings(uid);

  const enabled = settings?.budgetWarning?.enabled ?? true;
  const budgetItems = budget?.items;

  const allAlerts = useMemo<BudgetAlert[]>(() => {
    if (!enabled) return [];
    if (!entries || !budgetItems || !categories) return [];
    return computeAlerts(entries, budgetItems, categories, t('all'));
  }, [enabled, entries, budgetItems, categories, t]);

  const storageKey = `budget-alert-dismissed::${coupleId ?? '__none'}`;
  const [dismissedMap, setDismissedMap] = useSsrSafeLocalStorage<Record<string, boolean>>(
    storageKey,
    {}
  );

  const monthKey = `${year}-${String(month1).padStart(2, '0')}`;

  const visibleAlerts = useMemo(
    () => allAlerts.filter((a) => !dismissedMap[`${monthKey}::${a.key}`]),
    [allAlerts, dismissedMap, monthKey]
  );

  const dismissAlert = (alertKey: string) => {
    setDismissedMap({ ...dismissedMap, [`${monthKey}::${alertKey}`]: true });
  };

  const dismissAlerts = (alertKeys: string[]) => {
    if (alertKeys.length === 0) return;
    const next = { ...dismissedMap };
    for (const k of alertKeys) next[`${monthKey}::${k}`] = true;
    setDismissedMap(next);
  };

  const notifyTransition = (added: AddedExpense) => {
    if (!enabled) return;
    if (added.type !== 'expense') return;
    if (!entries || !budgetItems || !categories) return;

    // 추가된 거래의 날짜가 현재 기간 밖이면 임계값 판정이 부정확하므로 토스트를 띄우지 않는다.
    if (added.date) {
      const entryDate = added.date instanceof Timestamp ? added.date.toDate() : added.date;
      if (entryDate < start || entryDate > end) return;
    }

    const fakeEntry = {
      type: 'expense',
      amount: added.amount,
      category: added.category,
      id: '__pending__',
      coupleId: '',
      createdBy: '',
      description: '',
    } as unknown as CashbookEntry;

    const before = computeAlerts(entries, budgetItems, categories, t('all'));
    const after = computeAlerts([...entries, fakeEntry], budgetItems, categories, t('all'));

    const beforeKeys = new Set(before.map((a) => a.key));
    const newAlerts = after.filter((a) => !beforeKeys.has(a.key));

    for (const alert of newAlerts) {
      toast.warning(toastMessageForAlert(alert, t, subject), { duration: 4000 });
    }
  };

  return {
    alerts: visibleAlerts,
    dismissAlert,
    dismissAlerts,
    notifyTransition,
  };
}
