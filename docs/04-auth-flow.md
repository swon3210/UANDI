# 인증 & 커플 연결 플로우

## 인증 방식

- **Firebase Authentication** — Google OAuth + Apple 소셜 로그인 지원
  - Apple 로그인은 App Store 심사 가이드라인 4.8(제3자 소셜 로그인 제공 시 필수) 대응.
    Firebase Console에서 Apple provider 활성화 + Apple Developer의 Service ID/Key 설정이 선행돼야 한다.
- 이메일/비밀번호 로그인은 MVP에서 제외

- **로그인은 앱(WebView) 안에서만 받는다.** 일반 브라우저 요청은 `middleware.ts`의 앱 전용 게이트가
  인증 라우팅보다 먼저 `/get-app`(앱 설치 안내)으로 보낸다. 자세한 동작은 `pages/08-get-app.md`.
  예외: 프리뷰 배포에서는 `PREVIEW_ALLOWED_EMAILS`에 등록한 계정만 브라우저로 로그인할 수 있다
  (`pages/08-get-app.md` 「프리뷰 테스터 입장」).

---

## 상태 분류

앱 진입 시 사용자는 아래 3가지 상태 중 하나입니다.

| 상태                        | 조건                               | 이동 대상       |
| --------------------------- | ---------------------------------- | --------------- |
| `unauthenticated`           | Firebase 세션 없음                 | `/` 랜딩 페이지 |
| `authenticated_no_couple`   | 로그인 O, `user.coupleId === null` | `/onboarding`   |
| `authenticated_with_couple` | 로그인 O, `user.coupleId !== null` | `/` (대시보드)  |

> `authenticated_with_couple`은 **커플 연결 완료(2명)** 를 뜻하지 않는다. 커플 공간을 만든 순간 `coupleId`가 박히므로, 혼자인 상태(memberUids 1명)로도 대시보드에 들어갈 수 있다. 상대가 아직 없을 때의 안내(초대 카드)는 `pages/02-dashboard.md` 참고.

---

## 플로우 다이어그램

```
앱 진입
  │
  ├─ [세션 없음] ──────────────────→ 랜딩 페이지
  │                                   └─ "Google로 계속하기" 클릭
  │                                       └─ Firebase Google 로그인
  │                                           ├─ 신규 유저: users/{uid} 문서 생성 (없을 때만, 트랜잭션)
  │                                           ├─ 기존 유저: 그대로
  │                                           └─ 문서 읽기 실패(오프라인 등): 재시도 후에도 실패하면
  │                                              문서를 만들지 않고 재시도 화면(auth-load-error)
  │
  ├─ [로그인 O, coupleId 없음] ────→ /onboarding
  │                                   ├─ [새 커플 만들기]
  │                                   │   └─ couples/{coupleId} 생성
  │                                   │       ├─ memberUids: [uid]
  │                                   │       ├─ 기본 카테고리 초기화 (cashbookCategories, DEFAULT_CATEGORIES)
  │                                   │       └─ inviteCode 생성 (6자리)
  │                                   │           └─ user.coupleId 업데이트
  │                                   │               └─ 초대 코드 화면 표시
  │                                   │                   ├─ [먼저 시작하기] → / (대시보드, 초대 카드 노출)
  │                                   │                   └─ 상대 합류 감지 → 연결 완료 화면 → [시작하기] → /
  │                                   │
  │                                   └─ [초대 코드 입력]
  │                                       └─ inviteCode로 couples 조회
  │                                           ├─ 유효하지 않음: 에러 메시지
  │                                           ├─ 만료됨: 에러 메시지
  │                                           ├─ 이미 2명: 에러 메시지
  │                                           └─ 성공:
  │                                               ├─ couple.memberUids에 uid 추가
  │                                               └─ user.coupleId 업데이트
  │                                                   └─ 연결 완료 화면 → [시작하기] → / (대시보드)
  │
  ├─ [초대 링크 /invite/{code}] ────→ 코드를 localStorage(`uandi:pendingInviteCode`)에 저장 후
  │                                   ├─ 세션 없음 → / (랜딩에 "초대 링크로 들어왔어요" 배너)
  │                                   │     └─ 로그인 → /onboarding → 코드 입력 화면이 코드가 채워진 채 바로 열림
  │                                   ├─ coupleId 없음 → /onboarding (위와 동일)
  │                                   └─ coupleId 있음 → / (코드 무시, 저장값 삭제)
  │
  └─ [로그인 O, coupleId 있음] ────→ / (대시보드)
```

