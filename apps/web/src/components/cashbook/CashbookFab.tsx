'use client';

import { useTranslations } from 'next-intl';
import { usePathname } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Fab } from '@uandi/ui';
import { AssistantFab, type AssistantFabProps } from '@/components/cashbook/assistant/AssistantFab';
import { openQuickAddSheet } from '@/components/cashbook/QuickAddSheet';
import { isChromelessRoute } from '@/components/shell/chromeless-routes';
import { useCollapseOnScroll } from '@/hooks/useCollapseOnScroll';
import { CASHBOOK_ROUTES } from '@/lib/cashbook-routes';

/** 아래로 스크롤하는 동안 문구를 접는 말랑이 버튼. 화면마다 key를 달리해 펼친 상태로 시작한다. */
function ScrollAwareAssistantFab(props: AssistantFabProps) {
  return <AssistantFab {...props} collapsed={useCollapseOnScroll()} />;
}

/**
 * 가계부 전역 플로팅 버튼.
 *
 * - 대시보드: 말랑이 얼굴과 "말랑이에게 말하기" 문구가 든 알약 모양(`AssistantFab`). 누르면 전역
 *   QuickAddBridge가 듣는 `uandi:quick-add` 이벤트를 보내 말랑이 대화 페이지로 간다.
 * - **내역 페이지에서는** 그 자리에 대화 이전의 + 버튼을 둔다. 누르면 빠른 추가 시트
 *   (입력 → 미리보기 → 저장, 직접 입력)가 열린다. 대화로 적는 방식과 나란히 쓰며 비교하기 위해서다.
 * - **현금흐름에서는** 같은 말랑이 버튼에 "말랑이에게 계획 말하기" 문구를 쓴다. 계획을 넣는 유일한 입구다.
 *
 * 네이티브 앱의 플로팅 버블은 앱이 백그라운드일 때만(다른 앱 위에) 뜨고,
 * 포그라운드(웹뷰 화면)에서는 추가 버튼이 없다. 따라서 웹 FAB는 네이티브에서도
 * 노출해야 하며, 백그라운드에서는 웹뷰 자체가 보이지 않아 이중 노출도 생기지 않는다.
 *
 * 풀스크린(chromeless) 편집 화면(설정·카테고리·위저드 등)과 그 밖의 하위 화면에서는 숨긴다.
 */
export function CashbookFab() {
  const t = useTranslations('cashbook.history');
  const tForecast = useTranslations('cashbook.forecast.askAssistant');
  const pathname = usePathname();

  if (isChromelessRoute(pathname)) return null;

  if (pathname === CASHBOOK_ROUTES.history) {
    return (
      <Fab
        icon={<Plus size={24} aria-hidden />}
        label={t('quickAdd')}
        data-testid="history-add-fab"
        onClick={() => openQuickAddSheet()}
      />
    );
  }

  const openAssistant = () => window.dispatchEvent(new Event('uandi:quick-add'));

  if (pathname === CASHBOOK_ROUTES.cashflow) {
    return (
      <ScrollAwareAssistantFab
        key="cashflow"
        label={tForecast('label')}
        data-testid="forecast-ask-assistant"
        onClick={openAssistant}
      />
    );
  }

  // 그 밖의 하위 화면(분석·예산)에는 말랑이 버튼을 두지 않는다 — 그 화면의 버튼을 가리고,
  // 대화로 넘어가는 오조작만 만든다. 하위 화면에서는 ←로 대시보드에 돌아와 연다.
  if (pathname !== CASHBOOK_ROUTES.dashboard) return null;

  return (
    <ScrollAwareAssistantFab key="dashboard" data-testid="cashbook-fab" onClick={openAssistant} />
  );
}
