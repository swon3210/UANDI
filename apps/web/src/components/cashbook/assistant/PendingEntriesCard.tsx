'use client';

import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { Skeleton } from '@uandi/ui';
import type { PendingCard, ReadingProgress } from './assistant-types';

type PendingEntriesCardProps = {
  pending: PendingCard;
  /** 첨부를 읽는 중이면 몇 장을 읽었는지(읽는 중 카드에서만 쓴다) */
  progress?: ReadingProgress;
};

/** 읽는 중 카드에 그리는 뼈대 줄 수 — 몇 건이 나올지는 읽어 봐야 안다 */
const READING_ROWS = 3;

/**
 * 답이 오기 전에 먼저 자리를 잡아 두는 카드. 저장 카드·확인 카드와 같은 틀에 뼈대 줄만 그려,
 * 보내자마자 "내 말을 받아 적고 있다"는 것이 보이고 답이 왔을 때 화면이 크게 밀리지 않는다.
 * 글만 보고 짐작해 띄우는 것이라 버튼이 없고, 답이 오면 실제 카드(또는 글)로 바뀐다.
 */
export function PendingEntriesCard({ pending, progress }: PendingEntriesCardProps) {
  const t = useTranslations('cashbook.assistant.pending');
  const isReading = pending.kind === 'reading';
  const rows = isReading ? READING_ROWS : Math.max(1, pending.rows);
  const total = isReading && progress && progress.total > 1 ? progress.total : 0;
  const done = total > 0 ? Math.min(progress?.done ?? 0, total) : 0;

  return (
    <section
      data-testid="pending-entries-card"
      data-kind={pending.kind}
      aria-busy="true"
      className="rounded-xl border border-border bg-card p-3"
    >
      <header className="flex items-center gap-2">
        <Loader2 size={16} className="shrink-0 animate-spin text-muted-foreground" aria-hidden />
        <h3 className="min-w-0 flex-1 text-sm font-semibold text-foreground">
          {t(isReading ? 'reading' : 'writing')}
        </h3>
        {total > 0 && (
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {done}/{total}
          </span>
        )}
      </header>

      {total > 0 && (
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          aria-label={t('reading')}
          data-testid="pending-entries-progress"
          className="mt-2 h-1 overflow-hidden rounded-full bg-secondary"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300"
            style={{ width: `${(done / total) * 100}%` }}
          />
        </div>
      )}

      <ul className="mt-2 divide-y divide-border" aria-hidden>
        {Array.from({ length: rows }, (_, index) => (
          <li key={index} data-testid="pending-entry-row" className="flex items-center gap-3 py-2">
            <Skeleton className="size-9 shrink-0 rounded-lg" />
            <span className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-16" />
              <Skeleton className="h-3 w-28" />
            </span>
            <Skeleton className="h-4 w-14 shrink-0" />
          </li>
        ))}
      </ul>
    </section>
  );
}
