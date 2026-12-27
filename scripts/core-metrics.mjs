/**
 * 핵심 지표 조회 (docs/12-metrics.md) — 프로덕션 uandi-55ee4 를 읽기 전용으로 집계해 출력한다.
 *
 * 쓰기는 하지 않는다. 내역에서는 작성 시각·작성자·자동 기록 여부만 가져오고(금액·메모·카테고리는
 * 읽어 오지 않는다), 사용자 문서에서는 앱을 연 시각만 가져온다. 출력에는 합계만 나온다(이메일·이름·uid 없음).
 *
 * 비용: 커플 수 + 커플 멤버 수 + 내역 수만큼 문서를 읽는다. 먼저 건수를 세어 --max-reads(기본 30000)를 넘으면 멈춘다.
 *
 * 인증: apps/web/.env.local 의 FIREBASE_SERVICE_ACCOUNT_KEY (list-feedback.mjs 와 동일).
 *
 * 사용:
 *   node scripts/core-metrics.mjs                         # 최근 8주
 *   node scripts/core-metrics.mjs --weeks 12
 *   node scripts/core-metrics.mjs --exclude-email a@x.com,b@x.com   # 우리·데모 계정과 그 커플 제외
 *   node scripts/core-metrics.mjs --max-reads 100000
 *   node scripts/core-metrics.mjs --json
 *   node scripts/core-metrics.mjs --emulator              # 로컬 에뮬레이터(uandi-test)로 확인
 */
import { existsSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { createRequire } from 'module';
import { computeMetrics, dayKey, seoulDay, splitEntries } from './core-metrics-lib.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// firebase-admin 은 apps/web 의존성이라 그쪽 node_modules 에서 해석한다.
const require = createRequire(join(REPO_ROOT, 'apps', 'web', 'package.json'));
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');

const CONCURRENCY = 10;

// ── 인자 ──────────────────────────────────────────────────────────────────────
function parseArgs(argv) {
  const opts = { weeks: 8, excludeEmails: [], maxReads: 30000, json: false, emulator: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${a} 에 값이 필요합니다.`);
      return v;
    };
    if (a === '--weeks') opts.weeks = Number(next());
    else if (a === '--exclude-email')
      opts.excludeEmails.push(
        ...next()
          .split(',')
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean)
      );
    else if (a === '--max-reads') opts.maxReads = Number(next());
    else if (a === '--json') opts.json = true;
    else if (a === '--emulator') opts.emulator = true;
    else if (a === '--help' || a === '-h') {
      console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
      process.exit(0);
    } else throw new Error(`알 수 없는 인자: ${a}`);
  }
  if (!Number.isInteger(opts.weeks) || opts.weeks < 1 || opts.weeks > 52)
    throw new Error('--weeks 는 1~52 사이 정수여야 합니다.');
  if (!Number.isInteger(opts.maxReads) || opts.maxReads < 1)
    throw new Error('--max-reads 는 1 이상의 정수여야 합니다.');
  return opts;
}

// ── 인증 ──────────────────────────────────────────────────────────────────────
function loadServiceAccount() {
  const envPath = join(REPO_ROOT, 'apps', 'web', '.env.local');
  if (!existsSync(envPath))
    throw new Error('apps/web/.env.local 이 없습니다. 먼저 sh scripts/setup-env.sh 를 실행하세요.');
  const line = readFileSync(envPath, 'utf8')
    .split('\n')
    .find((l) => l.startsWith('FIREBASE_SERVICE_ACCOUNT_KEY='));
  if (!line) throw new Error('apps/web/.env.local 에 FIREBASE_SERVICE_ACCOUNT_KEY 가 없습니다.');
  const raw = line.slice(line.indexOf('=') + 1).trim();
  return JSON.parse(/^(['"]).*\1$/s.test(raw) ? raw.slice(1, -1) : raw);
}

function connect(emulator) {
  if (emulator) {
    process.env.FIRESTORE_EMULATOR_HOST ??= 'localhost:8080';
    process.env.FIREBASE_AUTH_EMULATOR_HOST ??= 'localhost:9099';
    initializeApp({ projectId: 'uandi-test' });
    return;
  }
  // 셸에 남은 에뮬레이터 주소 때문에 엉뚱한 데이터를 프로덕션 값으로 읽지 않게 한다
  delete process.env.FIRESTORE_EMULATOR_HOST;
  delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
  initializeApp({ credential: cert(loadServiceAccount()), projectId: 'uandi-55ee4' });
}

// ── 조회 (읽기만) ─────────────────────────────────────────────────────────────
async function mapInChunks(items, fn) {
  const out = [];
  for (let i = 0; i < items.length; i += CONCURRENCY)
    out.push(...(await Promise.all(items.slice(i, i + CONCURRENCY).map(fn))));
  return out;
}

async function listAuthUsers() {
  const users = [];
  let pageToken;
  do {
    const page = await getAuth().listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);
  return users;
}

/**
 * uid → 마지막으로 앱을 연 날. 앱을 새로 불러올 때 남는 clientPlatforms(하루 한 번)만 보면 켜 둔 앱을 다시
 * 연 날이 빠지므로, 어드민 「최근 활동」이 쓰는 Auth 갱신 시각과 비교해 더 늦은 쪽을 쓴다.
 */
async function loadLastActiveDays(db, uids, authUsers) {
  if (uids.length === 0) return {};
  const metadataByUid = new Map(authUsers.map((u) => [u.uid, u.metadata]));
  const docs = await db.getAll(...uids.map((uid) => db.collection('users').doc(uid)), {
    fieldMask: ['clientPlatforms'],
  });
  const result = {};
  for (const d of docs) {
    const meta = metadataByUid.get(d.id);
    const times = [
      ...Object.values(d.get('clientPlatforms') ?? {}).map((ts) => ts?.toMillis?.()),
      Date.parse(meta?.lastRefreshTime ?? ''),
      Date.parse(meta?.lastSignInTime ?? ''),
    ].filter(Number.isFinite);
    if (times.length) result[d.id] = seoulDay(Math.max(...times));
  }
  return result;
}

async function load(opts) {
  const db = getFirestore();
  const authUsers = await listAuthUsers();

  const uidByEmail = new Map(authUsers.map((u) => [u.email?.toLowerCase(), u.uid]));
  const unknown = opts.excludeEmails.filter((e) => !uidByEmail.has(e));
  if (unknown.length) throw new Error(`가입자에 없는 제외 이메일: ${unknown.join(', ')}`);
  const excluded = new Set(opts.excludeEmails.map((e) => uidByEmail.get(e)));

  const coupleSnap = await db.collection('couples').select('memberUids', 'createdAt').get();
  const allCouples = coupleSnap.docs.map((d) => ({
    ref: d.ref,
    memberUids: d.get('memberUids') ?? [],
    createdAt: d.get('createdAt'),
  }));
  const coupleDocs = allCouples.filter((c) => !c.memberUids.some((uid) => excluded.has(uid)));
  // 제외한 계정의 짝꿍도 함께 뺀다(커플만 빠지고 사람은 남으면 「연결」 비율이 낮아진다)
  for (const c of allCouples)
    if (!coupleDocs.includes(c)) c.memberUids.forEach((uid) => excluded.add(uid));

  const entriesOf = (c) => c.ref.collection('cashbookEntries');
  const counts = await mapInChunks(
    coupleDocs,
    async (c) => (await entriesOf(c).count().get()).data().count
  );
  const memberUids = [...new Set(coupleDocs.flatMap((c) => c.memberUids))];
  const reads = coupleSnap.size + memberUids.length + counts.reduce((a, b) => a + b, 0);
  if (reads > opts.maxReads)
    throw new Error(
      `문서 ${reads.toLocaleString()}건을 읽어야 해서 멈췄습니다. 괜찮으면 --max-reads ${reads} 로 다시 실행하세요.`
    );

  const lastActiveDays = await loadLastActiveDays(db, memberUids, authUsers);

  let withoutCreatedAt = 0;
  const books = await mapInChunks(coupleDocs, async (c) => {
    const snap = await entriesOf(c).select('createdAt', 'createdBy', 'autoRecord').get();
    const entries = snap.docs.map((d) => ({
      createdAtMs: d.get('createdAt')?.toMillis?.() ?? null,
      createdBy: d.get('createdBy'),
      autoRecord: d.get('autoRecord') != null,
    }));
    withoutCreatedAt += entries.filter((e) => e.createdAtMs == null).length;
    const createdAtMs = c.createdAt?.toMillis?.();
    return {
      memberUids: c.memberUids,
      createdDay: createdAtMs == null ? null : seoulDay(createdAtMs),
      ...splitEntries(entries),
      lastActiveDays,
    };
  });

  return {
    userUids: authUsers.map((u) => u.uid).filter((uid) => !excluded.has(uid)),
    books,
    info: { reads, excludedUsers: excluded.size, withoutCreatedAt },
  };
}

// ── 출력 ──────────────────────────────────────────────────────────────────────
const ratio = ({ count, of }) =>
  of === 0 ? '대상 없음' : `${Math.round((count / of) * 100)}% (${count}/${of})`;

function table(headers, rows) {
  const line = (cells) => `| ${cells.join(' | ')} |`;
  console.log([line(headers), line(headers.map(() => '---')), ...rows.map(line)].join('\n'));
}

function print(m, { info, books, userUids }, today) {
  const size = (n) => books.filter((b) => b.memberUids.length === n).length;
  const groups = (row, format = String) => [row.all, row.couple, row.solo].map((v) => format(v));
  const GROUPS = ['전체', '커플', '혼자'];

  console.log(`# 핵심 지표 — ${dayKey(today)} (Asia/Seoul)\n`);
  console.log(
    `가입자 ${userUids.length}명 · 가계부 ${books.length}개 ` +
      `(커플 ${size(2)} · 혼자 ${size(1)} · 모두 탈퇴 ${size(0)})`
  );
  if (info.excludedUsers) console.log(`제외한 계정 ${info.excludedUsers}명(짝꿍 포함)`);

  console.log(`\n## 살아 있는 가계부 수 (${m.alive.from} ~ ${m.alive.to})\n`);
  console.log('최근 7일에 새 내역이 쌓였고 누군가 앱을 연 가계부\n');
  table(GROUPS, [groups(m.alive)]);

  console.log('\n## 이 숫자를 움직이는 지표\n');
  table(
    ['지표', ...GROUPS],
    [
      ['활성화', ...groups(m.activation, ratio)],
      ...m.retention.map((r) => [`유지 ${r.week}주 뒤`, ...groups(r, ratio)]),
      ['연결 (가입자 기준)', ratio(m.connection), '—', '—'],
      ['함께 보기', '—', ratio(m.coViewing), '—'],
    ]
  );

  console.log('\n## 주별 추이 (그 주에 하루라도 직접 적은 가계부)\n');
  table(
    ['주 시작', ...GROUPS, '(참고) 둘 다 적은 커플'],
    m.weekly.map((w) => [
      w.monday + (w.inProgress ? ' (진행 중)' : ''),
      ...groups(w.recorded),
      w.bothRecorded,
    ])
  );

  console.log('\n## 기록 주기 (최근 4주 중 직접 적은 주, 첫 기록이 4주보다 오래된 가계부)\n');
  table(
    ['적은 주', ...GROUPS],
    m.rhythm.all.map((_, weeks) => [
      `${weeks}주`,
      m.rhythm.all[weeks],
      m.rhythm.couple[weeks],
      m.rhythm.solo[weeks],
    ])
  );

  if (info.withoutCreatedAt) console.log(`\n작성 시각이 없어 뺀 내역: ${info.withoutCreatedAt}건`);
  console.log(`\n읽은 문서 약 ${info.reads.toLocaleString()}건`);
}

// ── main ──────────────────────────────────────────────────────────────────────
try {
  const opts = parseArgs(process.argv.slice(2));
  connect(opts.emulator);
  const today = seoulDay(Date.now());
  const data = await load(opts);
  const metrics = computeMetrics({ ...data, today, weeks: opts.weeks });
  if (opts.json)
    console.log(JSON.stringify({ date: dayKey(today), ...metrics, info: data.info }, null, 2));
  else print(metrics, data, today);
} catch (e) {
  console.error(`오류: ${e.message}`);
  process.exit(1);
}
