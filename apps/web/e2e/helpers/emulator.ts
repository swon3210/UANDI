import { createHash } from 'node:crypto';

import type { CoreMetricsSnapshot } from '../../src/services/admin-metrics';
import { AUTH_EMULATOR, FIRESTORE_EMULATOR, PROJECT_ID } from './emulator-hosts';

export async function clearEmulatorData() {
  await Promise.all([
    fetch(
      `${FIRESTORE_EMULATOR}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
      { method: 'DELETE' }
    ),
    fetch(`${AUTH_EMULATOR}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: 'DELETE' }),
  ]);
}

export async function createTestUser(email: string, password: string): Promise<string> {
  const res = await fetch(
    `${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  const { localId } = (await res.json()) as { localId: string };
  return localId;
}

/**
 * 가입일·마지막 로그인 시각을 지정해 계정을 만든다(로그인은 할 수 없다 — 어드민 사용자 현황의 상태 분류 테스트용).
 * 시각은 epoch ms. Auth 가져오기 API(batchCreate)는 메타데이터를 그대로 받는다.
 */
export async function createTestUserWithTimes(
  email: string,
  times: { createdAt: number; lastLoginAt: number }
): Promise<string> {
  const localId = `seeded-${email.replace(/[^a-z0-9]/gi, '-')}`;
  const res = await fetch(
    `${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts:batchCreate`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        users: [
          {
            localId,
            email,
            createdAt: String(times.createdAt),
            lastLoginAt: String(times.lastLoginAt),
          },
        ],
      }),
    }
  );
  const json = (await res.json()) as { error?: unknown[] };
  if (!res.ok || json.error?.length) {
    throw new Error(`createTestUserWithTimes(${email}) 실패: ${JSON.stringify(json)}`);
  }
  return localId;
}

/** 에뮬레이터가 받아 주는 가짜 Apple ID 토큰(JSON 문자열). 같은 sub 는 같은 계정이다 */
export function fakeAppleIdToken(email: string, sub: string): string {
  return JSON.stringify({ sub, email, email_verified: true });
}

/** Apple 로그인으로 가입한 계정(providerId: apple.com)을 만든다 — Apple 연결 끊기 테스트용 */
export async function createAppleTestUser(email: string, sub: string): Promise<string> {
  const postBody = `id_token=${encodeURIComponent(fakeAppleIdToken(email, sub))}&providerId=apple.com`;
  const res = await fetch(
    `${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postBody, requestUri: 'http://localhost', returnSecureToken: true }),
    }
  );
  const { localId } = (await res.json()) as { localId: string };
  return localId;
}

export async function seedUserDocument(
  uid: string,
  email: string,
  coupleId: string | null = null,
  options: {
    displayName?: string;
    photoURL?: string | null;
    locale?: 'ko' | 'en';
    /** 이용 기록 보내기 답. 기본은 「보내지 않음」(동의 시트가 다른 테스트를 가리지 않게), null 이면 아직 묻지 않음 */
    analyticsConsent?: boolean | null;
  } = {}
) {
  const { displayName = 'Test User', photoURL = null, locale, analyticsConsent = false } = options;
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          uid: { stringValue: uid },
          email: { stringValue: email },
          displayName: { stringValue: displayName },
          photoURL: photoURL ? { stringValue: photoURL } : { nullValue: null },
          ...(locale ? { locale: { stringValue: locale } } : {}),
          ...(analyticsConsent !== null
            ? {
                analyticsConsent: {
                  mapValue: {
                    fields: {
                      granted: { booleanValue: analyticsConsent },
                      updatedAt: { timestampValue: new Date().toISOString() },
                    },
                  },
                },
              }
            : {}),
          coupleId: coupleId ? { stringValue: coupleId } : { nullValue: null },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      }),
    }
  );
}

type SeedCoupleOptions = {
  uid: string;
  inviteCode?: string;
  expiresInMs?: number; // 기본: 48h, 음수 = 이미 만료
  secondMemberUid?: string;
  /** inviteCodes/{code}.createdByName — 코드 입력 화면의 "OO님의 초대예요" 힌트에 쓰인다 */
  createdByName?: string;
};

export async function seedCouple(options: SeedCoupleOptions): Promise<string> {
  const {
    uid,
    inviteCode = 'TEST99',
    expiresInMs = 48 * 60 * 60 * 1000,
    secondMemberUid,
    createdByName,
  } = options;
  const coupleId = `couple-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const expiresAt = new Date(Date.now() + expiresInMs).toISOString();

  const memberValues = [{ stringValue: uid }];
  if (secondMemberUid) memberValues.push({ stringValue: secondMemberUid });

  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          id: { stringValue: coupleId },
          memberUids: { arrayValue: { values: memberValues } },
          inviteCode: { stringValue: inviteCode },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      }),
    }
  );

  // inviteCodes/{code} 인덱스 동기 시드 — 두 멤버가 모두 있으면 consumedBy를 채워 "만석" 상태로 표현
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/inviteCodes/${inviteCode}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          code: { stringValue: inviteCode },
          coupleId: { stringValue: coupleId },
          createdBy: { stringValue: uid },
          ...(createdByName ? { createdByName: { stringValue: createdByName } } : {}),
          expiresAt: { timestampValue: expiresAt },
          consumedBy: secondMemberUid ? { stringValue: secondMemberUid } : { nullValue: null },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      }),
    }
  );

  return coupleId;
}

/**
 * 두 번째 유저가 초대 코드로 합류하는 상황을 에뮬레이터 REST(owner)로 재현한다.
 * (브라우저 쪽 유저는 상대 users 문서를 쓸 수 없고, page.evaluate에선 firebase 모듈을 못 불러온다)
 * inviteCodes.consumedBy → couples.memberUids 추가 → users/{uid2}.coupleId 순서로 갱신하고 coupleId를 돌려준다.
 */
export async function simulatePartnerJoin(
  code: string,
  uid2: string,
  email2: string,
  displayName2: string
): Promise<string> {
  const base = `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' };

  const codeRes = await fetch(`${base}/inviteCodes/${code}`, { headers });
  const codeDoc = (await codeRes.json()) as { fields: { coupleId: { stringValue: string } } };
  const coupleId = codeDoc.fields.coupleId.stringValue;

  await fetch(`${base}/inviteCodes/${code}?updateMask.fieldPaths=consumedBy`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ fields: { consumedBy: { stringValue: uid2 } } }),
  });

  const coupleRes = await fetch(`${base}/couples/${coupleId}`, { headers });
  const coupleDoc = (await coupleRes.json()) as {
    fields: { memberUids: { arrayValue: { values: { stringValue: string }[] } } };
  };
  const members = coupleDoc.fields.memberUids.arrayValue.values.map((v) => v.stringValue);
  if (!members.includes(uid2)) members.push(uid2);
  await fetch(`${base}/couples/${coupleId}?updateMask.fieldPaths=memberUids`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      fields: { memberUids: { arrayValue: { values: members.map((m) => ({ stringValue: m })) } } },
    }),
  });

  await seedUserDocument(uid2, email2, coupleId, { displayName: displayName2 });
  return coupleId;
}

export async function seedCoupleWithTwoMembers(uid1: string, uid2: string): Promise<string> {
  return seedCouple({ uid: uid1, secondMemberUid: uid2 });
}

type SeedRecurrence = {
  enabled: boolean;
  kind: 'dayOfMonth' | 'nthWeekday';
  dayOfMonth?: number;
  week?: number;
  weekday?: number;
  leadDays?: number;
  expectedAmount?: number | null;
  intervalMonths?: number;
  anchorMonth?: string;
  /** 발생일 자동 기록(docs/pages/inner/cashbook-recurring-auto-record.md) */
  autoRecord?: boolean;
  payerUid?: string;
};