---

## 구현 명세

### `lib/firebase/auth.ts`

```ts
// 제공해야 할 함수들
signInWithGoogle(): Promise<void>
signInWithApple(): Promise<void>
signOut(): Promise<void>
onAuthStateChanged(callback): Unsubscribe
```

### `lib/firebase/firestore.ts` — Firestore 인터페이스

Firestore SDK 인스턴스와 타입화된 컬렉션 레퍼런스만 노출합니다.
서비스 도메인 로직은 포함하지 않습니다.

```ts
// Firestore 인스턴스
export const db: Firestore;

// 타입화된 컬렉션 레퍼런스 헬퍼
export const usersCol: CollectionReference<User>;
export const couplesCol: CollectionReference<Couple>;
```

### `services/user.ts` — 유저 서비스

```ts
// 문서가 없을 때만 만든다(트랜잭션). 이미 있으면 덮어쓰지 않고 기존 문서를 돌려준다.
createUserDocumentIfAbsent(uid: string, data: Omit<User, 'uid' | 'createdAt'>): Promise<{ user: User; created: boolean }>
getUserDocument(uid: string): Promise<User | null>
// 내 문서 읽기 — 실패 시 재시도, 끝내 실패하면 throw (null = "문서 없음"과 구분)
getOwnUserDocumentWithRetry(uid: string): Promise<User | null>
```

### `services/couple.ts` — 커플 서비스

```ts
createCouple(uid: string, displayName: string): Promise<{ coupleId: string; inviteCode: string }>
  // couples 문서 → 기본 카테고리 초기화(initDefaultCategories) → 초대 코드 발급 → user.coupleId
joinCoupleByInviteCode(uid: string, code: string): Promise<{ coupleId: string }>  // 실패 시 throw
previewInviteCode(code: string): Promise<{ inviterName: string | null } | null>  // 합류 전 미리보기(null = 없음/만료/만석)
ensureActiveInviteCode(coupleId: string, uid: string, displayName: string): Promise<string>
  // couple.inviteCode가 유효하면 그대로, 없거나 만료·소진됐으면 새로 발급해 couple에 기록
buildInviteLink(code: string): string   // `${origin}/invite/${code}`
```

### `stores/auth.store.ts` (Jotai)

```ts
// 원시 atom
// undefined = 로딩 중, null = 비로그인, User = 로그인됨
const userAtom = atom<User | null | undefined>(undefined);

// 파생 atom (읽기 전용)
const authStatusAtom = atom<
  'loading' | 'unauthenticated' | 'authenticated_no_couple' | 'authenticated_with_couple'
>((get) => {
  const user = get(userAtom);
  if (user === undefined) return 'loading';
  if (user === null) return 'unauthenticated';
  if (user.coupleId === null) return 'authenticated_no_couple';
  return 'authenticated_with_couple';
});
```

---

## 라우트 보호

Next.js App Router의 `middleware.ts`에서 처리합니다.

| 경로              | 비로그인                 | coupleId 없음                |
| ----------------- | ------------------------ | ---------------------------- |
| `/`               | `/`으로 유지 (랜딩 표시) | `/onboarding`으로 리다이렉트 |
| `/onboarding`     | `/`으로 리다이렉트       | 허용                         |
| `/inner/cashbook` | `/`으로 리다이렉트       | `/onboarding`으로 리다이렉트 |

---

## 초대 코드 생성 규칙

- 6자리 대문자 영숫자 (`[A-Z0-9]{6}`)
- 저장 위치는 `inviteCodes/{code}` 최상위 인덱스. 코드 자체가 문서 id.
  - 신규 유저(아직 어떤 couple 멤버도 아님)는 `couples/*` read 권한이 없으므로 couple을 직접 쿼리할 수 없다. 인덱스를 통해 코드 → coupleId만 한 건씩 `get`으로 조회.
  - 중복 체크는 `getDoc(inviteCodes/{candidate})` 한 번으로 처리 (전체 `couples` 컬렉션 스캔 금지).
