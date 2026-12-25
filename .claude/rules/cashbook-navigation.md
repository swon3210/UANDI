# 가계부 내비게이션: 하단 탭 세 개 + 뒤로가기 트리

가계부 서비스는 **하단 탭(대시보드 · 내역 · 현금흐름)** 이 뼈대고, 다른 페이지는 모두 거기서 드릴다운한다.
탭 가운데 대시보드(`/inner/cashbook`)가 루트다. 상세는 `docs/pages/inner/cashbook-bottom-nav.md`.
새 가계부 페이지를 만들거나 진입점을 바꿀 때 아래를 따른다.

## 규칙

1. **탭 화면의 헤더 좌측은 비워 두고, 그 밖의 페이지는 항상 뒤로가기(←)다.** 사이드바 토글(☰)은 없다(2026-12 제거).
   - 탭 화면은 `PageHeader`를 `leftSlot` 없이 쓴다(로고도 두지 않는다). 그 밖의 페이지가 `PageHeader`를 쓰면
     `leftSlot={<BackButton ... />}`를 반드시 넘긴다.
   - 예외: 기록이 여러 단계 쌓이는 흐름(예산 위저드)을 지나 도착한 페이지는 ←가 대시보드에 닿지 않는다.
     이때만 URL 표식(`?from=onboarding`)으로 헤더 우측에 `@/components/shell/HomeButton`("홈으로")을 함께 둔다.
2. 뒤로가기는 직접 구현하지 말고 **`@/components/shell/BackButton`** 을 쓴다.
   - 앱 안에서 이동해 왔으면 `router.back()`(대시보드 기간·필터 쿼리 복원),
     딥링크·새로고침 직후처럼 앱 내 기록이 없으면 `fallbackHref`(부모 경로)로 replace 한다.
   - 판단은 `NavigationTracker`(providers)가 기록하는 `@/lib/nav-history`로 한다.
     `window.history.length`는 앱 밖 기록까지 세므로 쓰지 않는다.
   - `fallbackHref`는 **트리상 부모**로 지정한다. 생략하면 대시보드.
   - `router.replace`로 화면을 바꾸면 직전에 `markNextAsReplace()`(또는 `markNextAsRoot()`)를 불러 기록을 맞춘다.
3. **탭은 `CashbookTabs`만 그린다.** 경로가 탭 화면과 정확히 같을 때만 보인다. 탭으로 옮길 때 기록은
   `대시보드` 또는 `대시보드 → 다른 탭 하나`로 유지한다(뒤로가기 한 번에 대시보드).
   - 탭을 늘리거나 하위 페이지에 탭을 띄우지 않는다. 새 페이지의 진입점은 부모 페이지 안의 버튼/링크로 만든다.
   - 탭과 하는 일이 같은 링크를 탭 화면에 따로 두지 않는다. 기간·카테고리를 가지고 가는 링크는 괜찮다.
   - 탭 화면의 본문 아래 여백은 `pb-[var(--fab-clearance)]`로 둔다(탭 바 + FAB 자리).
4. 헤더 제목은 페이지 이름 그대로("내역", "현금흐름" 등). 하위 페이지에 "가계부"를 제목으로 쓰지 않는다.

## 현재 트리

```
하단 탭: 대시보드 /inner/cashbook · 내역 /history · 현금흐름 /cashflow     (헤더 좌측 빈칸, 안드로이드 뒤로가기는 대시보드로)

대시보드 /inner/cashbook
├─ 말랑이 /assistant                    ← 말랑이 버튼(FAB). 내역 추가·이동·설정·계획을 대화로
│                                         (현금흐름의 FAB [말랑이에게 계획 말하기]로도 들어온다 — ←는 기록대로 현금흐름)
│                                         (내역 페이지의 FAB는 말랑이 버튼이 아니라 + 버튼 — 빠른 추가 시트)
├─ 내역 /history                        ← 하단 탭, 대시보드 지출 합계·최근 내역(보던 기간·카테고리로)
├─ 현금흐름 /cashflow                    ← 하단 탭, 대시보드 "들어올 돈" 카드의 "현금흐름 보기"
├─ 카테고리 AI 분석 /analysis            ← 기간 비교 아래 AI 요약 카드의 "전체 리포트 보기"
├─ 공지사항 /announcements · 의견 보내기 /settings/feedback   ← 프로필 메뉴 (모든 페이지)
└─ 가계부 설정 /settings                 ← 프로필 메뉴 → 설정
   ├─ 예산 /plan/annual (+ wizard·items·bulk-edit)
   ├─ 카테고리 /categories → 미분류 /categories/orphans
   ├─ 알림 /history/weekly/notifications
   └─ 배경 꾸미기 /settings/background     ← 설정 "화면" 섹션의 한 줄 (배경 사진·투명도)
```

올해 목표가 없으면 대시보드 진입 시 목표 위저드로 연 1회 자동 이동한다(`useCashbookEntryAutoOpen`).
