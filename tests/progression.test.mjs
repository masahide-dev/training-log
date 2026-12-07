import test from 'node:test';
import assert from 'node:assert/strict';
import { suggest, topSet } from '../js/progression.js';

const bench = { equip: 'barbell', inc: 2.5 };
const sets = (arr, t) => arr.map(([w, r]) => ({ w, r, target: t }));

test('全セット達成で重量アップ', () => {
  const s = suggest(bench, { sets: sets([[50, 8], [50, 8], [50, 8], [50, 8]], 8) }, [8, 8, 8, 8]);
  assert.deepEqual(s.weights, [52.5, 52.5, 52.5, 52.5]);
  assert.equal(s.tone, 'up');
});
test('未達なら同じ重量', () => {
  const s = suggest(bench, { sets: sets([[50, 8], [50, 6], [50, 6], [45, 8]], 8) }, [8, 8, 8, 8]);
  assert.deepEqual(s.weights, [50, 50, 50, 45]);
  assert.equal(s.tone, 'keep');
});
test('アセンディングはセットごと', () => {
  const s = suggest(bench, { sets: [{ w: 20, r: 15, target: 15 }, { w: 30, r: 12, target: 12 }, { w: 40, r: 7, target: 10 }, { w: 45, r: 8, target: 8 }] }, [15, 12, 10, 8], 'ascending');
  assert.deepEqual(s.weights, [22.5, 32.5, 40, 47.5]);
});
test('アシスト懸垂は軽くするのが成長', () => {
  const s = suggest({ equip: 'assist', inc: 5 }, { sets: sets([[30, 10], [30, 10]], 10) }, [10, 10]);
  assert.deepEqual(s.weights, [25, 25]);
  assert.deepEqual(topSet({ sets: sets([[30, 10], [25, 8]], 10) }, 'assist'), { w: 25, r: 8 });
});
test('初回は提案なし', () => {
  assert.equal(suggest(bench, null, [8, 8]).tone, 'new');
});

test('ドロップセットは提案の判定に使わない', () => {
  const prev = { sets: [...sets([[50, 8], [50, 8], [50, 8], [50, 8]], 8), { w: 35, r: 5, target: null, drop: true }] };
  assert.deepEqual(suggest(bench, prev, [8, 8, 8, 8]).weights, [52.5, 52.5, 52.5, 52.5]);
});
