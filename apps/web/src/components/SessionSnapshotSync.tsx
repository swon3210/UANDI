'use client';

import { useEffect } from 'react';
import { useAtomValue } from 'jotai';
import { useQueryClient } from '@tanstack/react-query';
import { clearSnapshot, startSavingSnapshot } from '@/lib/session-snapshot';
import { userAtom, userRestoredAtom } from '@/stores/auth.store';

/**
 * 지금 보는 화면의 데이터를 이 기기에 남겨 다음에 앱을 열 때 먼저 보여 준다(docs/12-session-snapshot.md).
 * 서버에서 확인된 사용자일 때만 저장하고, 로그아웃했거나 커플이 없으면 남은 것을 지운다.
 * 되살리는 쪽은 AuthInit 이다.
 */
export function SessionSnapshotSync(): null {
  const user = useAtomValue(userAtom);
  const isRestored = useAtomValue(userRestoredAtom);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (user === undefined || isRestored) return;
    if (!user?.coupleId) {
      void clearSnapshot();
      return;
    }
    return startSavingSnapshot(queryClient, user);
  }, [user, isRestored, queryClient]);

  return null;
}
