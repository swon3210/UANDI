'use client';

import { useTranslations } from 'next-intl';
import { Suspense, useCallback, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAtomValue } from 'jotai';
import { MoreVertical, Pencil, RotateCcw } from 'lucide-react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Header,
} from '@uandi/ui';
import { userAtom } from '@/stores/auth.store';
import { MascotLoader } from '@/components/MascotLoader';
import { useCashbookCategories } from '@/hooks/useCashbookCategories';
import { useAnnualPlan, useAnnualPlanItems, useAnnualPlanRevisions } from '@/hooks/useAnnualPlan';
import { GoalsMainView } from '@/components/cashbook/GoalsMainView';
import { type GoalCategoryKey } from '@/constants/goal-categories';
import { BackButton } from '@/components/shell/BackButton';
import { HomeButton } from '@/components/shell/HomeButton';
import { WIZARD_ENTRY_PARAM, parseWizardEntry } from '@/lib/plan-wizard-entry';
import { CASHBOOK_ROUTES, buildPlanWizardHref } from '@/lib/cashbook-routes';
import { AnnualPlanPromptCard } from '@/components/dashboard/AnnualPlanPromptCard';
import { monthCursorOf } from '@/lib/month-start';

const WIZARD_INTRO = buildPlanWizardHref();

export default function AnnualPlanPage() {
  return (
    <Suspense fallback={<MascotLoader fullScreen />}>
      <AnnualPlanContent />
    </Suspense>
  );
}

function AnnualPlanContent() {
  const t = useTranslations('cashbook.goals');
  const router = useRouter();
  // 대시보드 권유 카드 → 위저드를 거쳐 왔으면 ←가 위저드 단계로 돌아가므로 "홈으로"를 함께 둔다
  const fromOnboarding = parseWizardEntry(useSearchParams().get(WIZARD_ENTRY_PARAM)) !== null;

  const user = useAtomValue(userAtom);
  const coupleId = user?.coupleId ?? null;
  // 예산은 기간 이름의 달을 따른다 — 12월 말의 "1월" 기간에는 다음 해 예산이다
  const year = monthCursorOf().year();

  const { data: plan, isPending: planPending } = useAnnualPlan(coupleId, year);
  const { isPending: catPending } = useCashbookCategories(coupleId);
  const { data: items, isPending: itemsPending } = useAnnualPlanItems(coupleId, plan?.id ?? null);
  const { data: revisions } = useAnnualPlanRevisions(coupleId, plan?.id ?? null);

  const isLoading = planPending || catPending || (!!plan && itemsPending);
  const canBulkEdit = (revisions?.length ?? 0) >= 1;
  // 위저드를 끝내지 않은 플랜(리비전 0개) — "예상 연간 잉여"만 덩그러니 보이지 않게 이어서 하기 배너
  const isIncomplete = !!plan && revisions !== undefined && revisions.length === 0;
  const progress = items
    ? {
        done: items.filter((it) => it.monthlyAmounts.some((v) => v > 0)).length,
        total: items.length,
      }
    : undefined;

  // plan/items 미존재 또는 monthlyAmounts 누락 시 위저드로 redirect
  useEffect(() => {
    if (!coupleId) return;
    if (planPending || catPending) return;
    if (!plan) {
      router.replace(WIZARD_INTRO);
      return;
    }
    if (itemsPending || !items) return;
    if (items.length === 0) {
      router.replace(WIZARD_INTRO);
      return;
    }
    const hasMissing = items.some(
      (it) => !Array.isArray(it.monthlyAmounts) || it.monthlyAmounts.length !== 12
    );
    if (hasMissing) router.replace(WIZARD_INTRO);
  }, [coupleId, plan, planPending, items, itemsPending, catPending, router]);

  const goToCategory = useCallback(
    (key: GoalCategoryKey) => {
      router.push(`${CASHBOOK_ROUTES.planItems}?group=${key}`);
    },
    [router]
  );

  const handleRedo = useCallback(() => {
    router.push(WIZARD_INTRO);
  }, [router]);

  const handleBulkEdit = useCallback(() => {
    router.push(CASHBOOK_ROUTES.planBulkEdit);
  }, [router]);

  if (isLoading) return <MascotLoader fullScreen />;

  return (
    <div className="flex min-h-screen flex-col bg-stone-50">
      <Header
        data-testid="annual-plan-header"
        title={t('pageTitle', { year })}
        leftSlot={<BackButton fallbackHref="/inner/cashbook/settings" />}
        rightSlot={
          <div className="flex items-center gap-1">
            {fromOnboarding && <HomeButton data-testid="annual-plan-home" />}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 rounded-full text-stone-600"
                  aria-label={t('more')}
                  data-testid="annual-plan-more"
                >
                  <MoreVertical size={18} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canBulkEdit && (
                  <DropdownMenuItem onClick={handleBulkEdit} data-testid="annual-plan-bulk-edit">
                    <Pencil size={16} aria-hidden />
                    {t('bulkEdit')}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={handleRedo}
                  data-testid="annual-plan-redo"
                >
                  <RotateCcw size={16} aria-hidden />
                  {t('redo')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />

      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pt-4 pb-20">
        {isIncomplete && plan ? (
          <AnnualPlanPromptCard
            year={year}
            variant="resume"
            progress={progress}
            href={buildPlanWizardHref(plan.wizardLastStep)}
            data-testid="annual-plan-resume"
          />
        ) : null}
        {items && <GoalsMainView items={items} onSelectCategory={goToCategory} />}
      </main>
    </div>
  );
}
