import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AssistantMessage } from '@/components/cashbook/assistant/assistant-types';
import { guessPendingCard, PENDING_ROWS_MAX } from '../pending-card';

const guess = (message: string, attachmentCount = 0, previous?: AssistantMessage) =>
  guessPendingCard({ message, attachmentCount, previous });

const reply = (mood: 'ok' | 'curious'): AssistantMessage => ({
  id: 'a1',
  role: 'assistant',
  text: mood === 'curious' ? '식비부터 정해 볼까요?' : '적어 뒀어요.',
  state: 'done',
  mood,
  tone: 'default',
  cards: [],
});

describe('guessPendingCard', () => {
  it('금액이 든 말에는 적는 중 카드를 띄운다', () => {
    assert.deepEqual(guess('점심 김치찌개 9000원'), { kind: 'writing', rows: 1 });
    assert.deepEqual(guess('점심 김밥 5천원'), { kind: 'writing', rows: 1 });
    assert.deepEqual(guess('월급 350만원 들어옴'), { kind: 'writing', rows: 1 });
    assert.deepEqual(guess('Lunch $12'), { kind: 'writing', rows: 1 });
  });

  it('여러 건이면 금액이 든 토막 수만큼 줄을 그린다', () => {
    assert.deepEqual(guess('어제 택시 15000원, 오늘 커피 4500원'), { kind: 'writing', rows: 2 });
    assert.deepEqual(guess('택시 15000원\n커피 4500원\n메모만 있는 줄'), {
      kind: 'writing',
      rows: 2,
    });
  });

  it('줄 수는 상한을 넘지 않는다', () => {
    const many = Array.from({ length: 12 }, (_, i) => `항목${i} 1000원`).join('\n');
    assert.deepEqual(guess(many), { kind: 'writing', rows: PENDING_ROWS_MAX });
  });

  it('금액이 없으면 띄우지 않는다', () => {
    assert.equal(guess('커피 샀어'), undefined);
    assert.equal(guess('안녕'), undefined);
    assert.equal(guess('2026년 11월 내역'), undefined);
  });

  it('금액이 있어도 예산·조회·질문으로 보이면 띄우지 않는다', () => {
    assert.equal(guess('식비 예산 60만원으로 해줘'), undefined);
    assert.equal(guess('9000원 넘는 내역 보여줘'), undefined);
    assert.equal(guess('이번 달 5만원 넘게 썼어?'), undefined);
  });

  it('말랑이가 방금 물었으면 금액만 답해도 짐작하지 않는다', () => {
    assert.equal(guess('60만원', 0, reply('curious')), undefined);
    assert.deepEqual(guess('4500원', 0, reply('ok')), { kind: 'writing', rows: 1 });
  });

  it('첨부가 있으면 글과 상관없이 읽는 중 카드', () => {
    assert.deepEqual(guess('', 2), { kind: 'reading' });
    assert.deepEqual(guess('이번 달 내역 보여줘', 1, reply('curious')), { kind: 'reading' });
  });
});
