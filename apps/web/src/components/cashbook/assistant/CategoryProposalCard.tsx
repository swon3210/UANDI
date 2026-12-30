'use client';

import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import type { CashbookCategoryErrorCode } from '@uandi/cashbook-core';
import { useCategoryLabels } from '@/i18n/cashbook-labels';
import type { CategoryGroup, CategorySubGroup } from '@/types';
import { CategoryIcon } from '../CategoryIcon';
import { ActionCard } from './ActionCard';
import type { CategoryFieldChange, ProposalStatus } from './assistant-types';

type CategoryProposalCardProps = {
  mode: 'add' | 'update' | 'delete';
  /** 추가할 이름, 또는 수정·삭제 대상의 지금 이름 */
  name: string;
  icon: string;
  color: string;
  group: CategoryGroup;
  subGroup: CategorySubGroup;
  /** 하위 카테고리면 부모 이름 */
  parentName?: string | null;
  /** 수정일 때 바뀌는 항목 (전 → 후) */
  changes?: CategoryFieldChange[];
  /** 함께 지워지거나(삭제) 함께 구분이 바뀌는(수정) 하위 카테고리 이름 */
  childNames?: string[];
  /** 구분을 옮기면서 정해 둔 정기 발생이 꺼지는지 */
  clearsRecurrence?: boolean;
  /** 삭제일 때 이 카테고리로 적힌 내역 수(내역은 남는다) */
  usedCount?: number;
  status: ProposalStatus;
  /** 규칙 위반으로 실패했을 때의 사유 */
  errorCode?: CashbookCategoryErrorCode;
  onConfirm: () => void;
  onCancel: () => void;
};

function Swatch({ color }: { color: string }) {
  return (
    <span
      aria-label={color}
      role="img"
      className="inline-block size-4 rounded-full border border-border align-middle"
      style={{ backgroundColor: color }}
    />
  );
}

/**
 * 카테고리 추가·수정·삭제 확인 카드. 버튼을 눌러야 실제로 바뀐다.
 * 구분을 바꾸면 하위 카테고리도 함께 옮겨지고 지난 내역의 합계도 달라지므로 카드에서 미리 알린다.
 * 삭제는 카테고리 설정 화면과 같다 — 하위 카테고리는 함께 지워지고, 적힌 내역은 이름 그대로 남는다.
 */
export function CategoryProposalCard({
  mode,
  name,
  icon,
  color,
  group,
  subGroup,
  parentName = null,
  changes = [],
  childNames = [],
  clearsRecurrence = false,
  usedCount = 0,
  status,
  errorCode,
  onConfirm,
  onCancel,
}: CategoryProposalCardProps) {
  const t = useTranslations('cashbook.assistant.category');
  const labels = useCategoryLabels();
  const isDelete = mode === 'delete';
  const copy = {
    add: { title: t('addTitle'), done: t('addDone'), confirm: t('confirmAdd') },
    update: { title: t('updateTitle'), done: t('updateDone'), confirm: t('confirmUpdate') },
    delete: { title: t('deleteTitle'), done: t('deleteDone'), confirm: t('confirmDelete') },
  }[mode];

  const names = childNames.join(', ');
  const move = changes.find((change) => change.field === 'subGroup');
  const notes: string[] = [];
  if (isDelete) {
    if (names) notes.push(t('deleteChildren', { names }));
    if (usedCount > 0) notes.push(t('deleteUsed', { count: usedCount }));
  } else if (move) {
    if (move.after === 'saving') notes.push(t('moveToSaving'));
    if (move.before === 'saving') notes.push(t('moveFromSaving'));
    if (names) notes.push(t('moveChildren', { names }));
    if (clearsRecurrence) notes.push(t('moveClearsRecurrence'));
  }

  const renderValue = (change: CategoryFieldChange, value: string) => {
    if (change.field === 'color') return <Swatch color={value} />;
    if (change.field === 'subGroup') return labels.subGroup(value as CategorySubGroup);
    if (change.field === 'icon') return <CategoryIcon name={value} size={18} />;
    return value || <span className="text-muted-foreground">{t('empty')}</span>;
  };

  return (
    <ActionCard
      testId="category-proposal-card"
      status={status}
      title={copy.title}
      doneTitle={copy.done}
      confirmLabel={copy.confirm}
      confirmVariant={isDelete ? 'destructive' : 'default'}
      errorMessage={errorCode ? t(`errors.${errorCode}`) : undefined}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-lg"
          style={{ backgroundColor: `${color}20`, color }}
        >
          <CategoryIcon name={icon} size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p
            className={
              isDelete && status !== 'dismissed'
                ? 'truncate text-sm font-semibold text-muted-foreground line-through'
                : 'truncate text-sm font-semibold text-foreground'
            }
          >
            {name}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {labels.group(group)} · {labels.subGroup(subGroup)}
            {parentName && ` · ${t('under', { parent: parentName })}`}
          </p>
        </div>
      </div>

      {changes.length > 0 && (
        <dl className="mt-3 space-y-1.5 rounded-lg bg-secondary/60 p-2.5">
          {changes.map((change) => (
            <div
              key={change.field}
              data-testid="category-change"
              className="flex items-start gap-2 text-xs"
            >
              <dt className="w-10 shrink-0 text-muted-foreground">{t(`fields.${change.field}`)}</dt>
              <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-foreground">
                <span className="break-all text-muted-foreground line-through">
                  {renderValue(change, change.before)}
                </span>
                <ArrowRight size={12} className="shrink-0 text-muted-foreground" aria-hidden />
                <span className="break-all font-medium">{renderValue(change, change.after)}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}

      {notes.length > 0 && (
        <ul
          data-testid={`category-${mode}-notes`}
          className="mt-3 space-y-1 rounded-lg bg-secondary/60 p-2.5 text-xs text-muted-foreground"
        >
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </ActionCard>
  );
}
