import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import {
  createTestUser,
  seedCashbookEntry,
  seedCouple,
  seedDefaultCategories,
  seedUserDocument,
  writeOwnUserDocAsUser,
} from '../helpers/emulator';

const EMAIL_1 = 'user1@test.com';
const PASSWORD = 'testpassword123';

/** 로그인한 페이지의 토큰으로 서버 API를 직접 부르고 상태 코드와 응답 본문(글)을 돌려준다. */
async function callApi(page: Page, path: string, body: unknown) {
  return page.evaluate(
    async ({ path, body }) => {
      const w = window as unknown as {
        __auth: { currentUser: { getIdToken: () => Promise<string> } };
      };
      const token = await w.__auth.currentUser.getIdToken();
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      return { status: res.status, text: await res.text() };
    },
    { path, body }
  );
}

// 서버(Admin SDK)는 보안 규칙을 거치지 않는다. users/{uid}.coupleId는 본인이 바꿀 수 있으므로,
// 서버는 그 커플의 memberUids에 요청한 사람이 들어 있는지까지 확인해야 한다 (docs/04-auth-flow.md).
test.describe('서버 API — 커플 멤버 확인', () => {
  test('내 문서의 coupleId를 다른 커플로 바꿔도 그 커플의 데이터를 읽지 못한다', async ({
    authedContext,
  }) => {
    const { page, uid } = authedContext;

    // 남의 커플과 그 커플의 내역
    const strangerUid = await createTestUser('stranger@test.com', PASSWORD);
    const otherCoupleId = await seedCouple({ uid: strangerUid, inviteCode: 'OTHER1' });
    await seedUserDocument(strangerUid, 'stranger@test.com', otherCoupleId);
    await seedDefaultCategories(otherCoupleId);
    await seedCashbookEntry(otherCoupleId, strangerUid, {
      type: 'expense',
      amount: 77000,
      category: '식비',
      description: '남의커플비밀내역',
      date: new Date().toISOString(),
    });

    // 보안 규칙상 본인 문서의 coupleId는 다른 값으로 바꿀 수 있다
    expect(await writeOwnUserDocAsUser(EMAIL_1, PASSWORD, uid, otherCoupleId)).toBe(200);

    const assistant = await callApi(page, '/api/ai/assistant', {
      message: '최근 내역 알려줘',
      history: [],
      categories: [],
    });
    expect(assistant.text).not.toContain('남의커플비밀내역');
    expect(assistant.status).toBe(403);

    // 같은 인증을 쓰는 다른 AI API도 막힌다
    const parse = await callApi(page, '/api/ai/parse-entries', { text: '점심 9000원' });
    expect(parse.status).toBe(403);
  });
});