export async function seedCashbookCategory(
  coupleId: string,
  options: {
    group: string;
    subGroup: string;
    name: string;
    icon: string;
    color?: string;
    isDefault?: boolean;
    sortOrder?: number;
    parentCategoryId?: string | null;
    description?: string;
    examples?: string[];
    recurrence?: SeedRecurrence;
  }
): Promise<string> {
  const categoryId = `cat-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const parentCategoryId = options.parentCategoryId ?? null;
  const examples = options.examples ?? [];

  const fields: Record<string, unknown> = {
    id: { stringValue: categoryId },
    coupleId: { stringValue: coupleId },
    group: { stringValue: options.group },
    subGroup: { stringValue: options.subGroup },
    name: { stringValue: options.name },
    icon: { stringValue: options.icon },
    color: { stringValue: options.color ?? '#D8635A' },
    isDefault: { booleanValue: options.isDefault ?? true },
    sortOrder: { integerValue: String(options.sortOrder ?? 0) },
    parentCategoryId:
      parentCategoryId === null ? { nullValue: null } : { stringValue: parentCategoryId },
    description: { stringValue: options.description ?? '' },
    examples: {
      arrayValue: {
        values: examples.map((v) => ({ stringValue: v })),
      },
    },
    createdAt: { timestampValue: new Date().toISOString() },
  };

  if (options.recurrence) {
    const r = options.recurrence;
    const rf: Record<string, unknown> = {
      enabled: { booleanValue: r.enabled },
      kind: { stringValue: r.kind },
    };
    if (r.dayOfMonth != null) rf.dayOfMonth = { integerValue: String(r.dayOfMonth) };
    if (r.week != null) rf.week = { integerValue: String(r.week) };
    if (r.weekday != null) rf.weekday = { integerValue: String(r.weekday) };
    if (r.leadDays != null) rf.leadDays = { integerValue: String(r.leadDays) };
    if (r.expectedAmount != null) rf.expectedAmount = { integerValue: String(r.expectedAmount) };
    if (r.intervalMonths != null) rf.intervalMonths = { integerValue: String(r.intervalMonths) };
    if (r.anchorMonth != null) rf.anchorMonth = { stringValue: r.anchorMonth };
    if (r.autoRecord != null) rf.autoRecord = { booleanValue: r.autoRecord };
    if (r.payerUid != null) rf.payerUid = { stringValue: r.payerUid };
    fields.recurrence = { mapValue: { fields: rf } };
  }

  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/cashbookCategories/${categoryId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ fields }),
    }
  );

  return categoryId;
}

export async function seedDefaultCategories(coupleId: string): Promise<void> {
  const categories = [
    // 수입
    { group: 'income', subGroup: 'regular_income', name: '정기급여', icon: 'wallet', sortOrder: 0 },
    { group: 'income', subGroup: 'regular_income', name: '상여', icon: 'gift', sortOrder: 1 },
    {
      group: 'income',
      subGroup: 'irregular_income',
      name: '인센티브',
      icon: 'trophy',
      sortOrder: 0,
    },
    {
      group: 'income',
      subGroup: 'irregular_income',
      name: '부업',
      icon: 'briefcase',
      sortOrder: 1,
    },
    // 지출
    { group: 'expense', subGroup: 'fixed_expense', name: '월세', icon: 'house', sortOrder: 0 },
    {
      group: 'expense',
      subGroup: 'fixed_expense',
      name: '보험',
      icon: 'shield_check',
      sortOrder: 1,
    },
    {
      group: 'expense',
      subGroup: 'variable_common',
      name: '식비',
      icon: 'bowl_food',
      sortOrder: 0,
    },
    { group: 'expense', subGroup: 'variable_personal', name: '교통', icon: 'bus', sortOrder: 0 },
    { group: 'expense', subGroup: 'variable_common', name: '여행', icon: 'airplane', sortOrder: 1 },
    {
      group: 'expense',
      subGroup: 'variable_personal',
      name: '소비',
      icon: 'shopping_bag',
      sortOrder: 1,
    },
  ];

  for (const cat of categories) {
    await seedCashbookCategory(coupleId, cat);
  }
}

export async function seedAnnualPlan(
  coupleId: string,
  year: number,
  createdBy: string
): Promise<string> {
  const planId = `plan-${year}`;
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/annualPlans/${planId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          id: { stringValue: planId },
          coupleId: { stringValue: coupleId },
          year: { integerValue: String(year) },
          createdBy: { stringValue: createdBy },
          updatedAt: { timestampValue: new Date().toISOString() },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      }),
    }
  );
  return planId;
}

/** 위저드 완료 표시 — 리비전 1개. 대시보드 권유 카드는 리비전이 있으면 사라진다. */
export async function seedAnnualPlanRevision(
  coupleId: string,
  planId: string,
  createdBy: string
): Promise<string> {
  const revId = `rev-test-${Date.now()}`;
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/annualPlans/${planId}/revisions/${revId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          id: { stringValue: revId },
          planId: { stringValue: planId },
          coupleId: { stringValue: coupleId },
          source: { stringValue: 'wizard_initial' },
          createdBy: { stringValue: createdBy },
          before: { mapValue: { fields: {} } },
          after: { mapValue: { fields: {} } },
          totals: {
            mapValue: {
              fields: {
                before: {
                  mapValue: {
                    fields: { income: { integerValue: '0' }, expense: { integerValue: '0' } },
                  },
                },
                after: {
                  mapValue: {
                    fields: { income: { integerValue: '0' }, expense: { integerValue: '0' } },
                  },
                },
              },
            },
          },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      }),
    }
  );
  return revId;
}

export async function seedAnnualPlanItem(
  coupleId: string,
  planId: string,
  options: {
    categoryId: string;
    group: 'income' | 'expense';
    subGroup: string;
    monthlyAmounts: number[];
    inputMode?: 'regular' | 'irregular';
    baseMonthlyAmount?: number | null;
    ownerUid?: string | null;
  }
): Promise<string> {
  const itemId = `item-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const annualAmount = options.monthlyAmounts.reduce((s, v) => s + v, 0);

  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/annualPlans/${planId}/items/${itemId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          id: { stringValue: itemId },
          planId: { stringValue: planId },
          coupleId: { stringValue: coupleId },
          categoryId: { stringValue: options.categoryId },
          group: { stringValue: options.group },
          subGroup: { stringValue: options.subGroup },
          monthlyAmounts: {
            arrayValue: {
              values: options.monthlyAmounts.map((v) => ({ integerValue: String(v) })),
            },
          },
          inputMode: { stringValue: options.inputMode ?? 'irregular' },
          baseMonthlyAmount:
            options.baseMonthlyAmount != null
              ? { integerValue: String(options.baseMonthlyAmount) }
              : { nullValue: null },
          annualAmount: { integerValue: String(annualAmount) },
          ownerUid: options.ownerUid ? { stringValue: options.ownerUid } : { nullValue: null },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      }),
    }
  );

  return itemId;
}