- 유효 기간: 생성 후 **48시간** (`expiresAt`)
- `consumedBy`로 합류 완료 표시. 합류 시 클라이언트가 `null → 본인 uid`로 한 번 update하고, 이후 couple `memberUids`에 본인 추가.
- 커플 연결 완료 후 `inviteCodes/{code}` 문서는 기록 목적으로 유지 (createdBy만 삭제 가능)
- 생성 시 `createdByName`(생성자 표시 이름)을 함께 저장한다. 합류 전 상대는 `users/*`를 읽을 수 없으므로, 코드 입력 화면의 "OO님의 초대예요" 미리보기는 이 값을 쓴다.
- 현재 유효한 코드는 `couples/{coupleId}.inviteCode`에도 기록한다. 대시보드 초대 카드가 코드를 다시 보여줄 때 이 값을 읽고, 만료·소진됐으면 `ensureActiveInviteCode`가 새 코드를 발급한다.
- 초대 링크는 `/invite/{code}`. 링크로 진입하면 코드를 저장해 두고 로그인 뒤 코드 입력 화면을 자동으로 연다.

## 계정 관리 페이지 (`/settings/account`)

로그인 수단 확인·로그아웃·회원탈퇴처럼 **"계정" 자체를 다루는 동작**은 프로필 편집과 분리해 계정 관리 페이지 한곳에 모은다.

- 진입: 설정 첫 화면(`/settings`)의 「계정」 행(`settings-account`). 헤더 좌측은 `BackButton`(부모 `/settings`).
- 구성(위에서 아래로):
  1. `AccountInfoCard`(`@uandi/ui`) — 로그인 이메일(`account-email`) + 로그인 수단 배지(`account-provider`, Google/Apple).
     로그인 수단은 Firebase `currentUser.providerData[0].providerId`로 판별하고, Google/Apple이 아니면(에뮬레이터 이메일 로그인 등) 행을 숨긴다.
  2. 로그아웃(`sign-out-button`, outline) — 헤더 프로필 메뉴의 로그아웃과 같은 `signOut()`을 호출한다.
  3. 회원탈퇴(`delete-account-button`) — 페이지 맨 아래 회색 텍스트 버튼. 확인 다이얼로그(`delete-account-dialog`)·탈퇴 후 랜딩 리다이렉트·커플 데이터 보존 규칙은 그대로다.
- 프로필 편집(`/settings/profile`)은 **이름·사진 저장 폼만** 둔다. "완료를 눌러야 저장되는 draft 폼" 안에 되돌릴 수 없는 계정 동작을 섞지 않기 위해서다.
- 설정 첫 화면에는 회원탈퇴를 두지 않는다(2026-11 걷기: 첫 주 사용자가 설정에 들어가자마자 빨간 "회원탈퇴"를 보는 건 어색하다). 계정 페이지는 두 번 들어가야 보이므로 이 취지를 유지한다.

> 이력: 회원탈퇴는 설정 첫 화면 → 프로필 편집 맨 아래(2026-11) → 계정 관리 페이지(2026-11)로 옮겨 왔다.

## 회원탈퇴 처리 (서버, 2026-11 사고 이후)

회원탈퇴는 **서버 API `POST /api/account/delete`** 가 Admin SDK로 처리한다. 클라이언트는 ID 토큰을 Bearer로 보내고,
성공하면 로컬 세션(`signOut`)과 인증 쿠키만 정리한 뒤 랜딩(`/`)으로 보낸다.

- **왜 서버인가**: 클라이언트 `deleteUser()`는 로그인한 지 오래된 계정에 `auth/requires-recent-login`을 내고,
  대안인 `reauthenticateWithPopup`은 인앱 WebView(특히 iOS WKWebView)에서 팝업이 열리지 않아 실패한다.
  게다가 예전 구현은 Firestore(커플 멤버 제거·users 문서 삭제)를 먼저 지운 뒤 Auth 삭제에 실패해,
  "탈퇴는 안 됐는데 커플 연결만 끊기고 다음 실행 때 온보딩으로 떨어지는" 반쪽 삭제가 생겼다(2026-11-17 iOS 제보).
  Admin SDK 삭제는 재인증이 필요 없다.
- **서버 순서(각 단계 멱등)**: ① 커플 멤버 제거 — `users/{uid}.coupleId`와 `couples.memberUids array-contains uid`
  역조회를 모두 봐서, users 문서가 먼저 지워진 계정도 커플에서 빠지게 한다 → ② `users/{uid}` 하위 컬렉션 포함 삭제
  (`recursiveDelete`) → ③ 프로필 사진 `users/{uid}/profile/avatar` 삭제(best-effort) → ④ Auth 계정 삭제.
