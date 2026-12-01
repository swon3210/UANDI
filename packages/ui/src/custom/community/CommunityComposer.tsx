'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslations } from 'use-intl';
import { ImagePlus, X } from 'lucide-react';
import { Button } from '../../components/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '../../components/form';
import { SheetContent, SheetDescription, SheetHeader, SheetTitle } from '../../components/sheet';
import { Textarea } from '../../components/textarea';

export const COMMUNITY_COMPOSER_MAX_BODY = 1000;
export const COMMUNITY_COMPOSER_MAX_IMAGE_BYTES = 5 * 1024 * 1024;

type FormValues = { body: string };

export type CommunityComposerSubmit = {
  body: string;
  /** 새로 첨부/교체한 이미지. 없으면 null. */
  imageFile: File | null;
  /** 편집 모드에서 기존 이미지를 제거했는지(새 파일 없이). create 모드에선 항상 false. */
  imageRemoved: boolean;
};

export type CommunityComposerProps = {
  onSubmit: (values: CommunityComposerSubmit) => void | Promise<void>;
  isPending?: boolean;
  /** 'create'(기본)는 글쓰기, 'edit'는 기존 글 수정. */
  mode?: 'create' | 'edit';
  /** 편집 모드 초기값. */
  initialBody?: string;
  initialImageUrl?: string | null;
};

export function CommunityComposer({
  onSubmit,
  isPending,
  mode = 'create',
  initialBody = '',
  initialImageUrl = null,
}: CommunityComposerProps) {
  const isEdit = mode === 'edit';
  const t = useTranslations('ui.community.composer');

  const formSchema = useMemo(
    () =>
      z.object({
        body: z
          .string()
          .min(1, t('bodyRequired'))
          .max(COMMUNITY_COMPOSER_MAX_BODY, t('bodyTooLong', { max: COMMUNITY_COMPOSER_MAX_BODY })),
      }),
    [t]
  );

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { body: initialBody },
    mode: 'onChange',
  });

  const [imageFile, setImageFile] = useState<File | null>(null);
  // 편집 모드에서 화면에 유지되는 기존 이미지 URL. 제거하면 null.
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(initialImageUrl);
  const [imageError, setImageError] = useState<string | null>(null);
  const imageInputId = useId();

  const newImagePreview = useMemo(
    () => (imageFile ? URL.createObjectURL(imageFile) : null),
    [imageFile]
  );

  useEffect(() => {
    return () => {
      if (newImagePreview) URL.revokeObjectURL(newImagePreview);
    };
  }, [newImagePreview]);

  // 새로 첨부한 파일 우선, 없으면 기존 이미지를 미리보기로 노출
  const previewUrl = newImagePreview ?? existingImageUrl;

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImageError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setImageFile(null);
      return;
    }
    if (!file.type.startsWith('image/')) {
      setImageError(t('imageOnly'));
      e.target.value = '';
      return;
    }
    if (file.size > COMMUNITY_COMPOSER_MAX_IMAGE_BYTES) {
      setImageError(t('imageTooLarge'));
      e.target.value = '';
      return;
    }
    setImageFile(file);
  };

  const handleRemoveImage = () => {
    if (imageFile) {
      // 새로 첨부한 파일만 취소 — 기존 이미지는 남는다
      setImageFile(null);
    } else {
      // 기존 이미지 제거
      setExistingImageUrl(null);
    }
    setImageError(null);
  };

  const handleSubmit = form.handleSubmit(async ({ body }) => {
    const imageRemoved = !!initialImageUrl && !imageFile && existingImageUrl === null;
    await onSubmit({ body, imageFile, imageRemoved });
  });

  return (
    <SheetContent
      side="bottom"
      data-testid="community-composer"
      className="rounded-t-[20px] max-h-[90vh]"
    >
      <SheetHeader>
        <SheetTitle>{isEdit ? t('editTitle') : t('createTitle')}</SheetTitle>
        <SheetDescription className="sr-only">
          {isEdit ? t('editDescription') : t('createDescription')}
        </SheetDescription>
      </SheetHeader>

      <Form {...form}>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <FormField
            control={form.control}
            name="body"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="sr-only">{t('bodyLabel')}</FormLabel>
                <FormControl>
                  <Textarea
                    {...field}
                    data-testid="composer-body"
                    placeholder={t('placeholder')}
                    rows={6}
                    maxLength={COMMUNITY_COMPOSER_MAX_BODY}
                    className="resize-none"
                  />
                </FormControl>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <FormMessage />
                  <span className="tabular-nums">
                    {field.value.length}/{COMMUNITY_COMPOSER_MAX_BODY}
                  </span>
                </div>
              </FormItem>
            )}
          />

          {previewUrl ? (
            <div
              data-testid="composer-image-preview"
              className="relative inline-block rounded-lg border border-border"
            >
              <img src={previewUrl} alt="" className="h-24 w-24 rounded-lg object-cover" />
              <button
                type="button"
                aria-label={t('removeImage')}
                onClick={handleRemoveImage}
                className="absolute -right-2 -top-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-background shadow-md"
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <label
              htmlFor={imageInputId}
              className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-border bg-secondary px-3 py-2 text-sm text-foreground hover:bg-accent"
            >
              <ImagePlus size={16} />
              {t('addImage')}
            </label>
          )}
          <input
            id={imageInputId}
            data-testid="composer-image-input"
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={handleImageChange}
          />
          {imageError ? <p className="text-xs text-destructive">{imageError}</p> : null}

          <Button
            type="submit"
            className="w-full"
            disabled={!form.formState.isValid || form.formState.isSubmitting || !!isPending}
          >
            {form.formState.isSubmitting || isPending
              ? isEdit
                ? t('updating')
                : t('submitting')
              : isEdit
                ? t('update')
                : t('submit')}
          </Button>
        </form>
      </Form>
    </SheetContent>
  );
}