export async function seedCashbookEntry(
  coupleId: string,
  createdBy: string,
  options: {
    type: 'income' | 'expense';
    amount: number;
    category?: string;
    description?: string;
    date?: string;
    /** 문서 id 지정(자동 기록 내역의 결정적 id 재현 등). 생략 시 랜덤. */
    id?: string;
    /** 정기 발생 자동 기록 표식(docs/pages/inner/cashbook-recurring-auto-record.md) */
    autoRecord?: { categoryId: string; month: string };
    /** AI 입력으로 추가됐고 카테고리를 바꾸지 않은 내역의 출처(docs/pages/05-ai-features.md) */
    categorySource?: 'ai' | 'hint';
    /** 내역 나누기로 생긴 내역의 묶음(docs/pages/inner/cashbook-split.md) */
    splitGroup?: { id: string; total: number };
  }
): Promise<string> {
  const entryId =
    options.id ?? `entry-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const date = options.date ?? new Date().toISOString();

  const fields: Record<string, unknown> = {
    id: { stringValue: entryId },
    coupleId: { stringValue: coupleId },
    createdBy: { stringValue: createdBy },
    type: { stringValue: options.type },
    amount: { integerValue: String(options.amount) },
    category: { stringValue: options.category ?? '기타' },
    description: { stringValue: options.description ?? '' },
    date: { timestampValue: date },
    createdAt: { timestampValue: new Date().toISOString() },
  };
  if (options.categorySource) {
    fields.categorySource = { stringValue: options.categorySource };
  }
  if (options.splitGroup) {
    fields.splitGroup = {
      mapValue: {
        fields: {
          id: { stringValue: options.splitGroup.id },
          total: { integerValue: String(options.splitGroup.total) },
        },
      },
    };
  }
  if (options.autoRecord) {
    fields.autoRecord = {
      mapValue: {
        fields: {
          categoryId: { stringValue: options.autoRecord.categoryId },
          month: { stringValue: options.autoRecord.month },
        },
      },
    };
  }

  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/cashbookEntries/${entryId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ fields }),
    }
  );

  return entryId;
}

/** 가계부 내역 1건을 지운다 — 짝꿍이 다른 기기에서 지운 상황을 만들 때 쓴다. */
export async function deleteCashbookEntry(coupleId: string, entryId: string): Promise<void> {
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/cashbookEntries/${entryId}`,
    { method: 'DELETE', headers: { Authorization: 'Bearer owner' } }
  );
}

// 현금흐름 캘린더 예측 (couples/{coupleId}/cashbookPredictions/{predictionId})
type EmulatorCashbookEntry = {
  id: string;
  type: string;
  amount: number;
  category: string;
  description: string;
  /** 내역 나누기 묶음. 나눈 내역이 아니면 없다. */
  splitGroup?: { id: string; total: number };
};

/** 커플의 가계부 내역 전체를 읽는다(검증용). 카테고리 이동 등 쓰기 결과를 확인할 때 사용. */
export async function listCashbookEntries(coupleId: string): Promise<EmulatorCashbookEntry[]> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/cashbookEntries?pageSize=300`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  const json = (await res.json()) as {
    documents?: {
      name: string;
      fields: Record<
        string,
        {
          stringValue?: string;
          integerValue?: string;
          doubleValue?: number;
          mapValue?: { fields?: Record<string, { stringValue?: string; integerValue?: string }> };
        }
      >;
    }[];
  };
  return (json.documents ?? []).map((d) => {
    const group = d.fields.splitGroup?.mapValue?.fields;
    return {
      id: d.name.split('/').pop() ?? '',
      type: d.fields.type?.stringValue ?? '',
      amount: Number(d.fields.amount?.integerValue ?? d.fields.amount?.doubleValue ?? 0),
      category: d.fields.category?.stringValue ?? '',
      description: d.fields.description?.stringValue ?? '',
      ...(group
        ? {
            splitGroup: {
              id: group.id?.stringValue ?? '',
              total: Number(group.total?.integerValue ?? 0),
            },
          }
        : {}),
    };
  });
}

export async function seedPrediction(
  coupleId: string,
  createdBy: string,
  options: {
    type: 'income' | 'expense';
    amount: number;
    category?: string;
    description?: string;
    date?: string; // ISO. 예측 발생 예정일
    source?: 'calendar' | 'auto';
    status?: 'predicted' | 'rejected' | 'confirmed';
    recurrenceKey?: string | null;
    confidence?: number;
    rejectedUntil?: string | null; // ISO
    linkedEntryId?: string | null;
    promptDismissed?: boolean;
  }
): Promise<string> {
  const predictionId = `pred-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const date = options.date ?? new Date().toISOString();
  const now = new Date().toISOString();
  const recurrenceKey = options.recurrenceKey ?? null;

  const fields: Record<string, unknown> = {
    id: { stringValue: predictionId },
    coupleId: { stringValue: coupleId },
    createdBy: { stringValue: createdBy },
    source: { stringValue: options.source ?? 'calendar' },
    status: { stringValue: options.status ?? 'predicted' },
    type: { stringValue: options.type },
    amount: { integerValue: String(options.amount) },
    category: { stringValue: options.category ?? '기타' },
    description: { stringValue: options.description ?? '' },
    date: { timestampValue: date },
    recurrenceKey: recurrenceKey != null ? { stringValue: recurrenceKey } : { nullValue: null },
    confidence: { doubleValue: options.confidence ?? 1 },
    rejectedUntil: options.rejectedUntil
      ? { timestampValue: options.rejectedUntil }
      : { nullValue: null },
    linkedEntryId: options.linkedEntryId
      ? { stringValue: options.linkedEntryId }
      : { nullValue: null },
    promptDismissed: { booleanValue: options.promptDismissed ?? false },
    createdAt: { timestampValue: now },
    updatedAt: { timestampValue: now },
  };

  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/cashbookPredictions/${predictionId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ fields }),
    }
  );

  return predictionId;
}

// 현금흐름 캘린더 설정 (couples/{coupleId}/meta/cashflow)
export async function seedCashflowSettings(
  coupleId: string,
  options: {
    /** 시작 잔액(기준일 시점 보유 현금, 사람별 합계). currentCash는 레거시 별칭. */
    initialCash?: number;
    /** @deprecated initialCash 별칭. */
    currentCash?: number;
    /** 사람별 시작 잔액(uid→금액). 지정 시 initialCash는 이 값들의 합으로 저장된다. */
    initialCashByUid?: Record<string, number>;
    /** 시작 잔액 기준일(ISO). 미지정 시 오늘. */
    initialDate?: string;
    // type은 선택 — 리프레이밍 후 실제 폼은 type을 저장하지 않는다(실데이터와 동일하게 검증).
    paydays?: { id: string; label: string; type?: string; dayOfMonth: number }[];
    variableMode?: 1 | 3 | 6;
    /** 잔액 기준점(docs/pages/inner/cashbook-forecast.md). date는 ISO(기준일). */
    balanceAnchor?: { amount: number; date: string; updatedBy?: string };
  } = {}
): Promise<void> {
  const paydays = options.paydays ?? [];
  const byUid = options.initialCashByUid;
  const initialCash = byUid
    ? Object.values(byUid).reduce((sum, v) => sum + (v || 0), 0)
    : (options.initialCash ?? options.currentCash ?? 0);
  const initialDate = options.initialDate ?? new Date().toISOString();
  const baseFields: Record<string, unknown> = {
    coupleId: { stringValue: coupleId },
    initialCash: { integerValue: String(initialCash) },
    initialDate: { timestampValue: initialDate },
  };
  if (options.balanceAnchor) {
    const a = options.balanceAnchor;
    baseFields.balanceAnchor = {
      mapValue: {
        fields: {
          amount: { integerValue: String(a.amount) },
          date: { timestampValue: a.date },
          updatedBy: { stringValue: a.updatedBy ?? 'test' },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      },
    };
  }
  if (byUid) {
    baseFields.initialCashByUid = {
      mapValue: {
        fields: Object.fromEntries(
          Object.entries(byUid).map(([uid, v]) => [uid, { integerValue: String(v) }])
        ),
      },
    };
  }
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/meta/cashflow`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          ...baseFields,
          variableMode: { integerValue: String(options.variableMode ?? 3) },
          paydays: {
            arrayValue: {
              values: paydays.map((p) => {
                const fields: Record<string, unknown> = {
                  id: { stringValue: p.id },
                  label: { stringValue: p.label },
                  dayOfMonth: { integerValue: String(p.dayOfMonth) },
                };
                if (p.type) fields.type = { stringValue: p.type };
                return { mapValue: { fields } };
              }),
            },
          },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      }),
    }
  );
}

/** 현금흐름 설정 문서의 잔액 기준점. 문서나 필드가 없으면 null. */
export async function getCashflowBalanceAnchor(
  coupleId: string
): Promise<{ amount: number; date: string } | null> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/meta/cashflow`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  if (!res.ok) return null;
  const doc = (await res.json()) as {
    fields?: {
      balanceAnchor?: {
        mapValue?: {
          fields?: {
            amount?: { integerValue?: string; doubleValue?: number };
            date?: { timestampValue?: string };
          };
        };
      };
    };
  };
  const f = doc.fields?.balanceAnchor?.mapValue?.fields;
  if (!f) return null;
  return {
    amount: Number(f.amount?.integerValue ?? f.amount?.doubleValue ?? 0),
    date: f.date?.timestampValue ?? '',
  };
}

export type EmulatorPrediction = {
  id: string;
  source: string;
  status: string;
  type: string;
  amount: number;
  category: string;
  description: string;
  date: string;
};

/** 커플의 예측(계획) 문서 목록. */
export async function listPredictions(coupleId: string): Promise<EmulatorPrediction[]> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/cashbookPredictions?pageSize=300`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  if (!res.ok) return [];
  const body = (await res.json()) as {
    documents?: { name: string; fields: Record<string, Record<string, string>> }[];
  };
  return (body.documents ?? []).map((d) => ({
    id: d.name.split('/').pop() ?? '',
    source: d.fields.source?.stringValue ?? '',
    status: d.fields.status?.stringValue ?? '',
    type: d.fields.type?.stringValue ?? '',
    amount: Number(d.fields.amount?.integerValue ?? d.fields.amount?.doubleValue ?? 0),
    category: d.fields.category?.stringValue ?? '',
    description: d.fields.description?.stringValue ?? '',
    date: d.fields.date?.timestampValue ?? '',
  }));
}

/**
 * 레거시 스키마(초기 현금 도입 전) 설정 문서를 심는다 — currentCash만 있고 initialCash/initialDate는 없다.
 * 읽기 경로의 마이그레이션(currentCash → initialCash, initialDate = updatedAt)을 검증하기 위한 헬퍼.
 */
export async function seedLegacyCashflowSettings(
  coupleId: string,
  options: { currentCash: number; updatedAt?: string } = { currentCash: 0 }
): Promise<void> {
  const updatedAt = options.updatedAt ?? new Date().toISOString();
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/meta/cashflow`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          coupleId: { stringValue: coupleId },
          currentCash: { integerValue: String(options.currentCash) },
          variableMode: { integerValue: '3' },
          paydays: { arrayValue: { values: [] } },
          updatedAt: { timestampValue: updatedAt },
        },
      }),
    }
  );
}

