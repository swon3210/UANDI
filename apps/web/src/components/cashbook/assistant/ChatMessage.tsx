'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { FileText, ImageIcon } from 'lucide-react';
import { cn } from '@uandi/ui';
import { MallangAvatar } from './MallangAvatar';
import type { ChatAttachment, MallangMood, ReadingProgress } from './assistant-types';

type UserProps = {
  role: 'user';
  text: string;
  /** 함께 보낸 첨부(이름·종류만) */
  attachments?: ChatAttachment[];
};

type AssistantProps = {
  role: 'assistant';
  text: string;
  mood?: MallangMood;
  /** thinking: 점 세 개 / streaming: 글자 뒤에 커서 / done */
  state?: 'thinking' | 'streaming' | 'done';
  /** refusal: 처리하지 않은 요청 */
  tone?: 'default' | 'refusal';
  /** 첨부를 읽는 중이면 점 세 개 옆에 몇 장을 읽었는지 적는다(thinking일 때만) */
  progress?: ReadingProgress;
  /** 말풍선 아래에 붙는 카드·안내 */
  children?: ReactNode;
};

type ChatMessageProps = UserProps | AssistantProps;

/**
 * 대화의 말풍선 한 개. 사용자는 오른쪽, 말랑이는 왼쪽(아바타 포함).
 * 말랑이 메시지는 children으로 카드를 받아 말풍선 아래에 그린다.
 */
export function ChatMessage(props: ChatMessageProps) {
  const t = useTranslations('cashbook.assistant.message');

  if (props.role === 'user') {
    const attachments = props.attachments ?? [];
    return (
      <div
        data-testid="chat-message"
        data-role="user"
        className="flex flex-col items-end gap-1.5 pl-12"
      >
        {attachments.length > 0 && (
          <ul className="flex flex-wrap justify-end gap-1.5">
            {attachments.map((attachment) => (
              <li
                key={attachment.id}
                data-testid="chat-attachment"
                className="flex max-w-[200px] items-center gap-1.5 rounded-lg border border-border bg-card px-2 py-1 text-xs text-muted-foreground"
              >
                {attachment.kind === 'pdf' ? (
                  <FileText size={14} className="shrink-0" aria-hidden />
                ) : (
                  <ImageIcon size={14} className="shrink-0" aria-hidden />
                )}
                <span className="truncate text-foreground">{attachment.name}</span>
                {attachment.kind === 'pdf' && attachment.pageCount !== undefined && (
                  <span className="shrink-0">{t('pdfPages', { count: attachment.pageCount })}</span>
                )}
              </li>
            ))}
          </ul>
        )}
        {props.text && (
          <p className="max-w-full whitespace-pre-wrap break-words rounded-2xl rounded-tr-md bg-primary px-3.5 py-2.5 text-sm leading-relaxed text-primary-foreground">
            {props.text}
          </p>
        )}
      </div>
    );
  }

  const { text, mood = 'ok', state = 'done', tone = 'default', progress, children } = props;
  const isThinking = state === 'thinking';
  const progressText =
    isThinking && progress && progress.total > 0
      ? progress.done > 0 && progress.total > 1
        ? t(progress.unit === 'page' ? 'readPages' : 'readPhotos', {
            done: Math.min(progress.done, progress.total),
            total: progress.total,
          })
        : t(progress.unit === 'page' ? 'readingPages' : 'readingPhotos', {
            total: progress.total,
          })
      : null;

  return (
    <div
      data-testid="chat-message"
      data-role="assistant"
      data-state={state}
      data-tone={tone}
      className="flex flex-col gap-2"
    >
      <div className="flex items-start gap-2 pr-6">
        <MallangAvatar mood={isThinking ? 'thinking' : mood} className="mt-0.5" />
        {isThinking ? (
          <div
            role="status"
            aria-label={progressText ?? t('thinking')}
            className={cn(
              'inline-flex items-center rounded-2xl rounded-tl-md bg-secondary px-3.5',
              progressText ? 'gap-2.5 py-2.5' : 'py-3.5'
            )}
          >
            <span className="inline-flex items-center gap-1" aria-hidden>
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className="size-1.5 animate-bounce rounded-full bg-muted-foreground/70"
                  style={{ animationDelay: `${dot * 150}ms` }}
                />
              ))}
            </span>
            {progressText && (
              <span
                data-testid="chat-reading-progress"
                className="text-sm leading-relaxed text-secondary-foreground"
              >
                {progressText}
              </span>
            )}
          </div>
        ) : (
          text && (
            <p
              aria-live={state === 'streaming' ? 'off' : 'polite'}
              className={cn(
                'min-w-0 whitespace-pre-wrap break-words rounded-2xl rounded-tl-md px-3.5 py-2.5 text-sm leading-relaxed',
                tone === 'refusal'
                  ? 'border border-border bg-background text-muted-foreground'
                  : 'bg-secondary text-secondary-foreground'
              )}
            >
              {text}
              {state === 'streaming' && (
                <span
                  aria-hidden
                  className="ml-0.5 inline-block h-3.5 w-0.5 translate-y-0.5 animate-pulse bg-current"
                />
              )}
            </p>
          )
        )}
      </div>
      {/* 카드는 아바타 들여쓰기 없이 화면 폭을 다 쓴다(내역 줄이 잘리지 않게) */}
      {children}
    </div>
  );
}
