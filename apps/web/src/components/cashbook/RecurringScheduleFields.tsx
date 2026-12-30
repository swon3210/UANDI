'use client';

import { dateFormat } from '@/utils/date';
import { formatCurrencyUnit } from '@/utils/currency';
import { useCurrency } from '@/hooks/useCurrency';
import { useFormatRecurrence } from '@/i18n/cashbook-labels';
import type { RecurringSchedule } from '@/types';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import dayjs from 'dayjs';
import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  cn,
  Switch,
  Input,
  Label,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  MoneyInput,
} from '@uandi/ui';
import { ChevronDown } from 'lucide-react';

export type RecurringScheduleValue = {
  enabled: boolean;
  kind: 'dayOfMonth' | 'nthWeekday';
  dayOfMonth?: number;
  week?: number;
  weekday?: number;
  leadDays?: number;
  expectedAmount?: number | null;
  /** 반복 주기(개월). 1=매월, 2=격월, 3=분기, 6=반기, 12=매년. 미지정 시 매월. */
  intervalMonths?: number;
  /** 주기 위상 기준 달("YYYY-MM"). interval>1일 때만 의미. */
  anchorMonth?: string;
  /** 발생일에 실제 내역을 자동 기록(docs/pages/inner/cashbook-recurring-auto-record.md). */
  autoRecord?: boolean;
  /** 자동 기록 내역의 작성자 uid. */
  payerUid?: string | null;
};

/** 자동 기록 기록자 후보(커플 멤버). label은 "나" / 짝꿍 이름. */
export type PayerOption = { uid: string; label: string };

const FREQUENCY_VALUES = [1, 2, 3, 6, 12] as const;

/** 시작 월 후보: (편집 중 과거 anchor가 있으면 포함) + 이번 달부터 12개월. */
function buildMonthOptions(existing?: string): { value: string; label: string }[] {
  const now = dayjs().startOf('month');
  const out: { value: string; label: string }[] = [];
  const seen = new Set<string>();
  const push = (m: dayjs.Dayjs) => {
    const v = m.format('YYYY-MM');
    if (seen.has(v)) return;
    seen.add(v);
    out.push({ value: v, label: m.format(dateFormat('monthYear')) });
  };
  if (existing && dayjs(`${existing}-01`).isBefore(now)) push(dayjs(`${existing}-01`));
  for (let i = 0; i < 12; i++) push(now.add(i, 'month'));
  return out;
}

type RecurringScheduleFieldsProps = {
  value: RecurringScheduleValue;
  onChange: (next: RecurringScheduleValue) => void;
  /** 수입이면 '들어오는 날', 지출이면 '나가는 날' 등 안내 문구 차이 */
  variant?: 'income' | 'expense';
  /** 자동 기록 기록자 후보. 비어 있거나 1명이면 칩을 숨기고 defaultPayerUid(또는 유일한 멤버)를 쓴다. */
  payerOptions?: PayerOption[];
  /** 자동 기록을 켤 때 기본 기록자(보통 현재 사용자). */
  defaultPayerUid?: string;
};

/** 자동 기록을 켤 수 있는 조건(명세 D2): 예상 금액이 양수 */
export function canAutoRecord(value: Pick<RecurringScheduleValue, 'expectedAmount'>): boolean {
  return value.expectedAmount != null && value.expectedAmount > 0;
}

const WEEK_VALUES = [1, 2, 3, 4, 5, -1] as const;

const WEEKDAY_VALUES = [1, 2, 3, 4, 5, 6, 7] as const;

function parseIntOrUndefined(raw: string): number | undefined {
  if (raw.trim() === '') return undefined;
  const n = Number.parseInt(raw, 10);
  return Number.isNaN(n) ? undefined : n;
}

function chipClassName(selected: boolean): string {
  return `h-9 min-w-9 rounded-full border px-3 text-sm font-medium transition-colors ${
    selected
      ? 'bg-primary text-primary-foreground border-primary'
      : 'bg-secondary border-border text-secondary-foreground hover:bg-accent'
  }`;
}

