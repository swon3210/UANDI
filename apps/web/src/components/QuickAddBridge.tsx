'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { useAtomValue } from 'jotai';
import { overlay } from 'overlay-kit';
import { toast } from 'sonner';
import { PencilLine, Sparkles } from 'lucide-react';
import { Button, Sheet, SheetContent, SheetHeader, SheetTitle } from '@uandi/ui';
import { userAtom } from '@/stores/auth.store';
import { useCashbookCategories } from '@/hooks/useCashbookCategories';
import { useAddEntry, useAddEntries, useResolveCategoryHints } from '@/hooks/useCashbook';
import { AiParseInput } from '@/components/cashbook/AiParseInput';
import { AiBulkPreviewSheet } from '@/components/cashbook/AiBulkPreviewSheet';
import { EntryForm } from '@/components/cashbook/EntryForm';
import { parseEntriesFromText } from '@/services/ai';
import type { CashbookEntryType } from '@/types';

/**
 * 빠른 추가 시트 내용. overlay-kit으로 매번 새로 마운트되므로 훅을 직접 구독해
 * 카테고리/뮤테이션을 최신 상태로 사용한다(이벤트 핸들러의 stale closure 회피).
 * history 페이지의 AI 추가 흐름(AiParseInput → AiBulkPreviewSheet)을 그대로 재사용한다.
 */
function QuickAddSheetContent({
  onClose,
  onDismiss,
}: {
  onClose: () => void;
  onDismiss: () => void;
}) {
  // 백버튼/백드롭/직접 닫기 등 어떤 경로로 닫히든, 시트가 언마운트될 때 재-오픈 가드를 해제한다.
  // Radix는 controlled open prop이 외부에서 바뀔 때 onOpenChange를 호출하지 않아,
  // 안드로이드 백버튼 닫기(overlay.close) 경로에서는 onOpenChange 기반 리셋이 동작하지 않는다.
  useEffect(() => onDismiss, [onDismiss]);

  const t = useTranslations('cashbook.quickAdd');
  const user = useAtomValue(userAtom);
  const coupleId = user?.coupleId ?? null;
  const uid = user?.uid ?? '';

  const { data: categories } = useCashbookCategories(coupleId);
  const resolveCategoryHints = useResolveCategoryHints(coupleId);
  const addMutation = useAddEntry(coupleId, 'quick_add');
  const addManyMutation = useAddEntries(coupleId, 'quick_add');

  // 빈 입력으로 제출하면 직접 입력 폼을 연다(history 페이지와 동일한 UX).
  // 저장하면 폼과 함께 빠른 추가 시트도 닫는다(남겨 두면 한 번 더 닫아야 했다 — 2026-11 걷기 6구간).
  const openManualForm = () => {
    overlay.open(({ isOpen, close, unmount }) => (
      <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
        <EntryForm
          categories={categories ?? []}
          coupleId={coupleId}
          createdBy={uid}
          onSubmit={(data) => {
            addMutation.mutate(data);
            onClose();
          }}
          onClose={() => {
            close();
            setTimeout(unmount, 300);
          }}
        />
      </Sheet>
    ));
  };

  return (
    <SheetContent
      side="bottom"
      className="rounded-t-[20px] max-h-[90vh] flex flex-col"
      data-testid="quick-add-sheet"
    >
      <SheetHeader>
        <SheetTitle className="flex items-center gap-2">
          <Sparkles size={16} className="text-primary" />
          {t('title')}
        </SheetTitle>
      </SheetHeader>

      <div className="py-4">
        <AiParseInput
          categories={(categories ?? []).map((c) => c.name)}
          parseFn={async (text, categoryNames, images, pdfs) =>
            parseEntriesFromText(text, categoryNames, images, {
              categoryHints: await resolveCategoryHints(),
              pdfs,
            })
          }
          textareaClassName="focus-visible:ring-inset focus-visible:ring-offset-0"
          onEmptySubmit={openManualForm}
          onParsed={(results) => {
            // 파싱이 끝나면 입력 시트를 닫고 결과 확인 시트를 연다.
            onClose();
            const initialEntries = results.map((r) => ({
              type: r.type as CashbookEntryType,
              amount: r.amount,
              category: r.category,
              description: r.description,
              date: r.date,
              confidence: r.confidence,
            }));
            overlay.open(({ isOpen, close, unmount }) => (
              <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
                <AiBulkPreviewSheet
                  initialEntries={initialEntries}
                  categories={categories ?? []}
                  coupleId={coupleId}
                  createdBy={uid}
                  onConfirm={(confirmed) => addManyMutation.mutate(confirmed)}
                  onClose={() => {
                    close();
                    setTimeout(unmount, 300);
                  }}
                />
              </Sheet>
            ));
          }}
        />
        {/* 화살표 아이콘만으로는 수동 폼 경로를 못 찾는다(2026-11 걷기) → 텍스트 버튼을 따로 둔다 */}
        <div className="mt-2 flex justify-center">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 text-muted-foreground"
            onClick={openManualForm}
            data-testid="quick-add-manual"
          >
            <PencilLine size={14} aria-hidden />
            {t('manualEntry')}
          </Button>
        </div>
      </div>
    </SheetContent>
  );
}

/**
 * WebView를 감싼 모바일 native FAB이 window.dispatchEvent(new Event('uandi:quick-add'))를
 * 주입하면, 현재 어느 페이지에 있든 가계부 빠른 추가 시트를 오버레이로 띄운다.
 * native bridge(__UANDI_NATIVE__)와 동일하게 인증된 웹 컨텍스트에서 기존 로직을 재사용한다.
 */
export function QuickAddBridge(): null {
  const t = useTranslations('cashbook.quickAdd');
  const user = useAtomValue(userAtom);
  const coupleId = user?.coupleId ?? null;
  const openRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handler = () => {
      if (!coupleId) {
        toast.info(t('signInFirst'));
        return;
      }
      if (openRef.current) return;
      openRef.current = true;

      // 시트가 언마운트되면(닫힘 경로 무관) 가드를 해제한다. handler 1회 호출당 한 번만
      // 생성되므로 오버레이 재렌더에도 참조가 안정적이라 cleanup effect가 언마운트 시 1회만 탄다.
      const releaseGuard = () => {
        openRef.current = false;
      };

      overlay.open(({ isOpen, close, unmount }) => (
        <Sheet
          open={isOpen}
          onOpenChange={(open) => {
            if (!open) {
              close();
              setTimeout(unmount, 300);
            }
          }}
        >
          <QuickAddSheetContent
            onDismiss={releaseGuard}
            onClose={() => {
              close();
              setTimeout(unmount, 300);
            }}
          />
        </Sheet>
      ));
    };

    window.addEventListener('uandi:quick-add', handler);
    return () => window.removeEventListener('uandi:quick-add', handler);
  }, [coupleId, t]);

  return null;
}
