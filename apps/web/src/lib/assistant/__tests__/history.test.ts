import { test } from 'node:test';
import assert from 'node:assert/strict';
import type {
  AssistantMessage,
  AssistantReplyMessage,
} from '@/components/cashbook/assistant/assistant-types';
import { messagesBeforeTurn, toAssistantHistory } from '../history';

const user = (id: string, text: string): AssistantMessage => ({
  id,
  role: 'user',
  text,
  attachments: [],
});

const reply = (
  id: string,
  text: string,
  state: AssistantReplyMessage['state'] = 'done'
): AssistantMessage => ({
  id,
  role: 'assistant',
  text,
  state,
  mood: 'ok',
  tone: 'default',
  cards: [],
});

test('messagesBeforeTurn: 답이 받은 사용자 말보다 앞선 대화만 돌려준다', () => {
  const messages = [
    user('u1', '점심 9000원'),
    reply('a1', '적어 뒀어요'),
    user('u2', '커피 4500원'),
    reply('a2', '', 'thinking'),
  ];
  assert.deepEqual(
    messagesBeforeTurn(messages, 'a2').map((m) => m.id),
    ['u1', 'a1']
  );
});

test('messagesBeforeTurn: 이어서 보낸 말은 앞 턴의 지난 대화에 들어가지 않는다', () => {
  // 답을 기다리지 않고 두 번 보낸 상태
  const messages = [
    user('u1', '점심 9000원'),
    reply('a1', '', 'thinking'),
    user('u2', '커피 4500원'),
    reply('a2', '', 'thinking'),
  ];
  assert.deepEqual(messagesBeforeTurn(messages, 'a1'), []);
  // 뒤 턴의 차례가 오면 앞 턴의 답이 끝나 있어 지난 대화로 쓰인다
  const later = messages.map((m) =>
    m.id === 'a1' ? ({ ...m, text: '적어 뒀어요', state: 'done' } as AssistantMessage) : m
  );
  assert.deepEqual(toAssistantHistory(messagesBeforeTurn(later, 'a2')), [
    { role: 'user', text: '점심 9000원' },
    { role: 'assistant', text: '적어 뒀어요' },
  ]);
});

test('messagesBeforeTurn: 사용자 말 없이 붙은 답이면 그 답 앞까지', () => {
  const messages = [
    user('u1', '식비 예산 60만원'),
    reply('a1', '정했어요'),
    reply('a2', '다음은 교통비예요'),
  ];
  assert.deepEqual(
    messagesBeforeTurn(messages, 'a2').map((m) => m.id),
    ['u1', 'a1']
  );
});

test('messagesBeforeTurn: 모르는 답이면 대화 전체', () => {
  const messages = [user('u1', '안녕'), reply('a1', '안녕하세요')];
  assert.equal(messagesBeforeTurn(messages, 'none'), messages);
});

test('toAssistantHistory: 올리는 방법 안내를 보여 준 답에는 이미 보여 줬다는 메모가 붙는다', () => {
  const shown: AssistantMessage = {
    ...(reply('a1', '세 가지 방법으로 넘겨줄 수 있어요.') as AssistantReplyMessage),
    hint: 'attachGuide',
  };
  const [, answer] = toAssistantHistory([user('u1', '내역은 어떻게 올려?'), shown]);
  assert.match(answer.text, /^세 가지 방법으로 넘겨줄 수 있어요\.\n\[앱이 내역 올리는 방법/);
  assert.match(answer.text, /이미 보여 줌/);
});

test('toAssistantHistory: 안내가 붙지 않은 답에는 메모가 없다', () => {
  const [, answer] = toAssistantHistory([user('u1', '안녕'), reply('a1', '안녕하세요')]);
  assert.equal(answer.text, '안녕하세요');
});
