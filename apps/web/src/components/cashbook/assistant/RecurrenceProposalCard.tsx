'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import { Badge, cn } from '@uandi/ui';
import type { CashbookCategoryErrorCode } from '@uandi/cashbook-core';
import { useCategoryLabels, useFormatRecurrence } from '@/i18n/cashbook-labels';
import type { CategoryGroup, CategorySubGroup, RecurringSchedule } from '@/types';
import { formatCurrency } from '@/utils/currency';
import { CategoryIcon } from '../CategoryIcon';
import { ActionCard } from './ActionCard';
import type { ProposalStatus, RecurrenceMember } from './assistant-types';

type RecurrenceProposalCardProps = {
  mode: 'set' | 'remove';
  name: string;
  icon: string;
  color: string;
  group: CategoryGroup;
  /** 확정한 뒤의 구분 */
  subGroup: CategorySubGroup;
  /** 카테고리를 같은 카드에서 새로 만드는지 */
  isNewCategory?: boolean;
  /** 고정 지출(정기 수입)로 옮기는 경우 옮기기 전 구분 */
  moveFrom?: CategorySubGroup;
  /** 지금의 정기 발생. 없으면 null */
  before: RecurringSchedule | null;
  /** 저장할 정기 발생 */
  after: RecurringSchedule;
  /** 자동 기록 작성자 이름을 찾을 커플 멤버 */
  members?: RecurrenceMember[];
  status: ProposalStatus;
  errorCode?: CashbookCategoryErrorCode;
  onConfirm: () => void;
  onCancel: () => void;
};

const FIELDS = ['day', 'amount', 'leadDays', 'autoRecord'] as const;
type Field = (typeof FIELDS)[number];

/**
 * 고정 지출·정기 수입의 정기 발생을 대화로 등록·수정·해제하기 전에 확인받는 카드.
 * 저장하는 값은 카테고리 설정 화면의 정기 발생과 같다(발생일·주기, 예상 금액, 알림, 자동 기록).
 * 수정이면 바뀌는 항목을 전 → 후로, 처음 등록이면 정할 값을 그대로 보여 준다.
 */
export function RecurrenceProposalCard({
  mode,
  name,
  icon,
  color,
  group,
  subGroup,
  isNewCategory = false,
  moveFrom,
  before,
  after,
  members = [],
  status,
  errorCode,
  onConfirm,
  onCancel,
}: RecurrenceProposalCardProps) {
  const t = useTranslations('cashbook.assistant.recurrence');
  const tCategory = useTranslations('cashbook.assistant.category');
  const labels = useCategoryLabels();
  const formatRecurrence = useFormatRecurrence();

  const isRemove = mode === 'remove';
  // 꺼 둔 것을 다시 켜는 것도 처음 등록처럼 보여 준다
  const previous = before?.enabled ? before : null;
  const isRegister = !isRemove && previous === null;
  const copy = isRemove
    ? { title: t('removeTitle'), done: t('removeDone'), confirm: t('confirmRemove') }
    : isRegister
      ? {
          title: group === 'income' ? t('registerIncomeTitle') : t('registerTitle'),
          done: t('registerDone'),
          confirm: t('confirmRegister'),
        }
      : { title: t('updateTitle'), done: t('updateDone'), confirm: t('confirmUpdate') };

  const payerName = (uid: string | null | undefined) => {
    const member = members.find((m) => m.uid === uid);
    if (!member || member.isMe) return t('payerMe');
    return member.name || t('payerPartner');
  };
  const format = (field: Field, schedule: RecurringSchedule): string => {
    switch (field) {
      case 'day':
        // 알림은 따로 보여 주므로 발생일 설명에서는 뺀다
        return formatRecurrence({ ...schedule, leadDays: 0 });
      case 'amount':
        return schedule.expectedAmount != null && schedule.expectedAmount > 0
          ? formatCurrency(schedule.expectedAmount)
          : t('noAmount');
      case 'leadDays':
        return schedule.leadDays ? t('daysBefore', { n: schedule.leadDays }) : t('sameDay');
      case 'autoRecord':
        return schedule.autoRecord
          ? t('autoRecordOn', { payer: payerName(schedule.payerUid) })
          : t('autoRecordOff');
    }
  };

  const rows = FIELDS.map((field) => {
    const next = format(field, after);
    const prev = previous ? format(field, previous) : null;
    return { field, prev, next, changed: prev !== null && prev !== next };
  });

  let body: ReactNode;
  if (isRemove) {
    body = (
      <>
        <dl className="space-y-1.5 rounded-lg bg-secondary/60 p-2.5">
          {rows.map(({ field, next }) => (
            <div
              key={field}
              data-testid={`recurrence-field-${field}`}
              className="flex items-start gap-2 text-xs"
            >
              <dt className="w-16 shrink-0 text-muted-foreground">{t(`fields.${field}`)}</dt>
              <dd
                className={cn(
                  'min-w-0 flex-1 break-all',
                  status === 'dismissed' ? 'text-foreground' : 'text-muted-foreground line-through'
                )}
              >
                {next}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-[11px] text-muted-foreground">{t('removeNote')}</p>
      </>
    );
  } else {
    body = (
      <>
        <dl className="space-y-1.5 rounded-lg bg-secondary/60 p-2.5">
          {rows.map(({ field, prev, next, changed }) => (
            <div
              key={field}
              data-testid={`recurrence-field-${field}`}
              data-changed={changed ? 'true' : 'false'}
              className="flex items-start gap-2 text-xs"
            >
              <dt className="w-16 shrink-0 text-muted-foreground">{t(`fields.${field}`)}</dt>
              <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-foreground">
                {changed && (
                  <>
                    <span className="break-all text-muted-foreground line-through">{prev}</span>
                    <ArrowRight size={12} className="shrink-0 text-muted-foreground" aria-hidden />
                  </>
                )}
                <span className={cn('break-all', (changed || isRegister) && 'font-medium')}>
                  {next}
                </span>
              </dd>
            </div>
          ))}
        </dl>
        {after.autoRecord && !previous?.autoRecord && (
          <p className="mt-2 text-[11px] text-muted-foreground">{t('autoRecordNote')}</p>
        )}
      </>
    );
  }

  return (
    <ActionCard
      testId="recurrence-proposal-card"
      status={status}
      title={copy.title}
      doneTitle={copy.done}
      confirmLabel={copy.confirm}
      confirmVariant={isRemove ? 'destructive' : 'default'}
      errorMessage={errorCode ? tCategory(`errors.${errorCode}`) : undefined}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <div className="mb-3 flex items-center gap-3">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-lg"
          style={{ backgroundColor: `${color}20`, color }}
        >
          <CategoryIcon name={icon} size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-foreground">{name}</span>
            {isNewCategory && (
              <Badge
                data-testid="recurrence-new-category"
                variant="secondary"
                className="shrink-0 px-1.5 py-0 text-[10px]"
              >
                {t('newCategory')}
              </Badge>
            )}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {labels.group(group)} · {labels.subGroup(subGroup)}
          </p>
        </div>
      </div>

      {moveFrom && (
        <p
          data-testid="recurrence-move"
          className="mb-2 rounded-lg bg-secondary/60 p-2.5 text-xs text-foreground"
        >
          {subGroup === 'regular_income'
            ? t('moveToIncome', { from: labels.subGroup(moveFrom) })
            : t('moveToFixed', { from: labels.subGroup(moveFrom) })}
        </p>
      )}

      {body}
    </ActionCard>
  );
}