// 월 결산 (couples/{coupleId}/cashbookSettlements/{YYYY-MM})
function pieSliceValue(name: string, value: number) {
  return {
    mapValue: {
      fields: { name: { stringValue: name }, value: { integerValue: String(value) } },
    },
  };
}

export async function seedSettlement(
  coupleId: string,
  options: {
    monthKey: string; // 'YYYY-MM'
    year: number;
    month: number; // 1-indexed
    status: 'draft' | 'completed';
    totals?: { income: number; expense: number };
    aiAnalysis?: string;
  }
): Promise<void> {
  const {
    monthKey,
    year,
    month,
    status,
    totals = { income: 0, expense: 0 },
    aiAnalysis = '',
  } = options;
  const now = new Date().toISOString();

  const fields: Record<string, unknown> = {
    id: { stringValue: monthKey },
    coupleId: { stringValue: coupleId },
    year: { integerValue: String(year) },
    month: { integerValue: String(month) },
    status: { stringValue: status },
    attachments: { arrayValue: { values: [] } },
    createdAt: { timestampValue: now },
    updatedAt: { timestampValue: now },
    completedAt: status === 'completed' ? { timestampValue: now } : { nullValue: null },
  };

  if (status === 'completed') {
    const pieValues = [
      totals.income > 0 ? pieSliceValue('수입', totals.income) : null,
      totals.expense > 0 ? pieSliceValue('지출', totals.expense) : null,
    ].filter(Boolean);

    fields.report = {
      mapValue: {
        fields: {
          totals: {
            mapValue: {
              fields: {
                income: { integerValue: String(totals.income) },
                expense: { integerValue: String(totals.expense) },
              },
            },
          },
          spending: { integerValue: String(totals.expense) },
          budgetCeiling: { integerValue: '0' },
          spentPct: { nullValue: null },
          barData: { arrayValue: { values: [] } },
          pieData: { arrayValue: { values: pieValues } },
          dailyData: { arrayValue: { values: [] } },
          aiAnalysis: { stringValue: aiAnalysis },
          entryCount: { integerValue: '0' },
          completedAt: { timestampValue: now },
        },
      },
    };
  } else {
    fields.report = { nullValue: null };
  }

  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/cashbookSettlements/${monthKey}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ fields }),
    }
  );
}

// ───────────────────────────────────────────────────────────────
// 커뮤니티 (전역 컬렉션) — couples/ 격리 예외. 자세히는 docs/08-spaces.md 참고.
// ───────────────────────────────────────────────────────────────

type SeedCommunityPostOptions = {
  id?: string;
  type: 'user' | 'scraped';
  status: 'published' | 'pending' | 'hidden';
  title?: string;
  body?: string;
  publishedAt?: string | null; // ISO, pending이면 null 권장
  createdAt?: string;
  reportCount?: number;
  author?: {
    uid: string;
    coupleId: string | null;
    displayName: string;
    photoURL?: string | null;
  };
  imageUrl?: string | null;
  source?: {
    siteName: string;
    url: string;
    ogImageUrl?: string | null;
    originPublishedAt?: string | null;
    sourceId: string;
  };
};

export async function seedCommunityPost(options: SeedCommunityPostOptions): Promise<string> {
  const postId = options.id ?? `post-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const createdAt = options.createdAt ?? new Date().toISOString();
  const publishedAt =
    options.publishedAt === undefined
      ? options.status === 'published'
        ? createdAt
        : null
      : options.publishedAt;

  const fields: Record<string, unknown> = {
    id: { stringValue: postId },
    type: { stringValue: options.type },
    status: { stringValue: options.status },
    title: { stringValue: options.title ?? '' },
    body: { stringValue: options.body ?? '' },
    createdAt: { timestampValue: createdAt },
    publishedAt: publishedAt ? { timestampValue: publishedAt } : { nullValue: null },
    reportCount: { integerValue: String(options.reportCount ?? 0) },
  };

  if (options.type === 'user' && options.author) {
    fields.author = {
      mapValue: {
        fields: {
          uid: { stringValue: options.author.uid },
          coupleId: options.author.coupleId
            ? { stringValue: options.author.coupleId }
            : { nullValue: null },
          displayName: { stringValue: options.author.displayName },
          photoURL: options.author.photoURL
            ? { stringValue: options.author.photoURL }
            : { nullValue: null },
        },
      },
    };
    fields.imageUrl = options.imageUrl ? { stringValue: options.imageUrl } : { nullValue: null };
  }

  if (options.type === 'scraped' && options.source) {
    fields.source = {
      mapValue: {
        fields: {
          siteName: { stringValue: options.source.siteName },
          url: { stringValue: options.source.url },
          ogImageUrl: options.source.ogImageUrl
            ? { stringValue: options.source.ogImageUrl }
            : { nullValue: null },
          originPublishedAt: options.source.originPublishedAt
            ? { timestampValue: options.source.originPublishedAt }
            : { nullValue: null },
          sourceId: { stringValue: options.source.sourceId },
        },
      },
    };
  }

  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/communityPosts/${postId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ fields }),
    }
  );

  return postId;
}

export async function seedCommunityReport(
  postId: string,
  reporterUid: string,
  reason: string = 'inappropriate'
): Promise<void> {
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/communityPosts/${postId}/reports/${reporterUid}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          reason: { stringValue: reason },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      }),
    }
  );
}

// 재테크 자산 배분 목표 비율 (개인 소유 — sideHustles/{uid}/config/assetAllocation)
export async function seedAssetAllocation(
  coupleId: string,
  uid: string,
  ratio: {
    savings: number;
    stocks: number;
    realEstate: number;
    crypto: number;
    forex: number;
  }
): Promise<void> {
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/sideHustles/${uid}/config/assetAllocation`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          uid: { stringValue: uid },
          coupleId: { stringValue: coupleId },
          savings: { integerValue: String(ratio.savings) },
          stocks: { integerValue: String(ratio.stocks) },
          realEstate: { integerValue: String(ratio.realEstate) },
          crypto: { integerValue: String(ratio.crypto) },
          forex: { integerValue: String(ratio.forex) },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      }),
    }
  );
}

