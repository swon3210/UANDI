import { useTranslations } from 'next-intl';
import {
  Button,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@uandi/ui';

/** 동의를 받을 때 알려야 하는 항목. 개인정보처리방침 1·3·5조와 내용이 같아야 한다 */
const DETAILS = ['sent', 'notSent', 'purpose', 'recipient', 'retention'] as const;

type AnalyticsConsentSheetProps = {
  onAccept: () => void;
  onDecline: () => void;
  onViewPolicy: () => void;
};

/** 이용 기록을 보내도 되는지 묻는 바텀시트 본문. 열고 닫기는 호출 측(overlay-kit). */
export function AnalyticsConsentSheet({
  onAccept,
  onDecline,
  onViewPolicy,
}: AnalyticsConsentSheetProps) {
  const t = useTranslations('settings.analytics.sheet');

  return (
    <SheetContent
      side="bottom"
      className="flex max-h-[90vh] flex-col rounded-t-[20px]"
      data-testid="analytics-consent-sheet"
      // 어느 한쪽 답이 먼저 강조돼 보이지 않게 자동 포커스를 두지 않는다
      onOpenAutoFocus={(event) => event.preventDefault()}
    >
      <SheetHeader>
        <SheetTitle className="break-keep">{t('title')}</SheetTitle>
        <SheetDescription className="whitespace-pre-line break-keep">
          {t('description')}
        </SheetDescription>
      </SheetHeader>

      <div className="-mx-6 flex-1 overflow-y-auto px-6 py-2">
        <dl className="space-y-3 rounded-xl bg-muted p-4 text-sm">
          {DETAILS.map((key) => (
            <div key={key}>
              <dt className="font-medium">{t(`details.${key}.label`)}</dt>
              <dd className="mt-0.5 break-keep text-muted-foreground">
                {t(`details.${key}.value`)}
              </dd>
            </div>
          ))}
        </dl>
        <Button
          variant="link"
          size="sm"
          className="mt-1 px-0"
          data-testid="analytics-consent-policy"
          onClick={onViewPolicy}
        >
          {t('viewPolicy')}
        </Button>
      </div>

      <SheetFooter className="flex-row gap-2 pt-2 sm:space-x-0">
        <Button
          variant="outline"
          className="flex-1"
          data-testid="analytics-consent-decline"
          onClick={onDecline}
        >
          {t('decline')}
        </Button>
        <Button className="flex-1" data-testid="analytics-consent-accept" onClick={onAccept}>
          {t('accept')}
        </Button>
      </SheetFooter>
    </SheetContent>
  );
}