- **진입점**: 계정 관리 페이지(`/settings/account`) 맨 아래, 그리고 **온보딩 선택 화면 하단**(`onboarding-delete-account`,
  옆에 로그아웃 `onboarding-sign-out`). 커플 연결 전 사용자(반쪽 삭제된 계정 포함)는 `/settings`에 못 들어가므로
  온보딩에서 스스로 정리할 수 있어야 한다. 둘 다 `@/components/settings/DeleteAccountButton`을 쓴다.
- 확인 다이얼로그(`delete-account-dialog`)·탈퇴 후 랜딩 리다이렉트·커플 데이터 보존(짝꿍 쪽 기록 유지) 규칙은 그대로다.

### Apple 계정 연결 끊기 (2026-12)

Apple은 Apple 로그인을 쓰는 앱이 계정을 삭제할 때 **이용자의 Apple 토큰도 폐기**하도록 요구한다
(App Store 심사 지침 5.1.1(v)). 폐기하지 않으면 탈퇴 뒤에도 이용자의 Apple 계정 설정에 앱 연결이 남는다.

- **대상**: 로그인 수단이 Apple인 계정만(`getSignInProvider() === 'apple'`). Google·그 외 계정의 탈퇴 흐름은 바뀌지 않는다.
- **왜 탈퇴 직전에 Apple 로그인을 다시 하나**: Firebase는 Apple 토큰을 저장하지 않고, 로그인 때 받은 access token은
  금방 만료된다. 폐기에 쓸 토큰은 **방금 한 Apple 로그인**에서만 얻을 수 있다. 그래서 확인 다이얼로그 뒤에
  Apple 재인증을 한 번 거친다.
- **흐름**: 확인 다이얼로그(Apple 계정이면 재로그인 안내 `delete-account-apple-notice` 표시) → Apple 재인증 →
  `revokeAccessToken(auth, appleAccessToken)` → 기존 서버 탈퇴(`POST /api/account/delete`) → 랜딩.
  - **인앱 WebView(실제 앱)**: 팝업이 열리지 않으므로 `reauthenticateWithRedirect`를 쓴다. 페이지를 떠나기 전에
    sessionStorage에 탈퇴 대기 표식(`uandi:pendingAccountDeletion` = `{ uid, at }`)을 남기고, 복귀하면
    `AuthInit`이 `getRedirectResult` 결과로 이어서 처리한다. 처리하는 동안 전체 화면 스피너
    (`account-deletion-progress`)로 화면을 가린다.
  - **그 외(로컬 개발·E2E)**: `reauthenticateWithPopup`으로 같은 자리에서 이어서 처리한다.
- **표식은 한 번만 쓴다.** 복귀 시 읽자마자 지운다. 아래 중 하나라도 어긋나면 **탈퇴하지 않고** 안내 토스트만 띄운다.
  - 리다이렉트 결과가 없다(Apple 화면에서 취소·뒤로가기) 또는 에러다(다른 Apple 계정으로 로그인 등)
  - 결과가 재인증(`operationType === 'reauthenticate'`)이 아니다
  - 결과의 uid가 표식의 uid와 다르다
  - 표식을 남긴 지 10분이 지났다
- **폐기 실패는 탈퇴를 막지 않는다.** 재인증까지 마친 이용자의 탈퇴 요청은 끝까지 처리해야 하므로,
  토큰이 없거나 폐기 요청이 실패하면 기록(`console.error`)만 남기고 서버 탈퇴를 진행한다.
  이 경우와 이메일로 삭제를 요청한 경우에는 이용자가 Apple 계정 설정에서 직접 연결을 끊어야 하며,
  방법은 계정 및 데이터 삭제 안내(`/account-deletion`)에 적는다.
- **서버 API는 그대로다.** 폐기는 클라이언트가 Firebase SDK로 요청하고, Apple 호출은 Firebase가
  콘솔의 Apple provider 설정(Service ID·키)으로 대신 한다.
- **리다이렉트 결과는 페이지 로드당 한 번만 조회한다**(`getRedirectSignInResult`가 결과를 기억). SDK는 첫 호출에만
  결과를 주므로, effect가 다시 실행돼도 "결과 없음"이 먼저 도착해 표식을 써 버리는 일이 없게 한다.