// 커뮤니티 크롤 소스 (전역 — 어드민 관리)
export async function seedCommunitySource(options: {
  id?: string;
  siteName: string;
  feedUrl: string;
  enabled?: boolean;
}): Promise<string> {
  const sourceId =
    options.id ?? `source-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/communitySources/${sourceId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          siteName: { stringValue: options.siteName },
          feedUrl: { stringValue: options.feedUrl },
          enabled: { booleanValue: options.enabled ?? true },
          createdAt: { timestampValue: new Date().toISOString() },
          lastCrawledAt: { nullValue: null },
          lastError: { nullValue: null },
        },
      }),
    }
  );
  return sourceId;
}

export async function seedAdminConfig(uid: string): Promise<void> {
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/admins/${uid}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          uid: { stringValue: uid },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      }),
    }
  );
}

// 가계부 입력 요청 "콕 찌르기" (couples/{coupleId}/nudges/{nudgeId})
export async function seedNudge(
  coupleId: string,
  fromUid: string,
  toUid: string,
  options: {
    message?: string;
    status?: 'pending' | 'seen' | 'done' | 'dismissed';
    /** 생성 시각(ISO). 미지정 시 now. 쿨다운(30분) 만료 케이스 테스트에 사용. */
    createdAt?: string;
  } = {}
): Promise<string> {
  const nudgeId = `nudge-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/nudges/${nudgeId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          id: { stringValue: nudgeId },
          coupleId: { stringValue: coupleId },
          fromUid: { stringValue: fromUid },
          toUid: { stringValue: toUid },
          type: { stringValue: 'record-request' },
          message: { stringValue: options.message ?? '' },
          status: { stringValue: options.status ?? 'pending' },
          createdAt: { timestampValue: options.createdAt ?? new Date().toISOString() },
          respondedAt: { nullValue: null },
        },
      }),
    }
  );
  return nudgeId;
}

/** 커플의 멤버 목록을 바꾼다(짝꿍이 아직 없는 커플 재현 등). */
export async function setCoupleMembers(coupleId: string, memberUids: string[]): Promise<void> {
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}?updateMask.fieldPaths=memberUids`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          memberUids: { arrayValue: { values: memberUids.map((uid) => ({ stringValue: uid })) } },
        },
      }),
    }
  );
}

type EmulatorNudge = {
  fromUid: string;
  toUid: string;
  type: string;
  message: string;
  status: string;
};

export async function listNudges(coupleId: string): Promise<EmulatorNudge[]> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/nudges`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  const json = (await res.json()) as {
    documents?: { fields: Record<string, { stringValue?: string }> }[];
  };
  return (json.documents ?? []).map((d) => ({
    fromUid: d.fields.fromUid?.stringValue ?? '',
    toUid: d.fields.toUid?.stringValue ?? '',
    type: d.fields.type?.stringValue ?? '',
    message: d.fields.message?.stringValue ?? '',
    status: d.fields.status?.stringValue ?? '',
  }));
}

// 커플 접속 상태 + 서로를 위한 한마디 (couples/{coupleId}/meta/presence)
// uid를 키로 각 멤버 상태를 한 문서에 모은다. 여러 멤버를 한 번의 PATCH로 심는다
// (PATCH는 문서를 덮어쓰므로 uid별로 나눠 호출하면 앞 항목이 지워진다).
type SeedPresenceEntry = {
  lastSeenIso?: string | null;
  message?: string | null;
  messageUpdatedAtIso?: string | null;
};

export async function seedCouplePresence(
  coupleId: string,
  entries: Record<string, SeedPresenceEntry>
): Promise<void> {
  const fields: Record<string, unknown> = {};
  for (const [uid, entry] of Object.entries(entries)) {
    fields[uid] = {
      mapValue: {
        fields: {
          lastSeen: entry.lastSeenIso ? { timestampValue: entry.lastSeenIso } : { nullValue: null },
          message: entry.message != null ? { stringValue: entry.message } : { nullValue: null },
          messageUpdatedAt: entry.messageUpdatedAtIso
            ? { timestampValue: entry.messageUpdatedAtIso }
            : { nullValue: null },
        },
      },
    };
  }

  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/meta/presence`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ fields }),
    }
  );
}

type EmulatorPresenceEntry = { message: string | null; hasLastSeen: boolean };

export async function getCouplePresence(
  coupleId: string
): Promise<Record<string, EmulatorPresenceEntry>> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/meta/presence`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  if (!res.ok) return {};
  const json = (await res.json()) as {
    fields?: Record<
      string,
      { mapValue?: { fields?: Record<string, { stringValue?: string; timestampValue?: string }> } }
    >;
  };
  const out: Record<string, EmulatorPresenceEntry> = {};
  for (const [uid, value] of Object.entries(json.fields ?? {})) {
    const entryFields = value.mapValue?.fields ?? {};
    out[uid] = {
      message: entryFields.message?.stringValue ?? null,
      hasLastSeen: entryFields.lastSeen?.timestampValue != null,
    };
  }
  return out;
}

// FCM 토큰 (users/{uid}/fcmTokens/{sha256(token)})
// 문서 id는 클라이언트 tokenIdFor와 동일하게 토큰의 SHA-256 hex.
export async function seedFcmToken(
  uid: string,
  token: string,
  options: { platform?: 'web' | 'android' | 'ios'; userAgent?: string } = {}
): Promise<void> {
  const id = createHash('sha256').update(token).digest('hex');
  const fields: Record<string, unknown> = {
    id: { stringValue: id },
    userId: { stringValue: uid },
    token: { stringValue: token },
    userAgent: { stringValue: options.userAgent ?? 'UANDI-Test' },
    createdAt: { timestampValue: new Date().toISOString() },
    lastUsedAt: { timestampValue: new Date().toISOString() },
  };
  if (options.platform) fields.platform = { stringValue: options.platform };

  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}/fcmTokens/${id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ fields }),
    }
  );
}

