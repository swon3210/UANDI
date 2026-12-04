'use client';

import { type ReactNode, useId } from 'react';
import { Label } from '../../components/label';
import { Switch } from '../../components/switch';

export type PreferenceSectionProps = {
  title: string;
  description: string;
  /** 켜기 스위치. 주지 않으면 스위치 없이 본문을 늘 보여 준다(늘 적용되는 섹션). */
  toggle?: {
    enabled: boolean;
    onEnabledChange: (enabled: boolean) => void;
    /** enable Switch 의 testid. */
    testId: string;
  };
  disabled?: boolean;
  /** 켜져 있을 때(스위치가 없으면 늘) 노출되는 본문(knob 들). */
  children?: ReactNode;
};

/**
 * AI 설정의 한 기능 섹션 — 제목 + 설명 + on/off 토글, 켜졌을 때만 knob 본문 노출.
 * 세 기능(지출 분석/현금흐름 예측/거래 파싱)이 동일 골격을 공유한다.
 * 거래 파싱처럼 규칙이 있으면 늘 적용되는 섹션은 토글 없이 본문을 바로 보여 준다.
 */
export function PreferenceSection({
  title,
  description,
  toggle,
  disabled,
  children,
}: PreferenceSectionProps) {
  const switchId = useId();
  const open = toggle ? toggle.enabled : true;
  return (
    <section className="space-y-4">
      <div className="flex items-start justify-between gap-4 rounded-xl border border-border bg-card p-4">
        <div className="space-y-1">
          <Label htmlFor={switchId} className="text-sm font-semibold">
            {title}
          </Label>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        {toggle ? (
          <Switch
            id={switchId}
            data-testid={toggle.testId}
            checked={toggle.enabled}
            onCheckedChange={toggle.onEnabledChange}
            disabled={disabled}
          />
        ) : null}
      </div>
      {open ? <div className="space-y-6">{children}</div> : null}
    </section>
  );
}
