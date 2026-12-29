import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isFeatureUsageStarted } from '@/lib/feature-usage-start';

test('기능 이용 이벤트는 2027년 1월 6일 0시(서울)부터 보낸다', () => {
  assert.equal(isFeatureUsageStarted(Date.UTC(2027, 0, 5, 14, 59, 59)), false);
  assert.equal(isFeatureUsageStarted(Date.UTC(2027, 0, 5, 15, 0, 0)), true);
});
