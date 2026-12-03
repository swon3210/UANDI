import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AssistantMessage, SavedEntry } from '@/components/cashbook/assistant/assistant-types';
import { shouldHintAttach } from '../attach-hint';

const entry = (id: string): SavedEntry => ({
  id,
  type: 'expense',
  amount: 9000,
  category: '식비',
  description: '김치찌개',
  date: '2026-12-03',
});

const user = (id: string, withFile = false): AssistantMessage => ({
  id,
  role: 'user',
  text: '점심 9000원',
  attachments: withFile ? [{ id: `${id}-file`, kind: 'image', name: 'card.png' }] : [],
});

const saved = (id: string, count: number, hint = false): AssistantMessage => ({
  id,
  role: 'assistant',
  text: '적어 뒀어요.',
  state: 'done',
  mood: 'ok',
  tone: 'default',
  cards: [
    {
      kind: 'savedEntries',
      id: `${id}-card`,
      entries: Array.from({ length: count }, (_, i) => entry(`${id}-${i}`)),
      status: 'saved',
    },
  ],
  ...(hint ? { hint: 'attachStatement' as const } : {}),
});

describe('shouldHintAttach', () => {
  it('바로 저장한 내역이 누적 3건이 되기 전에는 권하지 않는다', () => {
    assert.equal(shouldHintAttach([user('u1')], 1), false);
    assert.equal(shouldHintAttach([user('u1'), saved('a1', 1), user('u2')], 1), false);
  });

  it('누적 3건이 되는 답에서 권한다', () => {
    assert.equal(shouldHintAttach([user('u1'), saved('a1', 1), user('u2')], 2), true);
    assert.equal(shouldHintAttach([user('u1')], 3), true);
  });

  it('이미 권한 대화에서는 다시 권하지 않는다', () => {
    const messages = [user('u1'), saved('a1', 3, true), user('u2')];
    assert.equal(shouldHintAttach(messages, 2), false);
  });

  it('파일을 올린 적이 있는 대화에서는 권하지 않는다', () => {
    assert.equal(shouldHintAttach([user('u1', true)], 3), false);
  });

  it('확인 카드로 간 내역은 세지 않는다', () => {
    const proposal: AssistantMessage = {
      id: 'a1',
      role: 'assistant',
      text: '확인해 주세요.',
      state: 'done',
      mood: 'curious',
      tone: 'default',
      cards: [{ kind: 'entryProposal', id: 'c1', entries: [], fileKind: null, status: 'pending' }],
    };
    assert.equal(shouldHintAttach([user('u1'), proposal, user('u2')], 2), false);
  });
});
