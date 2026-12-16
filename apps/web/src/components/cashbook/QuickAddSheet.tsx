'use client';

import { useTranslations } from 'next-intl';
import { useAtomValue } from 'jotai';
import dayjs from 'dayjs';
import { overlay } from 'overlay-kit';
import { PencilLine, Sparkles } from 'lucide-react';
import { Button, Sheet, SheetContent, SheetHeader, SheetTitle } from '@uandi/ui';
import { AiBulkPreviewSheet } from '@/components/cashbook/AiBulkPreviewSheet';
import { AiParseInput } from '@/components/cashbook/AiParseInput';
import { EntryForm } from '@/components/cashbook/EntryForm';
import { useAddEntries, useAddEntry, useResolveCategoryHints } from '@/hooks/useCashbook';
import { useCashbookCategories } from '@/hooks/useCashbookCategories';
import { parseEntriesWithSuggestions, toParseCategories } from '@/services/ai';
import { userAtom } from '@/stores/auth.store';

/**
 * 빠른 추가 시트의 내용 — 한 번 입력하면 미리보기에서 확인하고 저장하는, 대화 이전의 추가 흐름이다
 * (입력 → `AiBulkPreviewSheet`). 아래의 버튼으로는 수동 입력 폼(`EntryForm`)을 연다.
 *
 * overlay-kit으로 매번 새로 마운트되므로 훅을 직접 구독해 카테고리·뮤테이션을 최신 상태로 쓴다.
 *
 * `defaultDate`(YYYY-MM-DD)는 달력에서 고른 날짜다(docs/pages/inner/cashbook-calendar.md).
 * 직접 입력 폼의 날짜를 그 날로 채우고, 글로만 적은 내역 중 날짜를 따로 적지 않은 것(= 파서가 오늘로 돌려준 것)을
 * 그 날로 옮긴다. 사진·PDF는 찍힌 날짜가 있으므로 건드리지 않는다.
 */
function QuickAddSheetContent({
  onClose,
  initialText,
  defaultDate,
}: {
  onClose: () => void;
  initialText?: string;
  defaultDate?: string;
}) {
  const t = useTranslations('cashbook.quickAdd');
  const user = useAtomValue(userAtom);
  const coupleId = user?.coupleId ?? null;
  const uid = user?.uid ?? '';

  const { data: categories } = useCashbookCategories(coupleId);
  const resolveCategoryHints = useResolveCategoryHints(coupleId);
  const addMutation = useAddEntry(coupleId, 'history');
  const addManyMutation = useAddEntries(coupleId, 'history');

  // 저장하면 폼과 함께 빠른 추가 시트도 닫는다(남겨 두면 한 번 더 닫아야 한다)
  const openManualForm = () => {
    overlay.open(({ isOpen, close, unmount }) => (
      <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
        <EntryForm
          categories={categories ?? []}
          coupleId={coupleId}
          createdBy={uid}
          prefill={defaultDate ? { date: defaultDate } : undefined}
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
      className="flex max-h-[90vh] flex-col rounded-t-[20px]"
      data-testid="quick-add-sheet"
    >
      <SheetHeader>
        <SheetTitle className="flex items-center gap-2">
          <Sparkles size={16} className="text-primary" aria-hidden />
          {t('title')}
        </SheetTitle>
      </SheetHeader>

      <div className="py-4">
        <AiParseInput
          categories={toParseCategories(categories ?? [])}
          allowReceiptMarks
          parseFn={async (text, parseCategories, images, pdfs, receiptImages) =>
            parseEntriesWithSuggestions(text, parseCategories, images, {
              categoryHints: await resolveCategoryHints(),
              pdfs,
              receiptImages,
            })
          }
          textareaClassName="focus-visible:ring-inset focus-visible:ring-offset-0"
          onEmptySubmit={openManualForm}
          initialText={initialText}
          onParsed={(parsed, inputText, hasAttachments, receipt) => {
            const today = dayjs().format('YYYY-MM-DD');
            const results =
              defaultDate && !hasAttachments
                ? parsed.map((e) => (e.date === today ? { ...e, date: defaultDate } : e))
                : parsed;
            // 파싱이 끝나면 입력 시트를 닫고 결과 확인 시트를 연다
            onClose();
            // 저장하지 않고 닫으면(취소·바깥 탭·뒤로가기) 입력했던 문장을 채운 입력 시트로 돌아간다 —
            // 처음부터 다시 쓰지 않게 한다. 첨부 파일은 되살리지 않는다.
            const outcome = { confirmed: false };
            overlay.open(({ isOpen, close, unmount }) => {
              const finish = () => {
                close();
                setTimeout(unmount, 300);
                if (!outcome.confirmed && inputText.trim()) {
                  openQuickAddSheet({ initialText: inputText, defaultDate });
                }
              };
              return (
                <Sheet open={isOpen} onOpenChange={(open) => !open && finish()}>
                  <AiBulkPreviewSheet
                    initialEntries={results}
                    receipt={receipt}
                    categories={categories ?? []}
                    coupleId={coupleId}
                    createdBy={uid}
                    onConfirm={(confirmed) => {
                      outcome.confirmed = true;
                      addManyMutation.mutate(confirmed);
                    }}
                    onClose={finish}
                  />
                </Sheet>
              );
            });
          }}
        />
        {/* 화살표 아이콘만으로는 수동 폼 경로를 찾기 어려워 글자 버튼을 따로 둔다 */}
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

/** 빠른 추가 시트를 연다(내역 페이지의 + 버튼 — `CashbookFab`, 달력 날짜 패널의 추가 버튼). */
export function openQuickAddSheet(options: { initialText?: string; defaultDate?: string } = {}) {
  overlay.open(({ isOpen, close, unmount }) => {
    const dismiss = () => {
      close();
      setTimeout(unmount, 300);
    };
    return (
      <Sheet open={isOpen} onOpenChange={(open) => !open && dismiss()}>
        <QuickAddSheetContent onClose={dismiss} {...options} />
      </Sheet>
    );
  });
}