- **E2E** (`e2e/specs/account-deletion-apple.spec.ts`): Apple 로그인 **화면**(팝업·리다이렉트)만 대신한다.
  이 화면은 Google이 호스팅하는 스크립트(`apis.google.com`)가 있어야 떠서 네트워크가 막힌 환경에서는 열리지 않는다.
  - 화면 대신 에뮬레이터에 같은 Apple 계정으로 재인증해 **실제 SDK가 만든 재인증 결과**를 돌려준다
    (`window.__appleReauthPopupMock`·`__appleReauthRedirectMock`·`__redirectSignInResultMock`,
    에뮬레이터 전용 `__reauthenticateWithAppleIdToken`). 리다이렉트는 새로고침으로 흉내 낸다.
  - 재인증 결과 판정·탈퇴 대기 표식·토큰 폐기 요청·서버 탈퇴는 실제 코드가 돈다.
  - Auth 에뮬레이터는 폐기 요청(`accounts:revokeToken`)을 구현하지 않았다. 스펙은 이 요청만 가로채 응답하고,
    요청에 Apple access token이 실렸는지 확인한다.
  - **실제 Apple 로그인 화면과 실제 폐기는 E2E로 검증되지 않는다.** 배포 전에 실제 iPhone 앱과 Apple 계정으로
    한 번 탈퇴해 보고, Apple 계정 설정의 「Apple로 로그인」 목록에서 앱이 사라졌는지 확인한다.

## 확인 전에 지난 화면 보여 주기

탭 화면으로 앱을 열면 로그인 확인을 기다리는 동안 이 기기에 남은 지난 사용자·가계부 데이터를 먼저 보여 준다.
이때 `userAtom` 은 채워져 있지만 `userRestoredAtom` 이 `true` 다. 규칙은 `12-session-snapshot.md`.

## 사용자 문서 덮어쓰기 금지 (2026-11 사고)

로그인 시 `getUserDocument`가 오프라인 등으로 실패했는데 이를 "문서 없음"으로 취급해
`setDoc`으로 새 문서를 만들면, 기존 문서가 `coupleId: null`로 통째로 덮어써져 커플 연결이 끊긴다.
(실제 사고: 짝꿍 화면의 커플 카드가 스켈레톤에 멈추고, 본인은 온보딩으로 보내져 빈 커플을 새로 만듦)

- AuthInit은 읽기 실패를 재시도하고, 끝내 실패하면 **문서를 만들지 않고** 재시도 화면을 띄운다.
- 생성은 `createUserDocumentIfAbsent`(트랜잭션 get → 없을 때만 set)로만 한다.
- `sign_up` 이벤트는 실제로 문서를 새로 만들었을 때만 보낸다.

## 서버 API의 커플 권한 (`lib/ai/verify-auth.ts`, 2026-12)

AI API(`/api/ai/*`, 말랑이 포함)는 Admin SDK로 Firestore를 읽고 쓴다. Admin SDK는 **보안 규칙을 거치지 않으므로**
커플 범위는 서버 코드가 지켜야 한다.

- `verifyAuth`가 ① Bearer ID 토큰을 검증해 uid를 얻고, ② `users/{uid}.coupleId`를 읽은 뒤,
  ③ `couples/{coupleId}.memberUids`에 uid가 있는지 확인한다. 없으면 403(`커플 멤버가 아닙니다`).
  ③은 보안 규칙의 `isCoupleMember`와 같은 기준이다.
- ③이 필요한 이유: `users/{uid}.coupleId`는 본인이 다른 값으로 바꿀 수 있다(규칙은 null로 지우는 것만 막는다).
  ③ 없이 ②만 믿으면 남의 커플 id를 써 넣은 사용자가 서버를 통해 그 커플의 데이터를 읽을 수 있었다
  (커플 id는 추측하기 어려운 무작위 값이지만 그것만으로는 권한이 아니다).
- 서버가 읽는 경로는 모두 `couples/{verifyAuth가 돌려준 coupleId}/...`이고, 말랑이의 읽기 도구 인자에는 커플 id가 없다.
  모델은 다른 커플을 고를 수 없다.
- E2E: `e2e/specs/api-couple-membership.spec.ts` — 내 문서의 coupleId를 다른 커플로 바꾸고 말랑이·파싱 API를 부르면
  403이고 그 커플의 내역이 응답에 없다.
