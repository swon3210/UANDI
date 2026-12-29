import type { CoreMetrics } from '@/services/admin-metrics';
import { AdminBarTable } from './AdminBarTable';

const WEEK_LABELS = ['안 적음', '1주', '2주', '3주', '4주 모두'];

/** 기록 주기 — 핵심 지표의 7일이 알맞은 길이인지 판단할 때 본다(docs/12-metrics.md). */
export function AdminRhythmCard({ rhythm }: { rhythm: CoreMetrics['rhythm'] }) {
  const total = rhythm.all.reduce((a, b) => a + b, 0);
  return (
    <section
      data-testid="admin-metrics-rhythm"
      className="grid gap-4 rounded-xl border border-border bg-card p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-6"
    >
      <div>
        <h2 className="text-sm font-semibold">기록 주기</h2>
        <p className="mt-1 break-keep text-xs text-muted-foreground">
          최근 4주 중 직접 적은 주가 몇 번인지예요. 「1주」가 많으면 한 달에 한 번 몰아 적는 집이
          많다는 뜻이라, 살아 있는 가계부의 기준인 7일을 늘릴지 살펴봐요.
        </p>
      </div>
      {total === 0 ? (
        <p className="text-sm text-muted-foreground">첫 기록이 4주를 넘은 가계부가 아직 없어요</p>
      ) : (
        <AdminBarTable
          labelHeader="적은 주"
          columns={['전체', '커플', '혼자']}
          rows={WEEK_LABELS.map((label, i) => ({
            key: label,
            label,
            value: rhythm.all[i] ?? 0,
            cells: [rhythm.all[i], rhythm.couple[i], rhythm.solo[i]],
          }))}
        />
      )}
    </section>
  );
}
