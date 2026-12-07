'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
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
import { Input } from '../../components/input';
import { Textarea } from '../../components/textarea';
import { FeedbackTypeSelector, type FeedbackType } from './FeedbackTypeSelector';

export const FEEDBACK_MIN_CONTENT = 10;
export const FEEDBACK_MAX_CONTENT = 2000;
/** 압축 전 원본 상한. 업로드 전 앱에서 1MB 이하로 압축한다. */
export const FEEDBACK_MAX_SCREENSHOT_BYTES = 20 * 1024 * 1024;
export const FEEDBACK_MAX_SCREENSHOTS = 10;

/** 첨부한 스크린샷 한 장. `url`은 미리보기용 object URL. */
type ScreenshotItem = { id: number; file: File; url: string };

const FEEDBACK_TYPES: readonly string[] = ['bug', 'idea', 'other'];

type FormValues = { type: string; content: string; email: string };

export type FeedbackFormSubmit = {
  type: FeedbackType;
  content: string;
  /** 비우면 null — 답장을 받지 않는다. */
  contactEmail: string | null;
  /** 첨부한 순서대로, 최대 `FEEDBACK_MAX_SCREENSHOTS`장. 없으면 빈 배열. */
  screenshots: File[];
};

export type FeedbackFormProps = {
  /** 연락 이메일 기본값(로그인 이메일). */
  defaultEmail?: string;
  onSubmit: (values: FeedbackFormSubmit) => void | Promise<void>;
  isPending?: boolean;
  /** 스토리·테스트용 초기값. */
  initialValues?: Partial<{ type: FeedbackType; content: string; screenshots: File[] }>;
};

/**
 * 의견 보내기 폼(docs/pages/07-feedback.md). 유형·내용·연락 이메일·스크린샷 최대 10장.
 * 기기·앱 정보 수집과 업로드는 caller(앱)가 onSubmit에서 처리한다.
 */
