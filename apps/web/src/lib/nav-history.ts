/**
 * 이 문서(탭) 안에서의 앱 내 이동 기록. BackButton과 하단 탭이 router.back()을 써도 되는지 판단한다.
 * 모듈 상태라 새로고침·딥링크 직접 진입 시 비어 있는 상태로 시작한다.
 *
 * 브라우저 기록을 앱 안의 경로만으로 흉내 낸 스택이다. push는 쌓고, 뒤로가기(popstate)는 걷어내고,
 * replace는 호출하는 쪽이 markNextAsReplace()로 알려 준다.
 */
let stack: string[] = [];
let nextMove: 'push' | 'replace' | 'root' | 'pop' = 'push';

/** 경로가 바뀔 때마다 호출한다(NavigationTracker). */
export function recordPath(path: string) {
  const move = nextMove;
  if (path === stack.at(-1)) return;
  nextMove = 'push';

  if (move === 'root') {
    stack = [path];
    return;
  }
  if (move === 'replace') {
    stack = [...stack.slice(0, -1), path];
    return;
  }
  if (move === 'pop') {
    const index = stack.lastIndexOf(path);
    // 기록에 없는 곳이면 이 문서가 열리기 전에 쌓인 앞 기록이거나 앞으로 가기다
    if (index >= 0) {
      stack = stack.slice(0, index + 1);
      return;
    }
  }
  stack = [...stack, path];
}

/**
 * 뒤로/앞으로 가기로 주소가 바뀌었을 때 호출한다(NavigationTracker의 popstate).
 * 오버레이를 닫는 뒤로가기는 경로가 그대로라 무시한다.
 */
export function markNextAsPop(path: string) {
  if (path !== stack.at(-1)) nextMove = 'pop';
}

/** 직전 앱 내 경로. 새로고침·딥링크 직후면 null. (의견 보내기의 자동 첨부 정보) */
export function getPreviousPath() {
  return stack.at(-2) ?? null;
}

/** 직전 기록이 앱 안의 페이지면 true — router.back()으로 돌아가도 앱을 벗어나지 않는다. */
export function hasInAppPrevious() {
  return stack.length > 1;
}

/**
 * 부모 경로로 replace 하기 직전에 호출한다. replace는 기록을 쌓지 않으므로,
 * 다음 페이지는 "이전 기록 없음"으로 취급해야 그다음 뒤로가기도 앱 밖으로 나가지 않는다.
 */
export function markNextAsRoot() {
  nextMove = 'root';
}

/** 지금 페이지를 다른 페이지로 바꾸는 replace 직전에 호출한다(하단 탭). 그 앞의 기록은 그대로 남는다. */
export function markNextAsReplace() {
  nextMove = 'replace';
}
