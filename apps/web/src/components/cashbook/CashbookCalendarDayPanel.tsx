'use client';

import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { Plus } from 'lucide-react';
import { Button } from '@uandi/ui';
import type { CashbookEntry } from '@/types';
import { formatCurrency } from '@/utils/currency';
import { dateFormat } from '@/utils/date';
import type { CalendarDay } from '@/utils/cashbook-calendar';
import { entryCategoryOf, type EntryCategoryMap } from '@/utils/entry-category';
import type { EntryAuthor } from './AuthorAvatar';
import { EntryCard } from './EntryCard';
import { PredictionPromptList } from './PredictionPromptList';
import type { PredictionPromptView } from './PredictionPromptBox';

type CashbookCalendarDayPanelProps = {
  /** 선택한 날. 없으면 안내 문구만 보여 준다. */
  day: CalendarDay | null;
  /** 내역의 카테고리(아이콘·색) 찾기용 — buildEntryCategoryMap() */
  categories: EntryCategoryMap;
  /** 작성자 uid → 아바타 정보 */
  members?: ReadonlyMap<string, EntryAuthor>;
  onEntryClick: (entry: CashbookEntry) => void;
  /** 이 날짜에 추가 — key 는 'YYYY-MM-DD' */
  onAdd: (key: string) => void;
  onPromptConfirm: (prompt: PredictionPromptView) => void;
  onPromptReject: (prompt: PredictionPromptView) => void;
  onPromptEdit: (prompt: PredictionPromptView) => void;
};

/** 달력에서 고른 날의 내역 — 머리글(날짜·합계) + 예정 프롬프트 + 내역 + 이 날짜에 추가. */
export function CashbookCalendarDayPanel({
  day,
  categories,
  members,
  onEntryClick,
  onAdd,
  onPromptConfirm,
  onPromptReject,
  onPromptEdit,
}: CashbookCalendarDayPanelProps) {
  const t = useTranslations('cashbook.history.calendar');

  if (!day) {
    return (
      <p
        data-testid="calendar-select-hint"
        className="py-6 text-center text-sm text-muted-foreground"
      >
        {t('selectHint')}
      </p>
    );
  }

  const isEmpty = day.entries.length === 0 && day.promptViews.length === 0;

  return (
    <section data-testid="calendar-day-panel" className="space-y-2">
      <div className="flex items-baseline justify-between gap-2 px-1">
        <h2 data-testid="calendar-day-panel-title" className="shrink-0 text-sm font-semibold">
          {dayjs(day.date).format(dateFormat('monthDayWeekdayShort'))}
        </h2>
        <span className="flex flex-wrap items-center justify-end gap-x-2 gap-y-0.5 text-xs tabular-nums">
          {day.income > 0 && (
            <span className="text-income">
              {t('dayIncome', { amount: formatCurrency(day.income) })}
            </span>
          )}
          {day.expense > 0 && (
            <span className="text-expense">
              {t('dayExpense', { amount: formatCurrency(day.expense) })}
            </span>
          )}
          {day.saving > 0 && (
            <span className="text-saving">
              {t('daySaving', { amount: formatCurrency(day.saving) })}
            </span>
          )}
        </span>
      </div>

      <PredictionPromptList
        prompts={day.promptViews}
        onConfirm={onPromptConfirm}
        onReject={onPromptReject}
        onEdit={onPromptEdit}
      />

      {day.entries.length > 0 && (
        <div className="space-y-2">
          {day.entries.map((entry) => (
            <EntryCard
              key={entry.id}
              entry={entry}
              category={entryCategoryOf(categories, entry)}
              onClick={onEntryClick}
              author={members?.get(entry.createdBy)}
            />
          ))}
        </div>
      )}

      {isEmpty && <p className="px-1 py-2 text-sm text-muted-foreground">{t('dayEmpty')}</p>}

      <Button
        type="button"
        variant="outline"
        className="w-full gap-1.5"
        data-testid="calendar-add-on-date"
        onClick={() => onAdd(day.key)}
      >
        <Plus size={16} aria-hidden />
        {t('addOnDate')}
      </Button>
    </section>
  );
}
