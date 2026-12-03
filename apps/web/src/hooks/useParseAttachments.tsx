'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { overlay } from 'overlay-kit';
import { toast } from 'sonner';
import { Sheet } from '@uandi/ui';
import { PdfPasswordSheet } from '@/components/cashbook/PdfPasswordSheet';
import { MAX_PDF_PAGES_PER_REQUEST } from '@/lib/ai/parse-entries-core';
import { compressAndEncode } from '@/utils/image-compress';
import { renderPdfToImages, PdfPasswordError, PdfTooManyPagesError } from '@/utils/pdf-render';

export type AttachedImage = {
  id: string;
  kind: 'image';
  dataUrl: string;
  name: string;
  /** 압축된 파일 (영속 저장이 필요한 화면용) */
  file: File;
};

export type AttachedPdf = {
  id: string;
  kind: 'pdf';
  name: string;
  /** 페이지별 렌더링 이미지(data URL) */
  pages: string[];
};

export type ParseAttachment = AttachedImage | AttachedPdf;

/** 이미지·PDF 합산 첨부 파일 수 상한 */
export const MAX_ATTACHMENTS = 10;
/** PDF 파일 수 상한 (서버 스키마와 동일) */
export const MAX_PDF_FILES = 3;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
/**
 * 요청 본문 상한(문자 수 ≈ 바이트). Vercel 서버리스 함수의 요청 본문 한도(4.5MB) 아래로 묶는다.
 * 이미지는 1MB 이하로 압축되고 PDF 페이지는 JPEG이라 보통 여유가 있지만, 넘으면 제출 전에 막는다.
 */
export const MAX_PAYLOAD_CHARS = 4_000_000;

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * AI 파싱에 보낼 첨부(이미지·이용내역서 PDF) 목록을 관리한다.
 * 이미지는 압축해 data URL로, PDF는 pdf.js로 페이지별 이미지로 바꾼다(잠긴 PDF면 비밀번호 시트를 띄운다).
 * 상한(첨부 10개, PDF 3개·총 20쪽, 파일당 10MB)을 넘는 파일은 안내하고 받지 않는다.
 * 빠른 추가 입력(`AiParseInput`)과 말랑이 대화 입력창이 함께 쓴다.
 */
export function useParseAttachments() {
  const t = useTranslations('cashbook.aiParse');
  const [attachments, setAttachments] = useState<ParseAttachment[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const images = attachments.filter((a): a is AttachedImage => a.kind === 'image');
  const pdfs = attachments.filter((a): a is AttachedPdf => a.kind === 'pdf');
  const usedPdfPages = pdfs.reduce((sum, p) => sum + p.pages.length, 0);
  const payloadChars =
    images.reduce((sum, img) => sum + img.dataUrl.length, 0) +
    pdfs.reduce((sum, pdf) => sum + pdf.pages.reduce((s, p) => s + p.length, 0), 0);

  /** 잠긴 PDF면 비밀번호 시트를 띄워 맞을 때까지(또는 건너뛸 때까지) 다시 연다. */
  const renderPdfWithPasswordFlow = async (
    file: File,
    maxPages: number
  ): Promise<AttachedPdf | null> => {
    let password: string | undefined;
    let errorMessage: string | undefined;
    for (;;) {
      try {
        const { pages } = await renderPdfToImages(file, { password, maxPages });
        return { id: newId(), kind: 'pdf', name: file.name, pages };
      } catch (err) {
        if (err instanceof PdfPasswordError) {
          errorMessage = err.reason === 'incorrect' ? t('wrongPassword') : undefined;
          const entered = await overlay.openAsync<string | null>(({ isOpen, close, unmount }) => {
            const finish = (value: string | null) => {
              close(value);
              setTimeout(unmount, 300);
            };
            return (
              <Sheet open={isOpen} onOpenChange={(open) => !open && finish(null)}>
                <PdfPasswordSheet
                  fileName={file.name}
                  errorMessage={errorMessage}
                  onSubmit={finish}
                  onCancel={() => finish(null)}
                />
              </Sheet>
            );
          });
          if (entered == null) return null; // 건너뛰기
          password = entered;
          continue;
        }
        if (err instanceof PdfTooManyPagesError) {
          toast.error(
            t('pdfTooManyPages', {
              max: MAX_PDF_PAGES_PER_REQUEST,
              name: file.name,
              pages: err.pageCount,
            })
          );
          return null;
        }
        throw err;
      }
    }
  };

  const addFiles = async (selected: File[]) => {
    if (selected.length === 0) return;

    const remainingSlots = MAX_ATTACHMENTS - attachments.length;
    if (remainingSlots <= 0) {
      toast.error(t('maxAttachments', { max: MAX_ATTACHMENTS }));
      return;
    }

    const accepted = selected.slice(0, remainingSlots);
    if (selected.length > remainingSlots) {
      toast.warning(t('maxAttachmentsPartial', { max: MAX_ATTACHMENTS, added: remainingSlots }));
    }

    const oversized = accepted.filter((f) => f.size > MAX_FILE_SIZE);
    const sized = accepted.filter((f) => f.size <= MAX_FILE_SIZE);
    if (oversized.length > 0) {
      toast.error(t('oversized', { count: oversized.length }));
    }

    const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
    const imageFiles = sized.filter((f) => !isPdf(f));
    let pdfFiles = sized.filter(isPdf);
    const remainingPdfSlots = MAX_PDF_FILES - pdfs.length;
    if (pdfFiles.length > remainingPdfSlots) {
      toast.warning(t('maxPdfs', { max: MAX_PDF_FILES }));
      pdfFiles = pdfFiles.slice(0, Math.max(remainingPdfSlots, 0));
    }

    if (imageFiles.length === 0 && pdfFiles.length === 0) return;

    setIsProcessing(true);
    try {
      const encodedImages = await Promise.all(
        imageFiles.map(async (file): Promise<AttachedImage> => {
          const { dataUrl, file: compressed } = await compressAndEncode(file);
          return { id: newId(), kind: 'image', dataUrl, name: file.name, file: compressed };
        })
      );
      // PDF는 비밀번호 시트가 겹치지 않도록 한 파일씩 순서대로 처리한다.
      const renderedPdfs: AttachedPdf[] = [];
      let pageBudget = MAX_PDF_PAGES_PER_REQUEST - usedPdfPages;
      for (const file of pdfFiles) {
        const rendered = await renderPdfWithPasswordFlow(file, pageBudget);
        if (rendered) {
          renderedPdfs.push(rendered);
          pageBudget -= rendered.pages.length;
        }
      }
      setAttachments((prev) => [...prev, ...encodedImages, ...renderedPdfs]);
    } catch (err) {
      console.error('[useParseAttachments] processing attachments failed:', err);
      toast.error(t('attachFailed'));
    } finally {
      setIsProcessing(false);
    }
  };

  const remove = (id: string) => setAttachments((prev) => prev.filter((a) => a.id !== id));
  const clear = () => setAttachments([]);

  return {
    attachments,
    images,
    pdfs,
    /** 파일을 압축·렌더링하는 중 */
    isProcessing,
    /** 더 붙일 수 없다 */
    isFull: attachments.length >= MAX_ATTACHMENTS,
    /** 지금 첨부를 보냈을 때의 요청 크기(문자 수) */
    payloadChars,
    addFiles,
    remove,
    clear,
  };
}
