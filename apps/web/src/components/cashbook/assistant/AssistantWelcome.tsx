'use client';

import { useTranslations } from 'next-intl';
import { CalendarDays, Camera, Paperclip, PencilLine, PiggyBank } from 'lucide-react';
import { Button } from '@uandi/ui';
import { MallangAvatar } from './MallangAvatar';
import { SuggestionChips, type SuggestionChip } from './SuggestionChips';
import type { SuggestionKey } from './assistant-types';

type AssistantWelcomeProps = {
  onSelectSuggestion: (key: SuggestionKey) => void;
  disabled?: boolean;
};

/** 대화가 비어 있을 때의 첫 화면: 말랑이 인사 + 제안 칩. */
export function AssistantWelcome({ onSelectSuggestion, disabled = false }: AssistantWelcomeProps) {
  const t = useTranslations('cashbook.assistant');
  const chips: SuggestionChip<Exclude<SuggestionKey, 'howToAttach'>>[] = [
    { key: 'addEntry', label: t('suggestions.addEntry'), icon: <PencilLine aria-hidden /> },
    { key: 'attachPhoto', label: t('suggestions.attachPhoto'), icon: <Camera aria-hidden /> },
    { key: 'attachFile', label: t('suggestions.attachFile'), icon: <Paperclip aria-hidden /> },
    {
      key: 'viewThisMonth',
      label: t('suggestions.viewThisMonth'),
      icon: <CalendarDays aria-hidden />,
    },
    { key: 'setBudget', label: t('suggestions.setBudget'), icon: <PiggyBank aria-hidden /> },
  ];

  return (
    <section data-testid="assistant-welcome" className="flex flex-col items-center gap-4 py-6">
      <MallangAvatar mood="hello" size={88} />
      <div className="space-y-1.5 text-center break-keep">
        <h2 className="text-base font-semibold text-foreground">{t('welcome.greeting')}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('welcome.sub')}</p>
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-auto p-0 text-sm"
          disabled={disabled}
          onClick={() => onSelectSuggestion('howToAttach')}
          data-testid="assistant-suggestion-howToAttach"
        >
          {t('welcome.howToAttach')}
        </Button>
      </div>
      <SuggestionChips
        chips={chips}
        onSelect={onSelectSuggestion}
        label={t('suggestions.label')}
        disabled={disabled}
        className="justify-center"
      />
    </section>
  );
}
