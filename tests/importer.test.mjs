import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseSheet, parseResults, parseScheme, splitName, textToSets } from '../js/importer.js';
import { DEFAULT_EXERCISES } from '../js/defaults.js';

const w = (s) => parseResults(s).tokens.map((t) => [t.w, t.r ?? null]);

test('括弧内は実際の回数', () => {
  assert.deepEqual(w('23,27,32(7),32(6))'), [[23, null], [27, null], [32, 7], [32, 6]]);
});
test('カンマ打ちの小数点（スミス）を結合', () => {
  assert.deepEqual(w('31.4, 51,4,71.4, 71.4'), [[31.4, null], [51.4, null], [71.4, null], [71.4, null]]);
  assert.deepEqual(w('31.4, 43,9(7),43,9(5),36.4'), [[31.4, null], [43.9, 7], [43.9, 5], [36.4, null]]);
});
test('ピリオド区切りを分割', () => {
  assert.deepEqual(w('41,45.50.55'), [[41, null], [45, null], [50, null], [55, null]]);
  assert.deepEqual(w('100(6).100(5),100(4)'), [[100, 6], [100, 5], [100, 4]]);
});
test('括弧内のメモ', () => {
  const r = parseResults('36,41,36,36(6最後まで伸ばし切ることを意識！)');
  assert.equal(r.tokens[3].r, 6);
  assert.match(r.memo, /伸ばし切る/);
});
test('レップ設定', () => {
  assert.deepEqual(parseScheme('4×8').reps, [8, 8, 8, 8]);
  assert.deepEqual(parseScheme('12*4').reps, [12, 12, 12, 12]);
  assert.deepEqual(parseScheme('2*10').reps, [10, 10]);
  assert.equal(parseScheme('15,12,10,8').type, 'ascending');
  assert.equal(parseScheme('ピラミッドセット×ドロップセット✖️２12回ずつ').reps[0], 12);
});
test('種目名からメモを分離', () => {
  assert.deepEqual(splitName('ペックフライ,イス4'), { name: 'ペックフライ', memo: 'イス4' });
  assert.equal(splitName('インクダンベルプレス(スミスマシンのほうが良いかも)').name, 'インクダンベルプレス');
});
test('サンプルシート全体', () => {
  const text = fs.readFileSync(new URL('./fixtures/sample.tsv', import.meta.url), 'utf8');
  const r = parseSheet(text, DEFAULT_EXERCISES);
  const dates = r.sessions.map((s) => s.date);
  assert.ok(dates.includes('2026-10-18'), '2つ目の10/02は10/18と推定');
  assert.ok(dates.includes('2026-11-10'), '2つ目の10/06は11/10と推定');
  assert.ok(!dates.includes('2026-11-13'), '中身のない日は除外');
  const map = Object.fromEntries(r.names.map((n) => [n.name, n.exId]));
  assert.equal(map['シーテッドロウ'], 'ex-low-row');
  assert.equal(map['インクラインスミスベンチプレス'], 'ex-smith-incline');
  const lc = r.sessions.find((s) => s.date === '2026-10-14').entries.find((e) => e.name === 'レッグカール');
  assert.deepEqual(lc.sets.map((s) => s.w), [30, 35, 35]);
});
test('確認画面の入力形式', () => {
  assert.deepEqual(textToSets('60×8, 57.5×7, 55', [8, 8, 8]), [
    { w: 60, r: 8, target: 8 },
    { w: 57.5, r: 7, target: 8 },
    { w: 55, r: null, target: 8 },
  ]);
});

test('設定より多く、前より軽いセットはドロップセット', () => {
  const r = parseSheet('2026/10/01\tベンチプレス\t4×8\t50,50,50,50,40(6),30(8)\n', []);
  const sets = r.sessions[0].entries[0].sets;
  assert.equal(sets.filter((s) => s.drop).length, 2);
  assert.deepEqual(sets[5], { w: 30, r: 8, target: null, drop: true });
  assert.equal(r.sessions[0].entries[0].warnings.length, 0);
  assert.deepEqual(textToSets('D30×8', [8]), [{ w: 30, r: 8, target: null, drop: true }]);
});
