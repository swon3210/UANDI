import {
  ref,
  uploadBytes,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import { getStorage } from '@/lib/firebase/config';

type UploadOptions = {
  coupleId: string;
  photoId: string;
  file: File;
  onProgress?: (percent: number) => void;
};

export async function uploadPhotoFile({
  coupleId,
  photoId,
  file,
  onProgress,
}: UploadOptions): Promise<string> {
  const ext = file.name.split('.').pop() ?? 'jpg';
  const storagePath = `couples/${coupleId}/photos/${photoId}/original.${ext}`;
  const storageRef = ref(getStorage(), storagePath);

  return new Promise((resolve, reject) => {
    const uploadTask = uploadBytesResumable(storageRef, file);

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const percent = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
        onProgress?.(percent);
      },
      reject,
      async () => {
        const url = await getDownloadURL(uploadTask.snapshot.ref);
        resolve(url);
      }
    );
  });
}

// ── 가계부 배경 이미지 ──

type BackgroundUploadOptions = {
  userId: string;
  file: File;
  onProgress?: (percent: number) => void;
};

export async function uploadCashbookBackground({
  userId,
  file,
  onProgress,
}: BackgroundUploadOptions): Promise<string> {
  const ext = file.name.split('.').pop() ?? 'jpg';
  const storagePath = `users/${userId}/inner/cashbook/background.${ext}`;
  const storageRef = ref(getStorage(), storagePath);

  return new Promise((resolve, reject) => {
    const uploadTask = uploadBytesResumable(storageRef, file);

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const percent = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
        onProgress?.(percent);
      },
      reject,
      async () => {
        const url = await getDownloadURL(uploadTask.snapshot.ref);
        resolve(url);
      }
    );
  });
}

export async function deleteCashbookBackground(userId: string, storageUrl?: string) {
  let ext = 'jpg';
  if (storageUrl) {
    const match = storageUrl.match(/background\.(\w+)/);
    if (match) ext = match[1];
  }
  const storagePath = `users/${userId}/inner/cashbook/background.${ext}`;
  const storageRef = ref(getStorage(), storagePath);
  await deleteObject(storageRef);
}

// ── 사진 ──

export async function deletePhotoFile(coupleId: string, photoId: string, storageUrl?: string) {
  // storageUrl에서 확장자 파싱 (예: original.png → png)
  let ext = 'jpg';
  if (storageUrl) {
    const match = storageUrl.match(/original\.(\w+)/);
    if (match) ext = match[1];
  }
  const storagePath = `couples/${coupleId}/photos/${photoId}/original.${ext}`;
  const storageRef = ref(getStorage(), storagePath);
  await deleteObject(storageRef);
}

// ── 커뮤니티 유저 글 이미지 ──

type CommunityImageUploadOptions = {
  uid: string;
  postId: string;
  file: File;
};

export async function uploadCommunityImage({
  uid,
  postId,
  file,
}: CommunityImageUploadOptions): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? 'jpg';
  const storagePath = `communityImages/${uid}/${postId}.${ext}`;
  const storageRef = ref(getStorage(), storagePath);
  const result = await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(result.ref);
}

export async function deleteCommunityImage({
  uid,
  postId,
  storageUrl,
}: {
  uid: string;
  postId: string;
  storageUrl?: string | null;
}) {
  if (!storageUrl) return;
  // storageUrl에서 확장자 파싱 (예: {postId}.png → png)
  const match = storageUrl.match(new RegExp(`${postId}\\.(\\w+)`));
  const ext = match ? match[1] : 'jpg';
  const storagePath = `communityImages/${uid}/${postId}.${ext}`;
  await deleteObject(ref(getStorage(), storagePath));
}

// ── 의견 보내기 스크린샷 (docs/pages/07-feedback.md) ──

/**
 * 스크린샷 한 장을 올리고 Storage 경로를 돌려준다. 규칙상 읽기가 막혀 있어 다운로드 URL은 받지 않는다.
 * `seq`는 한 피드백 안에서 겹치지 않는 번호 — 규칙상 덮어쓰기가 막혀 있어 경로가 겹치면 안 된다.
 */
export async function uploadFeedbackScreenshot({
  uid,
  feedbackId,
  seq,
  file,
}: {
  uid: string;
  feedbackId: string;
  seq: number;
  file: File;
}): Promise<string> {
  const ext = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
  const storagePath = `feedback/${uid}/${feedbackId}-${seq}.${ext}`;
  await uploadBytes(ref(getStorage(), storagePath), file, { contentType: file.type });
  return storagePath;
}

// ── 프로필 사진 (아바타) ──

type ProfilePhotoUploadOptions = {
  uid: string;
  file: File;
  onProgress?: (percent: number) => void;
};

// 확장자 없는 고정 경로에 contentType과 함께 저장한다. 매번 같은 객체를 덮어써서
// 이전 파일이 남지 않고(오펀 없음), 덮어쓸 때마다 다운로드 토큰이 새로 발급돼
// getDownloadURL이 캐시되지 않은 최신 URL을 돌려준다.
const profilePhotoPath = (uid: string) => `users/${uid}/profile/avatar`;

export async function uploadProfilePhoto({
  uid,
  file,
  onProgress,
}: ProfilePhotoUploadOptions): Promise<string> {
  const storageRef = ref(getStorage(), profilePhotoPath(uid));

  return new Promise((resolve, reject) => {
    const uploadTask = uploadBytesResumable(storageRef, file, { contentType: file.type });

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const percent = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
        onProgress?.(percent);
      },
      reject,
      async () => {
        const url = await getDownloadURL(uploadTask.snapshot.ref);
        resolve(url);
      }
    );
  });
}

// 우리 Storage의 아바타를 삭제한다. 사진이 외부 URL(예: 구글 OAuth 프로필)이거나
// 이미 없을 수 있으므로 실패는 조용히 무시한다.
export async function deleteProfilePhoto(uid: string) {
  try {
    await deleteObject(ref(getStorage(), profilePhotoPath(uid)));
  } catch {
    // 삭제할 객체가 없으면 무시
  }
}
