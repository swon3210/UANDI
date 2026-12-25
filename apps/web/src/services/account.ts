import { signOut as firebaseSignOut, type UserCredential } from 'firebase/auth';
import { getAuth } from '@/lib/firebase/config';
import {
  appleAccessTokenFromResult,
  getSignInProvider,
  isInAppWebView,
  reauthenticateWithApplePopup,
  reauthenticateWithAppleRedirect,
  revokeAppleAccessToken,
} from '@/lib/firebase/auth';
import { setAuthCookie } from '@/lib/auth-cookie';
import { clearSnapshot } from '@/lib/session-snapshot';
import {
  clearPendingAccountDeletion,
  isPendingAccountDeletionFor,
  markPendingAccountDeletion,
  takePendingAccountDeletion,
} from '@/lib/pending-account-deletion';

/** Apple 재인증이 끝나지 않아(취소·팝업 닫힘·다른 계정) 탈퇴하지 않았음을 뜻하는 에러 메시지 */
export const APPLE_REAUTH_INCOMPLETE = 'APPLE_REAUTH_INCOMPLETE';

/**
 * 서버 탈퇴 — 서버 API(/api/account/delete)가 Admin SDK로 커플 멤버 제거·users 문서·Auth 계정을
 * 순서대로 지운다. 클라이언트 deleteUser()의 재인증(팝업) 요구를 피하기 위해 서버에서 처리한다.
 * 성공하면 로컬 세션을 정리한다(서버에서 이미 지워진 계정이라 signOut 실패는 무시).
 */
export async function deleteAccount(): Promise<void> {
  const auth = getAuth();
  const user = auth.currentUser;
  if (!user) throw new Error('NOT_AUTHENTICATED');

  const token = await user.getIdToken();
  const res = await fetch('/api/account/delete', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`DELETE_ACCOUNT_FAILED_${res.status}`);

  await clearSnapshot();
  await firebaseSignOut(auth).catch(() => {});
  setAuthCookie(null);
}

/**
 * Apple 토큰을 폐기한 뒤 서버 탈퇴를 한다. 재인증까지 마친 이용자의 탈퇴 요청은 끝까지 처리해야 하므로,
 * 토큰이 없거나 폐기가 실패해도 탈퇴는 진행한다(이용자는 Apple 계정 설정에서 직접 연결을 끊을 수 있다).
 */
async function revokeAppleTokenAndDelete(accessToken: string | null): Promise<void> {
  if (accessToken) {
    await revokeAppleAccessToken(accessToken).catch((e: unknown) =>
      console.error('[account] Apple token revoke failed; continuing with deletion:', e)
    );
  } else {
    console.error('[account] no Apple access token; deleting without revoke');
  }
  await deleteAccount();
}

/**
 * 회원탈퇴를 시작한다(확인 다이얼로그 뒤). docs/04-auth-flow.md 「회원탈퇴 처리」·「Apple 계정 연결 끊기」.
 * - Apple 계정이 아니면 바로 서버 탈퇴 → 'deleted'
 * - Apple 계정 + 브라우저: 팝업 재인증 → 토큰 폐기 → 서버 탈퇴 → 'deleted'
 * - Apple 계정 + 인앱 WebView: 표식을 남기고 리다이렉트 재인증을 시작한다 → 'redirecting'
 *   (페이지를 떠난다. 복귀 후 resumeAccountDeletionAfterRedirect 가 이어서 처리)
 * 재인증이 끝나지 않으면 APPLE_REAUTH_INCOMPLETE 를 던지고 탈퇴하지 않는다.
 */
export async function startAccountDeletion(): Promise<'deleted' | 'redirecting'> {
  if (getSignInProvider() !== 'apple') {
    await deleteAccount();
    return 'deleted';
  }

  const uid = getAuth().currentUser?.uid;
  if (!uid) throw new Error('NOT_AUTHENTICATED');

  if (isInAppWebView()) {
    markPendingAccountDeletion(uid);
    try {
      await reauthenticateWithAppleRedirect();
    } catch (e) {
      clearPendingAccountDeletion();
      console.error('[account] failed to start Apple reauth (redirect):', e);
      throw new Error(APPLE_REAUTH_INCOMPLETE);
    }
    return 'redirecting';
  }

  let accessToken: string | null;
  try {
    accessToken = await reauthenticateWithApplePopup();
  } catch (e) {
    console.error('[account] Apple reauth (popup) not completed:', e);
    throw new Error(APPLE_REAUTH_INCOMPLETE);
  }
  await revokeAppleTokenAndDelete(accessToken);
  return 'deleted';
}

/**
 * 리다이렉트 재인증에서 돌아왔을 때 탈퇴를 이어서 처리한다. 앱 시작 시 getRedirectResult 결과
 * (없거나 에러면 null)로 한 번 호출한다.
 * - 'none': 탈퇴 대기 표식이 없다(평소 앱 시작·일반 로그인 복귀) — 아무것도 하지 않는다
 * - 'incomplete': 표식은 있지만 재인증 결과가 맞지 않는다 — 탈퇴하지 않는다
 * - 'deleted': 토큰 폐기 + 서버 탈퇴 완료. 서버 탈퇴가 실패하면 throw
 * onStart 는 실제 탈퇴 처리를 시작하기 직전에 불린다(화면을 가리는 용도).
 */
export async function resumeAccountDeletionAfterRedirect(
  result: UserCredential | null,
  onStart: () => void
): Promise<'none' | 'incomplete' | 'deleted'> {
  const marker = takePendingAccountDeletion();
  if (!marker) return 'none';

  const reauthenticated =
    result !== null &&
    result.operationType === 'reauthenticate' &&
    isPendingAccountDeletionFor(marker, result.user.uid);
  if (!reauthenticated) return 'incomplete';

  onStart();
  await revokeAppleTokenAndDelete(appleAccessTokenFromResult(result));
  return 'deleted';
}
