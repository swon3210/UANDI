'use client';

import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '../../components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/dialog';
import { Label } from '../../components/label';
import { RadioGroup, RadioGroupItem } from '../../components/radio-group';

export type ReportReason = 'spam' | 'inappropriate' | 'copyright' | 'other';

const REPORT_REASONS: ReportReason[] = ['spam', 'inappropriate', 'copyright', 'other'];

export type ReportDialogProps = {
  isOpen: boolean;
  onSubmit: (reason: ReportReason) => void;
  onCancel: () => void;
  isPending?: boolean;
  defaultReason?: ReportReason;
};

export function ReportDialog({
  isOpen,
  onSubmit,
  onCancel,
  isPending,
  defaultReason = 'inappropriate',
}: ReportDialogProps) {
  const t = useTranslations('ui.community.report');
  const [reason, setReason] = useState<ReportReason>(defaultReason);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent data-testid="community-report-dialog">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>
        <RadioGroup
          value={reason}
          onValueChange={(v) => setReason(v as ReportReason)}
          className="space-y-2 py-2"
        >
          {REPORT_REASONS.map((r) => (
            <div key={r} className="flex items-center gap-2">
              <RadioGroupItem id={`report-reason-${r}`} value={r} aria-label={t(`reasons.${r}`)} />
              <Label htmlFor={`report-reason-${r}`} className="cursor-pointer">
                {t(`reasons.${r}`)}
              </Label>
            </div>
          ))}
        </RadioGroup>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={isPending}>
            {t('cancel')}
          </Button>
          <Button variant="destructive" onClick={() => onSubmit(reason)} disabled={isPending}>
            {isPending ? t('submitting') : t('submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
