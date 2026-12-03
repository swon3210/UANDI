'use client';

import { useTranslations } from 'next-intl';
import { ArrowRight, Minus, Plus, SlidersHorizontal } from 'lucide-react';
import { cn } from '@uandi/ui';
import { ActionCard } from './ActionCard';
import type { AiSettingChange, ProposalStatus } from './assistant-types';

type AiSettingsProposalCardProps = {
  changes: AiSettingChange[];
  status: ProposalStatus;
  onConfirm: () => void;
  onCancel: () => void;
};

const REMOVING: AiSettingChange['kind'][] = [
  'removeCategoryRule',
  'removeTransferKeyword',
  'includeCategory',
];

/** AI 설정(`/settings/ai`) 변경 확인 카드. 바뀌는 항목을 한 줄씩 보여 준다. */
export function AiSettingsProposalCard({
  changes,
  status,
  onConfirm,
  onCancel,
}: AiSettingsProposalCardProps) {
  const t = useTranslations('cashbook.assistant.aiSettings');
  const tPrefs = useTranslations('ui.aiPrefs');

  const optionLabel = (
    field: Extract<AiSettingChange, { kind: 'setOption' }>['field'],
    value: string
  ) => {
    if (field === 'enabled') return value === 'true' ? t('enabled.on') : t('enabled.off');
    return tPrefs(`${field}.${value}.label` as never);
  };

  const describe = (change: AiSettingChange) => {
    switch (change.kind) {
      case 'addCategoryRule':
      case 'removeCategoryRule':
        return {
          label: t(change.kind),
          value: t('rule', { match: change.match, category: change.category }),
        };
      case 'addTransferKeyword':
      case 'removeTransferKeyword':
        return { label: t(change.kind), value: change.keyword };
      case 'excludeCategory':
      case 'includeCategory':
        return { label: t(change.kind), value: change.category };
      case 'setOption':
        return {
          label: `${t(`sections.${change.section}`)} · ${t(`fields.${change.field}`)}`,
          value: null,
        };
    }
  };

  return (
    <ActionCard
      testId="ai-settings-proposal-card"
      status={status}
      title={t('title')}
      doneTitle={t('done')}
      confirmLabel={t('confirm')}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <ul className="space-y-2">
        {changes.map((change, index) => {
          const { label, value } = describe(change);
          const removing = REMOVING.includes(change.kind);
          const Icon = change.kind === 'setOption' ? SlidersHorizontal : removing ? Minus : Plus;
          return (
            <li key={index} data-testid="ai-setting-change" className="flex items-start gap-2.5">
              <span
                aria-hidden
                className={cn(
                  'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md',
                  removing ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'
                )}
              >
                <Icon size={14} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">{label}</p>
                {change.kind === 'setOption' ? (
                  <p className="flex flex-wrap items-center gap-1.5 text-sm text-foreground">
                    <span className="text-muted-foreground line-through">
                      {optionLabel(change.field, change.before)}
                    </span>
                    <ArrowRight size={12} className="text-muted-foreground" aria-hidden />
                    <span className="font-medium">{optionLabel(change.field, change.after)}</span>
                  </p>
                ) : (
                  <p
                    className={cn(
                      'break-all text-sm font-medium text-foreground',
                      removing && 'line-through'
                    )}
                  >
                    {value}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </ActionCard>
  );
}
