/**
 * 일회성 마이그레이션: 같은 이름 카테고리 풀기
 *
 * 내역은 카테고리를 이름으로 가리킨다(docs/03-domain-models.md). 그런데 예전 기본 카테고리에는
 * 지출 안에 "식비"·"여가"가 공통/각자로 두 개씩 있어, "식비 (공통)"으로 적은 내역이
 * "식비 (각자)"로 보이는 등 어느 쪽 내역인지 구분되지 않았다. 새 커플의 기본값은 각자 쪽을
 * "개인 식비"·"개인 여가"로 바꿨고, 이 스크립트는 이미 만들어진 커플의 겹치는 이름을 같은 규칙으로 푼다.
 *
 *   컬렉션                              처리
 *   ──────────────────────────────────  ─────────────────────────────────────────────────
 *   couples/*\/cashbookCategories (name)  같은 group 안에서 이름이 겹치는 카테고리만
 *                                       - 하나(공통·상위 우선)는 이름 유지
 *                                       - 각자 카테고리 → "개인 {이름}" (영문은 "Personal {name}")
 *                                       - 그 밖 → "{이름} 2", "{이름} 3" …
 *
 * 내역(cashbookEntries)은 건드리지 않는다 — 옛 이름을 그대로 가지므로 이름을 지킨 쪽에 남는다.
 * (어느 쪽에 적은 내역이었는지는 데이터에 남아 있지 않아 나눌 수 없다.)
 * 예산 항목은 카테고리 id로 연결돼 있어 이름이 바뀌어도 그대로 따라간다.
 *
 * 배정 규칙은 `planCategoryNameDedup`(packages/cashbook-core)에 있고 단위 테스트로 검증한다.
 * 멱등: 겹침이 풀리면 대상이 없으므로 여러 번 실행해도 안전하다.
 *
 * 사용법:
 *   gcloud auth application-default login
 *   pnpm tsx scripts/migrate-category-names.ts --dry-run
 *   pnpm tsx scripts/migrate-category-names.ts
 *
 * 옵션:
 *   --dry-run        쓰기 없이 대상만 출력
 *   --personal-only  각자 카테고리의 "개인 …" 변경만 적용. 번호가 붙는 이름("결혼 2")은 사용자가
 *                    직접 만든 겹침이라 건드리지 않는다(그 겹침은 남는다)
 *   --all            미리보기를 30줄에서 자르지 않고 전부 출력
 *
 * 에뮬레이터 대상: FIRESTORE_EMULATOR_HOST=localhost:8080
 */

import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import {
  planCategoryNameDedup,
  type NameDedupCategory,
} from '../packages/cashbook-core/src/utils/category-name-dedup';

const BATCH_SIZE = 450;
const DRY_RUN = process.argv.includes('--dry-run');
const PERSONAL_ONLY = process.argv.includes('--personal-only');
const PREVIEW_LIMIT = process.argv.includes('--all') ? Infinity : 30;
const PROJECT_ID = process.env.GCLOUD_PROJECT ?? 'uandi-55ee4';

const app = initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });
const db = getFirestore(app);

async function main() {
  console.log(DRY_RUN ? '🔍 DRY RUN 모드' : '🚀 실행 모드');
  if (PERSONAL_ONLY) console.log('범위: 각자 카테고리의 "개인 …" 변경만');
  console.log(`Project: ${PROJECT_ID}`);
  console.log(`Firestore: ${process.env.FIRESTORE_EMULATOR_HOST ?? 'production'}`);

  const coupleRefs = await db.collection('couples').listDocuments();
  console.log(`커플: ${coupleRefs.length}쌍`);

  let batch = db.batch();
  let ops = 0;
  let total = 0;
  let previewCount = 0;

  for (const coupleRef of coupleRefs) {
    // 커플당 카테고리는 수십 개 수준이라 한 번에 읽는다 (커플 하위 컬렉션 한정)
    const snap = await coupleRef.collection('cashbookCategories').get();
    if (snap.empty) continue;

    const categories: NameDedupCategory[] = snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        group: x.group,
        subGroup: x.subGroup,
        name: x.name,
        parentCategoryId: x.parentCategoryId ?? null,
        sortOrder: x.sortOrder ?? 0,
      };
    });
    const updates = planCategoryNameDedup(categories, { personalOnly: PERSONAL_ONLY });
    if (updates.size === 0) continue;

    total += updates.size;
    console.log(`  ${coupleRef.id}: ${updates.size}개`);
    const byId = new Map(categories.map((c) => [c.id, c]));
    for (const [id, name] of updates) {
      const ref = coupleRef.collection('cashbookCategories').doc(id);
      if (DRY_RUN) {
        if (previewCount++ < PREVIEW_LIMIT) {
          const c = byId.get(id);
          console.log(`    [DRY] ${c?.group}/${c?.subGroup}/${c?.name} → ${name}`);
        }
        continue;
      }
      batch.update(ref, { name });
      if (++ops >= BATCH_SIZE) {
        await batch.commit();
        console.log(`  배치 커밋 ${ops}건`);
        batch = db.batch();
        ops = 0;
      }
    }
  }

  if (!DRY_RUN && ops > 0) await batch.commit();
  console.log(`\n대상 카테고리: ${total}개`);
  console.log(`✅ ${DRY_RUN ? 'DRY RUN 종료' : '마이그레이션 완료'}`);
}

main().catch((err) => {
  console.error('마이그레이션 실패:', err);
  process.exit(1);
});