export function FeedbackForm({
  defaultEmail = '',
  onSubmit,
  isPending,
  initialValues,
}: FeedbackFormProps) {
  const t = useTranslations('ui.feedback');
  // 검증 문구가 로케일을 따르도록 스키마는 t 가 바뀔 때만 다시 만든다
  const formSchema = useMemo(
    () =>
      z.object({
        type: z.string().refine((v) => FEEDBACK_TYPES.includes(v), t('typeRequired')),
        content: z
          .string()
          .trim()
          .min(FEEDBACK_MIN_CONTENT, t('contentTooShort', { min: FEEDBACK_MIN_CONTENT }))
          .max(FEEDBACK_MAX_CONTENT, t('contentTooLong', { max: FEEDBACK_MAX_CONTENT })),
        email: z
          .string()
          .trim()
          .max(254, t('emailInvalid'))
          .refine((v) => v === '' || z.email().safeParse(v).success, t('emailInvalid')),
      }),
    [t]
  );

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      type: initialValues?.type ?? '',
      content: initialValues?.content ?? '',
      email: defaultEmail,
    },
  });

  const nextScreenshotId = useRef(0);
  const toItem = (file: File): ScreenshotItem => ({
    id: nextScreenshotId.current++,
    file,
    url: URL.createObjectURL(file),
  });
  const [screenshots, setScreenshots] = useState<ScreenshotItem[]>(() =>
    (initialValues?.screenshots ?? []).slice(0, FEEDBACK_MAX_SCREENSHOTS).map(toItem)
  );
  const [screenshotError, setScreenshotError] = useState<string | null>(null);
  const inputId = useId();

  // 미리보기 object URL은 브라우저 자원이라, 화면을 떠날 때 남은 것을 해제한다.
  const screenshotsRef = useRef(screenshots);
  screenshotsRef.current = screenshots;
  useEffect(() => {
    return () => {
      for (const item of screenshotsRef.current) URL.revokeObjectURL(item.url);
    };
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length === 0) return;

    // 쓸 수 있는 장만 담고, 걸러진 이유는 하나만(가장 먼저 걸린 것) 알려 준다.
    let error: string | null = null;
    const valid = picked.filter((file) => {
      if (!file.type.startsWith('image/')) {
        error ??= t('imageOnly');
        return false;
      }
      if (file.size > FEEDBACK_MAX_SCREENSHOT_BYTES) {
        error ??= t('imageTooLarge', { max: FEEDBACK_MAX_SCREENSHOT_BYTES / 1024 / 1024 });
        return false;
      }
      return true;
    });
    const room = FEEDBACK_MAX_SCREENSHOTS - screenshots.length;
    if (valid.length > room) error ??= t('screenshotLimit', { max: FEEDBACK_MAX_SCREENSHOTS });

    setScreenshotError(error);
    setScreenshots([...screenshots, ...valid.slice(0, room).map(toItem)]);
  };

  const removeScreenshot = (item: ScreenshotItem) => {
    URL.revokeObjectURL(item.url);
    setScreenshotError(null);
    setScreenshots(screenshots.filter((s) => s.id !== item.id));
  };

  const handleSubmit = form.handleSubmit(async ({ type, content, email }) => {
    await onSubmit({
      type: type as FeedbackType,
      content,
      contactEmail: email === '' ? null : email,
      screenshots: screenshots.map((s) => s.file),
    });
  });

  const pending = form.formState.isSubmitting || !!isPending;
  const selectedType = useWatch({ control: form.control, name: 'type' });

  return (
    <Form {...form}>
      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        <FormField
          control={form.control}
          name="type"
          render={({ field, fieldState }) => (
            <FormItem>
              <FormLabel>{t('typeLabel')}</FormLabel>
              <FormControl>
                <FeedbackTypeSelector
                  value={(field.value || null) as FeedbackType | null}
                  onValueChange={field.onChange}
                  disabled={pending}
                  aria-invalid={!!fieldState.error}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="content"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('contentLabel')}</FormLabel>
              <FormControl>
                <Textarea
                  {...field}
                  data-testid="feedback-content"
                  rows={6}
                  maxLength={FEEDBACK_MAX_CONTENT}
                  disabled={pending}
                  className="resize-none"
                  placeholder={selectedType === 'bug' ? t('bugPlaceholder') : t('placeholder')}
                />
              </FormControl>
              <div className="flex items-start justify-between gap-2 text-xs text-muted-foreground">
                <FormMessage />
                <span className="ml-auto tabular-nums">
                  {field.value.length}/{FEEDBACK_MAX_CONTENT}
                </span>
              </div>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('emailLabel')}</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  data-testid="feedback-email"
                  disabled={pending}
                  placeholder={t('emailPlaceholder')}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-sm font-medium">{t('screenshotLabel')}</p>
            {screenshots.length > 0 ? (
              <span
                data-testid="feedback-screenshot-count"
                className="text-xs tabular-nums text-muted-foreground"
              >
                {screenshots.length}/{FEEDBACK_MAX_SCREENSHOTS}
              </span>
            ) : null}
          </div>
          {screenshots.length > 0 ? (
            <ul className="flex flex-wrap gap-3 pt-1">
              {screenshots.map((item, index) => (
                <li
                  key={item.id}
                  data-testid="feedback-screenshot-preview"
                  className="relative rounded-lg border border-border"
                >
                  <img
                    src={item.url}
                    alt={t('screenshotAlt', { index: index + 1 })}
                    className="h-20 w-20 rounded-lg object-cover"
                  />
                  <button
                    type="button"
                    aria-label={t('screenshotRemove', { index: index + 1 })}
                    data-testid="feedback-screenshot-remove"
                    onClick={() => removeScreenshot(item)}
                    disabled={pending}
                    className="absolute -right-2 -top-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-background shadow-md"
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {screenshots.length < FEEDBACK_MAX_SCREENSHOTS ? (
            <label
              htmlFor={inputId}
              data-testid="feedback-screenshot-add"
              className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-border bg-secondary px-3 py-2 text-sm text-foreground hover:bg-accent"
            >
              <ImagePlus size={16} />
              {t('screenshotAdd')}
            </label>
          ) : null}
          <input
            id={inputId}
            data-testid="feedback-screenshot-input"
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={handleFileChange}
            disabled={pending}
          />
          <p className="text-xs text-muted-foreground">
            {t('screenshotHint', { max: FEEDBACK_MAX_SCREENSHOTS })}
          </p>
          {screenshotError ? <p className="text-xs text-destructive">{screenshotError}</p> : null}
        </div>

        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">{t('deviceInfo')}</p>
          <Button type="submit" className="w-full" data-testid="feedback-submit" disabled={pending}>
            {pending ? t('submitting') : t('submit')}
          </Button>
        </div>
      </form>
    </Form>
  );
}
