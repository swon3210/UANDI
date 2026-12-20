import config from './playwright.config';

// Claude Code 클라우드 세션 전용 설정 — docs/05-testing-strategy.md 「클라우드 세션에서 실행」.
// 클라우드 컨테이너에는 Chromium이 /opt/pw-browsers 에 미리 깔려 있지만, 저장소의 Playwright가 찾는
// 빌드 번호와 달라 그대로는 실행되지 않는다(`playwright install`은 하지 않는다). 그 브라우저를 직접 가리킨다.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? '/opt/pw-browsers/chromium';

// 클라우드 컨테이너에서는 next dev 가 화면을 처음 컴파일하는 데 20~30초 걸린다. 기본값(테스트 30초,
// expect 5초)이면 새 화면으로 처음 이동하는 단계가 시간 초과로 실패한다 — 같은 테스트를 다시 돌리면 6초 만에 통과한다.
// 그래서 대기 시간만 늘린다. 로컬 설정은 그대로다.
export default {
  ...config,
  timeout: Math.max(config.timeout ?? 30_000, 90_000),
  expect: { ...config.expect, timeout: Math.max(config.expect?.timeout ?? 5_000, 30_000) },
  projects: config.projects?.map((project) => ({
    ...project,
    use: {
      ...project.use,
      navigationTimeout: 60_000,
      launchOptions: { ...project.use?.launchOptions, executablePath },
    },
  })),
};