export async function listFcmTokens(uid: string): Promise<string[]> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}/fcmTokens`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  const json = (await res.json()) as {
    documents?: { fields: Record<string, { stringValue?: string }> }[];
  };
  return (json.documents ?? []).map((d) => d.fields.token?.stringValue ?? '').filter(Boolean);
}

export async function seedNotificationSettings(
  userId: string,
  options: {
    coupleId: string;
    recordReminderEnabled?: boolean;
    recordReminderTime?: string;
    recordReminderDays?: number[];
    budgetWarningEnabled?: boolean;
    /** 공지 알림(어드민 공지 푸시) 수신 여부. 지정하지 않으면 필드를 만들지 않는다(기본 켜짐 취급) */
    announcementEnabled?: boolean;
    /** 미입력 리마인더 수신 여부. 지정하지 않으면 필드를 만들지 않는다(기본 켜짐 취급) */
    inactivityReminderEnabled?: boolean;
    /** 주간 요약 수신 여부. 지정하지 않으면 필드를 만들지 않는다(기본 켜짐 취급) */
    weeklySummaryEnabled?: boolean;
  }
): Promise<void> {
  // recordReminder 는 화면에서 빠진 레거시 필드지만 기존 유저 문서 모양을 그대로 재현하려고 계속 심는다.
  const days = options.recordReminderDays ?? [1, 2, 3, 4, 5];
  const optionalToggle = (key: string, enabled: boolean | undefined) =>
    enabled === undefined
      ? {}
      : { [key]: { mapValue: { fields: { enabled: { booleanValue: enabled } } } } };
  const announcementField =
    options.announcementEnabled === undefined
      ? {}
      : {
          announcement: {
            mapValue: { fields: { enabled: { booleanValue: options.announcementEnabled } } },
          },
        };
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${userId}/settings/notifications`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          coupleId: { stringValue: options.coupleId },
          userId: { stringValue: userId },
          recordReminder: {
            mapValue: {
              fields: {
                enabled: { booleanValue: options.recordReminderEnabled ?? true },
                time: { stringValue: options.recordReminderTime ?? '21:00' },
                days: {
                  arrayValue: {
                    values: days.map((d) => ({ integerValue: String(d) })),
                  },
                },
              },
            },
          },
          budgetWarning: {
            mapValue: {
              fields: {
                enabled: { booleanValue: options.budgetWarningEnabled ?? true },
              },
            },
          },
          ...announcementField,
          ...optionalToggle('inactivityReminder', options.inactivityReminderEnabled),
          ...optionalToggle('weeklySummary', options.weeklySummaryEnabled),
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      }),
    }
  );
}

type RestDoc = { name: string; fields?: Record<string, Record<string, unknown>> };

function restValue(v: Record<string, unknown> | undefined): unknown {
  if (!v) return undefined;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  return undefined;
}

/** 커플 하위 컬렉션을 owner 권한으로 전부 읽는다(테스트 검증용). */
async function listCoupleSubcollection(
  coupleId: string,
  sub: string
): Promise<Record<string, unknown>[]> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/${sub}?pageSize=300`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  const data = (await res.json()) as { documents?: RestDoc[] };
  return (data.documents ?? []).map((d) => {
    const out: Record<string, unknown> = { id: d.name.split('/').pop() };
    for (const [k, v] of Object.entries(d.fields ?? {})) out[k] = restValue(v);
    return out;
  });
}

export async function listCategories(
  coupleId: string
): Promise<{ id: string; name: string; group: string; subGroup: string; icon: string }[]> {
  const docs = await listCoupleSubcollection(coupleId, 'cashbookCategories');
  return docs.map((d) => ({
    id: String(d.id),
    name: String(d.name),
    group: String(d.group),
    subGroup: String(d.subGroup),
    icon: String(d.icon),
  }));
}

/** 카테고리를 이름으로 찾아 구분과 정기 발생(recurrence)을 읽는다(테스트 검증용). 없으면 null */
export async function getCategoryRecurrence(
  coupleId: string,
  name: string
): Promise<{ subGroup: string; recurrence: Record<string, unknown> | null } | null> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/cashbookCategories?pageSize=300`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  const data = (await res.json()) as { documents?: RestDoc[] };
  const found = (data.documents ?? []).find((d) => restValue(d.fields?.name) === name);
  if (!found) return null;
  const map = (found.fields?.recurrence as { mapValue?: { fields?: Record<string, never> } })
    ?.mapValue;
  const recurrence = map
    ? Object.fromEntries(Object.entries(map.fields ?? {}).map(([k, v]) => [k, restValue(v)]))
    : null;
  return { subGroup: String(restValue(found.fields?.subGroup)), recurrence };
}

export async function listEntries(coupleId: string): Promise<
  {
    id: string;
    category: string;
    amount: number;
    type: string;
    description: string;
    /** 없으면 undefined(사용자가 정한 카테고리) */
    categorySource?: string;
  }[]
> {
  const docs = await listCoupleSubcollection(coupleId, 'cashbookEntries');
  return docs.map((d) => ({
    id: String(d.id),
    category: String(d.category),
    amount: Number(d.amount),
    type: String(d.type),
    description: String(d.description),
    ...(d.categorySource === undefined ? {} : { categorySource: String(d.categorySource) }),
  }));
}

/** users/{uid}.coupleId 를 owner 권한으로 읽는다. */
export async function getUserCoupleId(uid: string): Promise<string | null> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  if (res.status !== 200) return null;
  const doc = (await res.json()) as RestDoc;
  const v = restValue(doc.fields?.coupleId);
  return typeof v === 'string' ? v : null;
}

/** couples/{coupleId}.currency 를 owner 권한으로 심는다 (docs/11-multi-currency.md) */
export async function setCoupleCurrency(coupleId: string, currency: string): Promise<void> {
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}?updateMask.fieldPaths=currency`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ fields: { currency: { stringValue: currency } } }),
    }
  );
}

/** couples/{coupleId}.monthStart(한 달 시작일)를 owner 권한으로 심는다. */
export async function setCoupleMonthStart(
  coupleId: string,
  monthStart: { day: number | 'last'; shiftToBusinessDay: boolean }
): Promise<void> {
  const day =
    monthStart.day === 'last' ? { stringValue: 'last' } : { integerValue: String(monthStart.day) };
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}?updateMask.fieldPaths=monthStart`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          monthStart: {
            mapValue: {
              fields: { day, shiftToBusinessDay: { booleanValue: monthStart.shiftToBusinessDay } },
            },
          },
        },
      }),
    }
  );
}

/** couples/{coupleId}.currency 를 owner 권한으로 읽는다. 문서나 필드가 없으면 null. */
export async function getCoupleCurrency(coupleId: string): Promise<string | null> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  if (res.status !== 200) return null;
  const doc = (await res.json()) as RestDoc;
  const v = restValue(doc.fields?.currency);
  return typeof v === 'string' ? v : null;
}

/** couples/{coupleId}/meta/aiUsage 의 오늘 사용 횟수(count). 문서가 없으면 0. */
export async function getAiUsageCount(coupleId: string): Promise<number> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/meta/aiUsage`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  if (res.status !== 200) return 0;
  const doc = (await res.json()) as RestDoc;
  return Number(restValue(doc.fields?.count) ?? 0);
}

export async function listAnnualPlans(coupleId: string): Promise<{ id: string; year: number }[]> {
  const docs = await listCoupleSubcollection(coupleId, 'annualPlans');
  return docs.map((d) => ({ id: String(d.id), year: Number(d.year) }));
}

// 일반 유저 권한(ID 토큰)으로 users 문서를 쓴다 — 보안 규칙 검증용. HTTP 상태 코드를 돌려준다.
export async function writeOwnUserDocAsUser(
  email: string,
  password: string,
  uid: string,
  coupleId: string | null,
  { replace = false }: { replace?: boolean } = {}
): Promise<number> {
  const signIn = await fetch(
    `${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  const { idToken } = (await signIn.json()) as { idToken: string };
  // replace=true면 updateMask 없이 문서 전체를 바꾼다(setDoc merge 없음과 같은 효과)
  const mask = replace ? '' : '?updateMask.fieldPaths=coupleId';
  const fields = replace
    ? {
        uid: { stringValue: uid },
        email: { stringValue: email },
        coupleId: coupleId ? { stringValue: coupleId } : { nullValue: null },
      }
    : { coupleId: coupleId ? { stringValue: coupleId } : { nullValue: null } };
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}${mask}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ fields }),
    }
  );
  return res.status;
}

// ── 의견 보내기(feedback) — docs/pages/07-feedback.md ─────────────────

export type EmulatorFeedback = {
  id: string;
  uid: string;
  type: string;
  content: string;
  contactEmail: string | null;
  screenshotPaths: string[];
  status: string;
  platform: string | null;
};

