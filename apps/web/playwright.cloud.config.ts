import config from './playwright.config';

// Claude Code 클라우드 세션 전용 설정 — docs/05-testing-strategy.md 「클라우드 세션에서 실행」.
// 클라우드 컨테이너에는 Chromium이 /opt/pw-browsers 에 미리 깔려 있지만, 저장소의 Playwright가 찾는
// 빌드 번호와 달라 그대로는 실행되지 않는다(`playwright install`은 하지 않는다). 그 브라우저를 직접 가리킨다.
// 나머지(웹 서버, 에뮬레이터 주소, 프로젝트)는 기본 설정과 같다.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? '/opt/pw-browsers/chromium';

export default {
  ...config,
  projects: config.projects?.map((project) => ({
    ...project,
    use: {
      ...project.use,
      launchOptions: { ...project.use?.launchOptions, executablePath },
    },
  })),
};
