import { useRef, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Timestamp } from 'firebase/firestore';
import { Plus, User as UserIcon } from 'lucide-react';
import { Avatar, AvatarFallback, Fab, Header, Logo } from '@uandi/ui';
import type { CashbookCategory, CashbookEntry } from '@/types';
import { AssistantFab } from '@/components/cashbook/assistant/AssistantFab';
import { IncomeExpenseMeter } from '@/components/dashboard/IncomeExpenseMeter';
import { RecentEntriesCard } from '@/components/dashboard/RecentEntriesCard';
import { UpcomingIncomeCard } from '@/components/dashboard/UpcomingIncomeCard';
import { CashbookFilterBar } from './CashbookFilterBar';
import { CashbookTabBar, type CashbookTab } from './CashbookTabBar';
import { EntryCard } from './EntryCard';
import { HistoryViewToggle } from './HistoryViewToggle';
import { ForecastMonthStrip } from './forecast/ForecastMonthStrip';
import { ForecastSummaryCard } from './forecast/ForecastSummaryCard';
import { TODAY, makeForecast, withIcons } from './forecast/ForecastSummaryCard.stories';
import { ForecastUpcomingList } from './forecast/ForecastUpcomingList';

const noop = () => {};
const stamp = (day: number) => Timestamp.fromDate(new Date(2026, 11, day, 12));

const food: CashbookCategory = {
  id: 'cat-food',
  coupleId: 'c1',
  group: 'expense',
  subGroup: 'variable_common',
  name: '식비',
  icon: 'bowl_food',
  color: '#D8635A',
  isDefault: true,
  sortOrder: 0,
  parentCategoryId: null,
  description: '',
  examples: [],
  createdAt: stamp(1),
};

const entries: CashbookEntry[] = [
  ['김치찌개', 9000],
  ['장보기', 64200],
  ['커피', 5500],
  ['저녁 외식', 48000],
  ['빵집', 12300],
  ['편의점', 4800],
  ['점심', 11000],
  ['치킨', 23000],
  ['과일', 18900],
].map(([description, amount], i) => ({
  id: `e${i}`,
  coupleId: 'c1',
  createdBy: 'u1',
  type: 'expense',
  amount: amount as number,
  category: '식비',
  description: description as string,
  date: stamp(20 - i),
  createdAt: stamp(20 - i),
}));

const forecast = makeForecast();

function DashboardBody() {
  return (
    <>
      <div className="rounded-xl border border-border bg-card p-4">
        <IncomeExpenseMeter income={3_200_000} expense={2_100_000} />
      </div>
      <UpcomingIncomeCard
        cashflowHref="#"
        items={[
          {
            id: 'salary',
            category: '정기급여',
            date: new Date(2026, 11, 25, 12),
            amount: 3_000_000,
            icon: 'briefcase',
            color: '#4CAF86',
          },
        ]}
      />
      <RecentEntriesCard categories={[food]} historyHref="#" entries={entries} />
      <div className="h-[420px] rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
        카테고리·기간 비교 등 기존 카드 자리
      </div>
    </>
  );
}

function HistoryBody() {
  return (
    <>
      <HistoryViewToggle value="list" onChange={noop} />
      <CashbookFilterBar
        period={{ mode: 'month', year: 2026, month: 11 }}
        periodLabel="2026년 12월"
        activeCount={0}
        canGoNext={false}
        sort="latest"
        onSortChange={noop}
        onOpen={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
      />
      <div className="space-y-2">
        {entries.map((entry) => (
          <EntryCard key={entry.id} entry={entry} category={food} onClick={noop} showDate />
        ))}
      </div>
    </>
  );
}

function CashflowBody() {
  return (
    <>
      <ForecastSummaryCard forecast={forecast} today={TODAY} onBalanceClick={noop} />
      <ForecastMonthStrip
        months={forecast.months}
        mode={forecast.mode}
        variableBasis={forecast.variableBasis}
      />
      <ForecastUpcomingList items={withIcons(forecast.items)} onPlanClick={noop} />
    </>
  );
}

const SCREENS = {
  dashboard: { title: '대시보드', Body: DashboardBody },
  history: { title: '내역', Body: HistoryBody },
  cashflow: { title: '현금흐름', Body: CashflowBody },
} satisfies Record<CashbookTab, { title: string; Body: () => React.ReactNode }>;

/** 실제 화면 모양의 시안. 탭을 누르면 화면이 바뀌고, 아래로 스크롤하면 말랑이 버튼 문구가 접힌다. */
function ScreenMock({ initialTab }: { initialTab: CashbookTab }) {
  const [tab, setTab] = useState(initialTab);
  const [collapsed, setCollapsed] = useState(false);
  const lastTop = useRef(0);
  const { title, Body } = SCREENS[tab];

  return (
    <div
      className="mx-auto h-[780px] max-w-[390px] overflow-hidden border border-border bg-background"
      data-space="inner"
      // fixed 요소가 이 상자 안에 자리 잡게 한다
      style={{ transform: 'translateZ(0)' }}
    >
      <div
        key={tab}
        className="h-full overflow-y-auto"
        data-testid="mock-scroll"
        onScroll={(e) => {
          const top = e.currentTarget.scrollTop;
          if (Math.abs(top - lastTop.current) < 8 && top > 0) return;
          setCollapsed(top > 0 && top > lastTop.current);
          lastTop.current = top;
        }}
      >
        <Header
          title={title}
          leftSlot={<Logo variant="icon" className="h-7 w-auto" />}
          rightSlot={
            <Avatar className="h-8 w-8">
              <AvatarFallback>
                <UserIcon size={16} />
              </AvatarFallback>
            </Avatar>
          }
        />
        <main className="space-y-4 px-4 pb-[calc(var(--bottom-nav-height)+var(--fab-gap)+4.5rem)] pt-4">
          <Body />
        </main>
      </div>
      {tab === 'history' ? (
        <Fab icon={<Plus size={24} aria-hidden />} label="내역 추가" />
      ) : (
        <AssistantFab
          collapsed={collapsed}
          label={tab === 'cashflow' ? '말랑이에게 계획 말하기' : undefined}
        />
      )}
      <CashbookTabBar
        activeTab={tab}
        onTabClick={(next, event) => {
          event.preventDefault();
          lastTop.current = 0;
          setCollapsed(false);
          setTab(next);
        }}
      />
    </div>
  );
}

const meta: Meta<typeof ScreenMock> = {
  title: 'Cashbook/CashbookTabBar',
  component: ScreenMock,
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof ScreenMock>;

/** 대시보드 — 탭을 눌러 세 화면을 오갈 수 있다 */
export const Dashboard: Story = { args: { initialTab: 'dashboard' } };

/** 내역 — FAB는 지금처럼 + 버튼 */
export const History: Story = { args: { initialTab: 'history' } };

/** 현금흐름 — 스크롤하면 말랑이 버튼 문구가 접힌다 */
export const Cashflow: Story = { args: { initialTab: 'cashflow' } };