/** feedback 컬렉션을 owner 권한으로 전부 읽는다(테스트 검증용). */
export async function listFeedback(): Promise<EmulatorFeedback[]> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/feedback?pageSize=300`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  const data = (await res.json()) as { documents?: RestDoc[] };
  return (data.documents ?? []).map((d) => {
    const f = d.fields ?? {};
    const ctx = (f.context?.mapValue as { fields?: Record<string, Record<string, unknown>> })
      ?.fields;
    return {
      id: d.name.split('/').pop() as string,
      uid: restValue(f.uid) as string,
      type: restValue(f.type) as string,
      content: restValue(f.content) as string,
      contactEmail: (restValue(f.contactEmail) as string | null) ?? null,
      screenshotPaths: (
        (f.screenshotPaths?.arrayValue as { values?: Record<string, unknown>[] })?.values ?? []
      ).map((v) => restValue(v) as string),
      status: restValue(f.status) as string,
      platform: (restValue(ctx?.platform) as string | undefined) ?? null,
    };
  });
}

/** 어드민 화면 검증용 피드백 문서를 owner 권한으로 심는다. */
export async function seedFeedback(
  feedbackId: string,
  data: {
    uid: string;
    type: 'bug' | 'idea' | 'other';
    content: string;
    createdAt: Date;
    contactEmail?: string | null;
    status?: 'new' | 'checked' | 'resolved';
  }
): Promise<void> {
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/feedback/${feedbackId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          uid: { stringValue: data.uid },
          coupleId: { nullValue: null },
          type: { stringValue: data.type },
          content: { stringValue: data.content },
          contactEmail: data.contactEmail
            ? { stringValue: data.contactEmail }
            : { nullValue: null },
          screenshotPaths: { arrayValue: { values: [] } },
          context: {
            mapValue: {
              fields: {
                platform: { stringValue: 'web' },
                userAgent: { stringValue: 'Mozilla/5.0 (E2E)' },
                appVersion: { nullValue: null },
                previousPath: { stringValue: '/inner/cashbook' },
                viewport: { stringValue: '390x844' },
              },
            },
          },
          status: { stringValue: data.status ?? 'new' },
          createdAt: { timestampValue: data.createdAt.toISOString() },
          statusUpdatedAt: { nullValue: null },
        },
      }),
    }
  );
}

async function idTokenOf(email: string, password: string): Promise<string> {
  const res = await fetch(
    `${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  return ((await res.json()) as { idToken: string }).idToken;
}

/**
 * 일반 유저 권한으로 feedback 문서를 만든다 — 보안 규칙 검증용. HTTP 상태 코드를 돌려준다.
 * createdAt은 서버 시각(request.time)이어야 하므로 commit + transform으로 보낸다.
 */
export async function createFeedbackAsUser(
  email: string,
  password: string,
  feedbackId: string,
  data: { uid: string; status: string; screenshotPaths?: string[] }
): Promise<number> {
  const idToken = await idTokenOf(email, password);
  const name = `projects/${PROJECT_ID}/databases/(default)/documents/feedback/${feedbackId}`;
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents:commit`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({
        writes: [
          {
            update: {
              name,
              fields: {
                uid: { stringValue: data.uid },
                coupleId: { nullValue: null },
                type: { stringValue: 'bug' },
                content: { stringValue: '규칙 검증용 피드백 내용입니다' },
                contactEmail: { nullValue: null },
                screenshotPaths: {
                  arrayValue: {
                    values: (data.screenshotPaths ?? []).map((v) => ({ stringValue: v })),
                  },
                },
                context: {
                  mapValue: {
                    fields: {
                      platform: { stringValue: 'web' },
                      userAgent: { stringValue: 'E2E' },
                      appVersion: { nullValue: null },
                      previousPath: { nullValue: null },
                      viewport: { stringValue: '390x844' },
                    },
                  },
                },
                status: { stringValue: data.status },
                statusUpdatedAt: { nullValue: null },
              },
            },
            updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: false },
          },
        ],
      }),
    }
  );
  return res.status;
}

/** 일반 유저 권한으로 feedback 문서를 읽는다 — 보안 규칙 검증용. HTTP 상태 코드를 돌려준다. */
export async function readFeedbackAsUser(
  email: string,
  password: string,
  feedbackId: string
): Promise<number> {
  const idToken = await idTokenOf(email, password);
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/feedback/${feedbackId}`,
    { headers: { Authorization: `Bearer ${idToken}` } }
  );
  return res.status;
}

// ── 공지사항 — docs/pages/09-announcements.md ─────────────────

/**
 * users/{uid} 문서의 일부 필드만 owner 권한으로 바꾼다(나머지 필드는 유지).
 * 공지 판정에 쓰는 가입일(createdAt)·마지막으로 본 공지 id를 심을 때 쓴다.
 */
export async function patchUserAnnouncementFields(
  uid: string,
  fields: { createdAt?: Date; lastSeenAnnouncementId?: string }
): Promise<void> {
  const restFields: Record<string, unknown> = {};
  if (fields.createdAt) restFields.createdAt = { timestampValue: fields.createdAt.toISOString() };
  if (fields.lastSeenAnnouncementId !== undefined) {
    restFields.lastSeenAnnouncementId = { stringValue: fields.lastSeenAnnouncementId };
  }
  const mask = Object.keys(restFields)
    .map((k) => `updateMask.fieldPaths=${k}`)
    .join('&');
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}?${mask}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ fields: restFields }),
    }
  );
}

/** users/{uid}.lastSeenAnnouncementId 를 owner 권한으로 읽는다. 없으면 null. */
export async function getUserLastSeenAnnouncementId(uid: string): Promise<string | null> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  if (res.status !== 200) return null;
  const doc = (await res.json()) as RestDoc;
  const v = restValue(doc.fields?.lastSeenAnnouncementId);
  return typeof v === 'string' ? v : null;
}

/** users/{uid}.analyticsConsent.granted 를 owner 권한으로 읽는다. 아직 답하지 않았으면 null. */
export async function getUserAnalyticsConsent(uid: string): Promise<boolean | null> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  const doc = (await res.json()) as {
    fields?: {
      analyticsConsent?: { mapValue?: { fields?: { granted?: { booleanValue?: boolean } } } };
    };
  };
  return doc.fields?.analyticsConsent?.mapValue?.fields?.granted?.booleanValue ?? null;
}

// ── 공지 푸시 — docs/pages/10-announcement-push.md ─────────────────

export type EmulatorAnnouncementPush = {
  id: string;
  announcementId: string;
  targetUids: string[];
  sentUids: string[];
  successCount: number;
  failureCount: number;
  sentByEmail: string;
};

function restStringArray(v: Record<string, unknown> | undefined): string[] {
  const values = (v as { arrayValue?: { values?: { stringValue?: string }[] } } | undefined)
    ?.arrayValue?.values;
  return (values ?? []).map((x) => x.stringValue ?? '');
}

/** announcementPushes 전체를 owner 권한으로 읽는다(테스트 검증용). */
export async function listAnnouncementPushes(): Promise<EmulatorAnnouncementPush[]> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/announcementPushes?pageSize=100`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  const data = (await res.json()) as { documents?: RestDoc[] };
  return (data.documents ?? []).map((d) => ({
    id: d.name.split('/').pop()!,
    announcementId: String(restValue(d.fields?.announcementId)),
    targetUids: restStringArray(d.fields?.targetUids),
    sentUids: restStringArray(d.fields?.sentUids),
    successCount: Number(restValue(d.fields?.successCount) ?? 0),
    failureCount: Number(restValue(d.fields?.failureCount) ?? 0),
    sentByEmail: String(restValue(d.fields?.sentByEmail) ?? ''),
  }));
}

/** 이미 보낸 공지 푸시 기록을 심는다(중복 발송 방지 검증용). */
export async function seedAnnouncementPush(announcementId: string, sentUids: string[]) {
  const arr = { arrayValue: { values: sentUids.map((u) => ({ stringValue: u })) } };
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/announcementPushes`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          announcementId: { stringValue: announcementId },
          targetUids: arr,
          sentUids: arr,
          optedOutCount: { integerValue: '0' },
          noTokenCount: { integerValue: '0' },
          alreadySentCount: { integerValue: '0' },
          successCount: { integerValue: String(sentUids.length) },
          failureCount: { integerValue: '0' },
          sentByEmail: { stringValue: 'admin@test.com' },
          createdAt: { timestampValue: new Date(Date.now() - 60_000).toISOString() },
        },
      }),
    }
  );
}

