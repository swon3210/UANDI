'use client';

import { overlay } from 'overlay-kit';

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@uandi/ui';

type ConfirmDialogOptions = {
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
};

/**
 * 되돌릴 수 없는 동작(삭제 등) 전에 한 번 더 묻는 확인 다이얼로그.
 * 확인하면 true, 취소·바깥 탭·뒤로가기로 닫으면 false 로 resolve 된다.
 * 문구는 호출부가 번역해서 넘긴다.
 */
export function openConfirmDialog({
  title,
  description,
  cancelLabel,
  confirmLabel,
}: ConfirmDialogOptions): Promise<boolean> {
  return overlay.openAsync<boolean>(({ isOpen, close, unmount }) => {
    const finish = (result: boolean) => {
      close(result);
      setTimeout(unmount, 300);
    };
    return (
      <Dialog open={isOpen} onOpenChange={(open) => !open && finish(false)}>
        <DialogContent data-testid="confirm-dialog">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" data-testid="confirm-cancel" onClick={() => finish(false)}>
              {cancelLabel}
            </Button>
            <Button variant="destructive" data-testid="confirm-accept" onClick={() => finish(true)}>
              {confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  });
}
