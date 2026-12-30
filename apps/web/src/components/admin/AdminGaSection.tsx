import type { ReactNode } from 'react';
import dayjs from 'dayjs';
import { Button, Skeleton } from '@uandi/ui';
import type { GaPeriodPair, GaReport, GaStep } from '@/services/admin-metrics';
import { AdminBarTable } from './AdminBarTable';

const STEP_LABELS: Record<GaStep, string> = {
  sign_up: '가입',
  couple_created: '가계부 만들기',
  couple_joined: '초대받아 합류',
};

/** docs/09-analytics.md 「feature_used」 표의 값 */
const FEATURE_LABELS: Record<string, string> = {
  entry_add: '내역 추가',
  assistant_chat: '말랑이 대화',
  recurrence: '정기 발생',
  prediction_review: '예상 내역 확인',
  calendar_view: '달력 보기',
  budget: '예산',
  forecast_plan: '현금흐름 계획',
  forecast_balance: '현금흐름 잔액',
  nudge: '콕 찌르기',
};

const PAGE_LABELS: Record<string, string> = {
  '/inner/cashbook': '대시보드',
  '/inner/cashbook/history': '내역',
  '/inner/cashbook/cashflow': '현금흐름',
  '/inner/cashbook/assistant': '말랑이',
  '/inner/cashbook/analysis': '카테고리 AI 분석',
  '/inner/cashbook/categories': '카테고리',
  '/inner/cashbook/plan/annual': '예산',
  '/inner/cashbook/plan/annual/items': '예산 항목',
  '/inner/cashbook/settings': '가계부 설정',
  '/onboarding': '온보딩',
  '/announcements': '공지사항',
  '/': '첫 화면',
};

const PERIOD_COLUMNS = ['이번 7일', '그 전 7일'];
const periodCells = (users: GaPeriodPair) => [`${users.current}명`, `${users.previous}명`];

function Block({ title, why, children }: { title: string; why: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mb-4 mt-1 break-keep text-xs text-muted-foreground">{why}</p>
      {children}
    </div>
  );
}

const empty = <p className="text-sm text-muted-foreground">이 기간에 기록된 값이 없어요</p>;

function Report({ report }: { report: GaReport }) {
  const { activeUsers, steps, features, pages } = report;
  return (
    <>
      <p data-testid="admin-ga-active-users" className="text-sm">
        앱을 쓴 사람 <strong className="font-semibold">{activeUsers.current}명</strong>
        <span className="text-muted-foreground"> · 그 전 7일 {activeUsers.previous}명</span>
      </p>
      <div className="grid items-start gap-3 lg:grid-cols-3">
        <Block
          title="가입 흐름"
          why="활성화와 연결이 낮을 때. 동의를 묻기 전에 하는 일이라 거의 잡히지 않아요"
        >
          <AdminBarTable
            testId="admin-ga-steps"
            labelHeader="한 일"
            columns={PERIOD_COLUMNS}
            rows={steps.map(({ step, users }) => ({
              key: step,
              label: STEP_LABELS[step],
              value: users.current,
              cells: periodCells(users),
            }))}
          />
        </Block>
        <Block title="많이 쓴 기능" why="유지가 낮을 때, 어떤 기능을 덜 쓰는지">
          {features === null ? (
            <p className="text-sm text-muted-foreground">
              GA4 관리 → 맞춤 정의에 이벤트 범위로 <code>feature</code>를 등록하면 보여요
            </p>
          ) : features.length === 0 ? (
            empty
          ) : (
            <AdminBarTable
              testId="admin-ga-features"
              labelHeader="기능"
              columns={[...PERIOD_COLUMNS, '횟수']}
              rows={features.map(({ feature, users, events }) => ({
                key: feature,
                label: FEATURE_LABELS[feature] ?? feature,
                value: users.current,
                cells: [...periodCells(users), `${events}회`],
              }))}
            />
          )}
        </Block>
        <Block title="많이 본 화면" why="함께 보기가 낮을 때, 무엇을 보러 오는지">
          {pages.length === 0 ? (
            empty
          ) : (
            <AdminBarTable
              testId="admin-ga-pages"
              labelHeader="화면"
              columns={PERIOD_COLUMNS}
              rows={pages.map(({ path, users }) => ({
                key: path,
                label: PAGE_LABELS[path] ?? path,
                value: users.current,
                cells: periodCells(users),
              }))}
            />
          )}
        </Block>
      </div>
    </>
  );
}

/** GA 조회 상태. not_configured = 서버에 GA4_PROPERTY_ID 가 없음 */
export type AdminGaState =
  | { status: 'loading' }
  | { status: 'not_configured' }
  | { status: 'error'; message: string }
  | { status: 'ready'; report: GaReport };

type AdminGaSectionProps = { ga: AdminGaState; onRetry: () => void };

/** 핵심 지표와 같은 7일의 GA4 값(docs/pages/11-admin-metrics.md 「GA로 보는 이유」). */
export function AdminGaSection({ ga, onRetry }: AdminGaSectionProps) {
  return (
    <section data-testid="admin-metrics-ga" className="space-y-3">
      <div>
        <h2 className="text-base font-semibold">왜 그럴까? (GA)</h2>
        <p className="break-keep text-xs text-muted-foreground">
          {ga.status === 'ready'
            ? `${dayjs(ga.report.from).format('M월 D일')}~${dayjs(ga.report.to).format('M월 D일')} · `
            : null}
          GA는 이용 기록 보내기에 동의한 사람만 세요. 위 숫자와 나누거나 빼지 마세요. 최근 하루이틀
          값은 늦게 채워져 적게 나올 수 있고, 우리·데모 계정도 들어 있어요.
          {ga.status === 'ready' && ga.report.timeZone && ga.report.timeZone !== 'Asia/Seoul'
            ? ` GA 시간대가 ${ga.report.timeZone}라 하루의 시작이 서울과 달라요.`
            : null}
        </p>
      </div>
      {ga.status === 'loading' ? <Skeleton className="h-64 w-full rounded-xl" /> : null}
      {ga.status === 'not_configured' ? (
        <div className="rounded-xl border border-border bg-card p-5 text-sm">
          <p className="font-semibold">GA를 연결하면 여기에서 같이 볼 수 있어요</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
            <li>Google Cloud 콘솔에서 Google Analytics Data API를 켜요</li>
            <li>GA4 관리 → 속성 액세스 관리에 서비스 계정 이메일을 뷰어로 추가해요</li>
            <li>
              Vercel 환경변수 <code>GA4_PROPERTY_ID</code>에 숫자로 된 속성 ID를 넣고 다시 배포해요
            </li>
          </ol>
        </div>
      ) : null}
      {ga.status === 'error' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-5">
          <p className="text-sm">GA 값을 가져오지 못했어요. {ga.message}</p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            다시 시도
          </Button>
        </div>
      ) : null}
      {ga.status === 'ready' ? <Report report={ga.report} /> : null}
    </section>
  );
}