/** users/{uid}/settings/notifications 의 announcement.enabled 값. 없으면 null. */
export async function getAnnouncementNotificationEnabled(uid: string): Promise<boolean | null> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}/settings/notifications`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  if (res.status !== 200) return null;
  const doc = (await res.json()) as RestDoc;
  const announcement = doc.fields?.announcement as
    | { mapValue?: { fields?: Record<string, Record<string, unknown>> } }
    | undefined;
  const v = restValue(announcement?.mapValue?.fields?.enabled);
  return typeof v === 'boolean' ? v : null;
}

// ── 회원탈퇴 검증용 조회 ──────────────────────────────────────────────────────

/** Auth 에뮬레이터에서 이메일로 계정을 찾는다. 탈퇴 뒤에는 null 이어야 한다. */
export async function lookupAuthUserByEmail(email: string): Promise<{ localId: string } | null> {
  const res = await fetch(
    `${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts:lookup`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ email: [email] }),
    }
  );
  const data = (await res.json()) as { users?: { localId: string }[] };
  return data.users?.[0] ?? null;
}

/** users/{uid} 문서 존재 여부 */
export async function userDocumentExists(uid: string): Promise<boolean> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  return res.status === 200;
}

/** couples/{coupleId}.memberUids */
export async function getCoupleMemberUids(coupleId: string): Promise<string[]> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  if (res.status !== 200) return [];
  const doc = (await res.json()) as {
    fields?: { memberUids?: { arrayValue?: { values?: { stringValue?: string }[] } } };
  };
  return (doc.fields?.memberUids?.arrayValue?.values ?? [])
    .map((v) => v.stringValue)
    .filter((v): v is string => typeof v === 'string');
}

/**
 * AI 일일 사용량 문서를 심는다(한도 테스트용). date는 서버와 같은 UTC 날짜.
 * bucket: 'ai' = meta/aiUsage(기존 AI 기능 + 사진·PDF를 읽는 대화 턴), 'chat' = meta/aiChatUsage(말랑이 대화 턴).
 */
export async function seedAiUsage(
  coupleId: string,
  count: number,
  bucket: 'ai' | 'chat' = 'ai'
): Promise<void> {
  const docName = bucket === 'chat' ? 'aiChatUsage' : 'aiUsage';
  // 서버(src/lib/ai/rate-limit.ts)는 로컬 날짜로 오늘을 정한다. UTC 날짜(toISOString)로 심으면
  // 한국 시간 00~09시엔 "어제" 문서가 돼 한도가 초기화된 것으로 읽힌다.
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/meta/${docName}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          date: { stringValue: today },
          count: { integerValue: String(count) },
        },
      }),
    }
  );
}

type RestMap = { mapValue?: { fields?: Record<string, Record<string, unknown>> } };
type RestArray = { arrayValue?: { values?: Record<string, unknown>[] } };

/** couples/{coupleId}/meta/aiPreferences 의 거래 파싱 분류 규칙. 문서가 없으면 빈 배열. */
export async function getAiCategoryRules(
  coupleId: string
): Promise<{ match: string; category: string }[]> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/meta/aiPreferences`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  if (res.status !== 200) return [];
  const doc = (await res.json()) as RestDoc;
  const parseEntries = doc.fields?.parseEntries as RestMap | undefined;
  const rules = parseEntries?.mapValue?.fields?.categoryRules as RestArray | undefined;
  return (rules?.arrayValue?.values ?? []).map((v) => {
    const fields = (v as RestMap).mapValue?.fields ?? {};
    return { match: String(restValue(fields.match)), category: String(restValue(fields.category)) };
  });
}

/**
 * couples/{coupleId}/meta/aiPreferences 에 분류 규칙을 심는다. 나머지 설정은 기본값(모두 꺼짐)이다.
 * 거래 파싱의 enabled는 일부러 false로 둔다 — 규칙은 켜기 스위치 없이 적용돼야 한다.
 */
export async function seedAiCategoryRules(
  coupleId: string,
  rules: { match: string; category: string }[]
): Promise<void> {
  const str = (v: string) => ({ stringValue: v });
  await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/couples/${coupleId}/meta/aiPreferences`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          analyzeSpending: {
            mapValue: {
              fields: {
                enabled: { booleanValue: false },
                tone: str('friendly'),
                focus: str('balanced'),
                length: str('normal'),
              },
            },
          },
          parseEntries: {
            mapValue: {
              fields: {
                enabled: { booleanValue: false },
                categoryRules: {
                  arrayValue: {
                    values: rules.map((r) => ({
                      mapValue: { fields: { match: str(r.match), category: str(r.category) } },
                    })),
                  },
                },
                transferKeywords: { arrayValue: { values: [] } },
              },
            },
          },
        },
      }),
    }
  );
}

/** 그 해 플랜의 예산 항목(카테고리별 연간 합계). 플랜이 없으면 빈 배열. */
export async function listAnnualPlanItems(
  coupleId: string,
  year: number
): Promise<{ categoryId: string; annualAmount: number }[]> {
  const docs = await listCoupleSubcollection(coupleId, `annualPlans/plan-${year}/items`);
  return docs.map((d) => ({
    categoryId: String(d.categoryId),
    annualAmount: Number(d.annualAmount),
  }));
}

const kstDay = (daysAgo: number) =>
  new Date(Date.now() + 9 * 60 * 60 * 1000 - daysAgo * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

const toFirestoreValue = (value: unknown): object => {
  if (typeof value === 'number') return { integerValue: String(value) };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } };
  if (typeof value === 'object' && value !== null)
    return { mapValue: { fields: toFirestoreFields(value) } };
  return { stringValue: String(value) };
};
const toFirestoreFields = (obj: object) =>
  Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, toFirestoreValue(v)]));

/** daysAgo 일 전(서울)에 저장된 핵심 지표 문서(docs/pages/11-admin-metrics.md). 살아 있는 가계부 말고는 0이다. */
export async function seedCoreMetricsSnapshot(daysAgo: number, alive: number): Promise<string> {
  const date = kstDay(daysAgo);
  const none = { count: 0, of: 0 };
  const noRhythm = [0, 0, 0, 0, 0];
  const snapshot: CoreMetricsSnapshot = {
    date,
    measuredAt: `${date}T14:00:00.000Z`,
    userCount: 0,
    bookCount: { all: alive, couple: alive, solo: 0 },
    alive: { from: kstDay(daysAgo + 6), to: date, all: alive, couple: alive, solo: 0 },
    activation: { all: none, couple: none, solo: none },
    retention: { all: none, couple: none, solo: none },
    connection: none,
    coViewing: none,
    rhythm: { all: noRhythm, couple: noRhythm, solo: noRhythm },
    info: { reads: 0, excludedUsers: 0, unknownExcluded: 0 },
  };
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/coreMetricsSnapshots/${date}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: toFirestoreFields(snapshot),
      }),
    }
  );
  if (!res.ok) throw new Error(`seedCoreMetricsSnapshot 실패: ${res.status}`);
  return date;
}

/** 저장된 핵심 지표 문서의 원문(JSON). 없으면 null. */
export async function getCoreMetricsSnapshotRaw(daysAgo = 0): Promise<string | null> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/coreMetricsSnapshots/${kstDay(daysAgo)}`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  return res.ok ? res.text() : null;
}
