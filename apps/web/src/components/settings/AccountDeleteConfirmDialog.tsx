'use client';

import { useTranslations } from 'next-intl';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Button,
} from '@uandi/ui';

type AccountDeleteConfirmDialogProps = {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  isPending: boolean;
  /**
   * Apple 계정이면 true. 탈퇴 전에 Apple 로그인을 한 번 더 거친다는 안내를 보여 준다
   * (docs/04-auth-flow.md 「Apple 계정 연결 끊기」).
   */
  requiresAppleReauth?: boolean;
};

export function AccountDeleteConfirmDialog({
  isOpen,
  onConfirm,
  onCancel,
  isPending,
  requiresAppleReauth = false,
}: AccountDeleteConfirmDialogProps) {
  const t = useTranslations('settings.deleteAccount');
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent data-testid="delete-account-dialog">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>
        {requiresAppleReauth && (
          <p
            className="rounded-[10px] bg-muted px-3 py-2 text-sm text-muted-foreground"
            data-testid="delete-account-apple-notice"
          >
            {t('appleReauthNotice')}
          </p>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={onCancel}
            disabled={isPending}
            data-testid="delete-account-cancel"
          >
            {t('cancel')}
          </Button>
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={isPending}
            data-testid="delete-account-confirm"
          >
            {isPending ? t('pending') : t('confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