export function RecurringScheduleFields({
  value,
  onChange,
  variant = 'expense',
  payerOptions = [],
  defaultPayerUid,
}: RecurringScheduleFieldsProps) {
  const patch = (partial: Partial<RecurringScheduleValue>) => onChange({ ...value, ...partial });

  const t = useTranslations('cashbook.recurrenceFields');
  const currency = useCurrency();
  const tRec = useTranslations('cashbook.recurrence');
  const FREQUENCY_OPTIONS = FREQUENCY_VALUES.map((value) => ({
    value,
    label: t(`freq.${value}`),
  }));
  const WEEK_OPTIONS = WEEK_VALUES.map((value) => ({ value, label: tRec(`week.${value}`) }));
  const WEEKDAY_OPTIONS = WEEKDAY_VALUES.map((value) => ({
    value,
    label: t(`weekdayShort.${value}`),
  }));
  const occurrenceHint = variant === 'income' ? t('incomeDay') : t('expenseDay');
  const intervalMonths = value.intervalMonths ?? 1;
  const monthOptions = buildMonthOptions(value.anchorMonth);
  const autoRecordAllowed = canAutoRecord(value);
  const autoRecordOn = value.autoRecord === true;

  const formatRecurrence = useFormatRecurrence();
  const isNthWeekday = value.kind === 'nthWeekday';
  // 몇째 주 기준은 날짜가 접힌 곳 안에 있으므로 펼친 채로 시작한다
  const [moreOpen, setMoreOpen] = useState(isNthWeekday);
  // 몇째 주인지는 접힌 곳에서 고르므로, 아직 다 고르지 않았으면 접지 않는다
  const nthIncomplete = isNthWeekday && (value.week == null || value.weekday == null);
  const showMore = moreOpen || nthIncomplete;
  const moreSummary = [
    isNthWeekday && !nthIncomplete
      ? formatRecurrence({
          enabled: true,
          kind: 'nthWeekday',
          week: value.week as RecurringSchedule['week'],
          weekday: value.weekday,
          intervalMonths,
        })
      : FREQUENCY_OPTIONS.find((o) => o.value === intervalMonths)?.label,
    autoRecordOn
      ? null
      : value.leadDays
        ? t('leadBefore', { days: value.leadDays })
        : t('leadSameDay'),
  ]
    .filter(Boolean)
    .join(' · ');

  /** 예상 금액 변경: 양수가 아니게 되면 자동 기록도 함께 끈다(D2 — 이벤트 핸들러에서 처리). */
  const handleAmountChange = (minor: number | undefined) => {
    const expectedAmount = minor ?? null;
    const stillAllowed = expectedAmount != null && expectedAmount > 0;
    patch({ expectedAmount, ...(stillAllowed ? {} : { autoRecord: false }) });
  };

  /** 자동 기록 토글: 켤 때 기록자가 비어 있으면 기본 기록자(현재 사용자 → 유일한 멤버)로 채운다. */
  const handleAutoRecordChange = (checked: boolean) => {
    if (!checked) {
      patch({ autoRecord: false });
      return;
    }
    const fallbackPayer =
      value.payerUid ?? defaultPayerUid ?? (payerOptions.length === 1 ? payerOptions[0].uid : null);
    patch({ autoRecord: true, payerUid: fallbackPayer });
  };

  /** 빈도 변경: 격월 이상이면 기준 월(anchorMonth)을 이번 달로 자동 지정(비어 있을 때만). */
  const handleIntervalChange = (next: number) => {
    if (next <= 1) {
      patch({ intervalMonths: 1, anchorMonth: undefined });
      return;
    }
    patch({
      intervalMonths: next,
      anchorMonth: value.anchorMonth ?? dayjs().format('YYYY-MM'),
    });
  };

  return (
    <section data-testid="recurrence-section" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-0.5">
          <Label htmlFor="recurrence-enabled-switch" className="text-sm">
            {t('title', { day: occurrenceHint })}
          </Label>
          <p className="break-keep text-xs text-muted-foreground">{t('description')}</p>
        </div>
        <Switch
          id="recurrence-enabled-switch"
          checked={value.enabled}
          onCheckedChange={(checked) => patch({ enabled: checked })}
          data-testid="recurrence-enabled-switch"
        />
      </div>

      {value.enabled && (
        <>
          {/* 날짜 — 몇째 주 기준이면 아래 "다른 주기·알림" 안에서 고른다 */}
          {!isNthWeekday && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="recurrence-day-input" className="text-sm">
                {t('dayLabel')}
              </Label>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">
                  {t(`dayPrefix.${FREQUENCY_VALUES.find((n) => n === intervalMonths) ?? 1}`)}
                </span>
                <Input
                  id="recurrence-day-input"
                  data-testid="recurrence-day-input"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={31}
                  className="w-20"
                  value={value.dayOfMonth ?? ''}
                  onChange={(e) => patch({ dayOfMonth: parseIntOrUndefined(e.target.value) })}
                />
                <span className="text-sm text-muted-foreground">{t('daySuffix')}</span>
              </div>
              {(value.dayOfMonth ?? 0) > 28 && (
                <p className="text-xs text-muted-foreground">{t('dayHint')}</p>
              )}
            </div>
          )}

          {/* 예상 금액 */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="recurrence-amount-input" className="text-sm">
              {t('expected')}
            </Label>
            <div className="flex items-center gap-2">
              <MoneyInput
                id="recurrence-amount-input"
                data-testid="recurrence-amount-input"
                currency={currency}
                placeholder={t('expectedPlaceholder')}
                value={value.expectedAmount}
                onValueChange={handleAmountChange}
              />
              {currency === 'KRW' ? (
                <span className="text-sm text-muted-foreground">{formatCurrencyUnit()}</span>
              ) : null}
            </div>
          </div>

          {/* 발생일 자동 기록 (docs/pages/inner/cashbook-recurring-auto-record.md) */}
          <div data-testid="recurrence-auto-record-section" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <Label htmlFor="recurrence-auto-record-switch" className="text-sm">
                  {t('autoRecord')}
                </Label>
                <p className="break-keep text-xs text-muted-foreground">
                  {autoRecordAllowed ? t('autoRecordHint') : t('autoRecordDisabledHint')}
                </p>
              </div>
              <Switch
                id="recurrence-auto-record-switch"
                data-testid="recurrence-auto-record-switch"
                checked={autoRecordOn}
                disabled={!autoRecordAllowed}
                onCheckedChange={handleAutoRecordChange}
              />
            </div>

            {autoRecordOn && (
              <div className="flex flex-col gap-2">
                {payerOptions.length > 1 && (
                  <div className="flex flex-col gap-1.5">
                    <Label className="text-sm">{t('payer')}</Label>
                    <div className="flex flex-wrap gap-2">
                      {payerOptions.map((opt) => {
                        const selected = value.payerUid === opt.uid;
                        return (
                          <button
                            key={opt.uid}
                            type="button"
                            data-testid={`recurrence-payer-${opt.uid}`}
                            data-selected={selected}
                            className={chipClassName(selected)}
                            onClick={() => patch({ payerUid: opt.uid })}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">{t('autoRecordNote')}</p>
              </div>
            )}
          </div>

          {/* 자주 바꾸지 않는 것: 주기·날짜 기준·미리 알림 */}
          <Collapsible
            open={showMore}
            onOpenChange={setMoreOpen}
            className="border-t border-border pt-1"
          >
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                data-testid="recurrence-more-row"
                className="h-11 w-full justify-between gap-3 px-0 font-normal hover:bg-transparent"
              >
                <span className="shrink-0">{t('more')}</span>
                <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                  {!showMore && <span className="truncate">{moreSummary}</span>}
                  <ChevronDown
                    size={16}
                    aria-hidden
                    className={cn('shrink-0 transition-transform', showMore && 'rotate-180')}
                  />
                </span>
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="flex flex-col gap-4 pt-2">
              {/* 발생 빈도 (매월/격월/분기/반기/매년) */}
              <div className="flex flex-col gap-1.5">
                <Label className="text-sm">{t('frequency')}</Label>
                <div className="flex flex-wrap gap-2">
                  {FREQUENCY_OPTIONS.map((opt) => {
                    const selected = intervalMonths === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`recurrence-interval-${opt.value}`}
                        data-selected={selected}
                        className={chipClassName(selected)}
                        onClick={() => handleIntervalChange(opt.value)}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 시작 월 — 격월 이상일 때만(주기 위상 기준) */}
              {intervalMonths > 1 && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="recurrence-anchor-month" className="text-sm">
                    {t('anchorMonth')}
                  </Label>
                  <Select
                    value={value.anchorMonth ?? monthOptions[0]?.value}
                    onValueChange={(v) => patch({ anchorMonth: v })}
                  >
                    <SelectTrigger
                      id="recurrence-anchor-month"
                      data-testid="recurrence-anchor-month"
                      className="w-40"
                    >
                      <SelectValue placeholder={t('anchorMonth')} />
                    </SelectTrigger>
                    <SelectContent>
                      {monthOptions.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {t('anchorHint', {
                      freq: FREQUENCY_OPTIONS.find((o) => o.value === intervalMonths)?.label ?? '',
                    })}
                  </p>
                </div>
              )}

              {/* 발생 주기 방식 */}
              <div className="flex flex-col gap-1.5">
                <Label className="text-sm">{t('kind')}</Label>
                <RadioGroup
                  value={value.kind}
                  onValueChange={(kind) => patch({ kind: kind as RecurringScheduleValue['kind'] })}
                  className="flex flex-wrap gap-2"
                >
                  {(
                    [
                      { value: 'dayOfMonth', label: t('kindDayOfMonth') },
                      { value: 'nthWeekday', label: t('kindNthWeekday') },
                    ] as const
                  ).map((opt) => (
                    <div key={opt.value} className="flex items-center">
                      <RadioGroupItem
                        value={opt.value}
                        id={`recurrence-kind-${opt.value}`}
                        className="sr-only"
                      />
                      <Label
                        htmlFor={`recurrence-kind-${opt.value}`}
                        data-testid={`recurrence-kind-${opt.value}`}
                        className={chipClassName(value.kind === opt.value) + ' flex items-center'}
                      >
                        {opt.label}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </div>

              {/* 매월 몇째 주 + 요일 */}
              {value.kind === 'nthWeekday' && (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label className="text-sm">{t('weekLabel')}</Label>
                    <div className="flex flex-wrap gap-2">
                      {WEEK_OPTIONS.map((opt) => {
                        const selected = value.week === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            data-testid={`recurrence-week-${opt.value}`}
                            data-selected={selected}
                            className={chipClassName(selected)}
                            onClick={() => patch({ week: opt.value })}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label className="text-sm">{t('weekdayLabel')}</Label>
                    <div className="flex flex-wrap gap-2">
                      {WEEKDAY_OPTIONS.map((opt) => {
                        const selected = value.weekday === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            data-testid={`recurrence-weekday-${opt.value}`}
                            data-selected={selected}
                            className={chipClassName(selected) + ' w-9 px-0'}
                            onClick={() => patch({ weekday: opt.value })}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* 며칠 전 알림 — 자동 기록이 켜지면 기록 완료 알림으로 대체되므로 숨긴다(D8, 값은 보존) */}
              {!autoRecordOn && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="recurrence-lead-input" className="text-sm">
                    {t('lead')}
                  </Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="recurrence-lead-input"
                      data-testid="recurrence-lead-input"
                      type="number"
                      min={0}
                      max={7}
                      className="w-20"
                      value={value.leadDays ?? 0}
                      onChange={(e) =>
                        patch({ leadDays: parseIntOrUndefined(e.target.value) ?? 0 })
                      }
                    />
                    <span className="text-sm text-muted-foreground">{t('leadSuffix')}</span>
                  </div>
                </div>
              )}
            </CollapsibleContent>
          </Collapsible>
        </>
      )}
    </section>
  );
}
