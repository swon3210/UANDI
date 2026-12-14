import assert from 'node:assert/strict';
import { test } from 'node:test';

import { zodTextFormat } from 'openai/helpers/zod';

import { parseOutputSchema } from '../parse-entries-core';
import { receiptOutputSchema } from '../parse-receipt-core';

// 모델 출력 스키마는 strict 모드라 optional 필드를 둘 수 없다(변환 단계에서 예외가 난다).
// 서버가 붙이는 필드를 내역 스키마에 추가하고 모델 출력에서 빼는 것을 잊으면
// 실제 모델 호출이 전부 실패하는데, 목 응답으로 도는 E2E에서는 드러나지 않는다.
test('내역 읽기 출력 스키마는 strict 형식으로 변환된다', () => {
  assert.doesNotThrow(() => zodTextFormat(parseOutputSchema, 'parse_entries'));
});

test('영수증 읽기 출력 스키마는 strict 형식으로 변환된다', () => {
  assert.doesNotThrow(() => zodTextFormat(receiptOutputSchema, 'parse_receipt'));
});
