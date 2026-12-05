// 部位・器具の定義と、初期メニュー（ユーザーの5日ローテーション）

export const PARTS = {
  chest: { label: '胸', color: '#f2706b' },
  shoulder: { label: '肩', color: '#f5a524' },
  back: { label: '背中', color: '#38b6f0' },
  biceps: { label: '二頭', color: '#a78bfa' },
  triceps: { label: '三頭', color: '#ec6fcf' },
  legs: { label: '脚', color: '#4ade80' },
  abs: { label: '腹', color: '#e5d34a' },
};

// inc = 提案時の1段階の重量（kg）。種目ごとに設定画面で変更可
export const EQUIP = {
  barbell: { label: 'バーベル', inc: 2.5 },
  smith: { label: 'スミス', inc: 2.5 },
  dumbbell: { label: 'ダンベル', inc: 1 },
  cable: { label: 'ケーブル', inc: 2.5 },
  machine: { label: 'マシン', inc: 4.5 },
  bodyweight: { label: '自重', inc: 0 },
  assist: { label: 'アシスト（軽いほど成長）', inc: 4.5 },
};

export const SET_TYPES = {
  straight: '固定',
  ascending: 'アセンディング',
  pyramid: 'ピラミッド',
  custom: 'カスタム',
};

const ex = (id, name, part, equip, extra = {}) => ({
  id: `ex-${id}`,
  name,
  part,
  equip,
  inc: EQUIP[equip].inc,
  cue: '',
  aliases: [],
  ...extra,
});

export const DEFAULT_EXERCISES = [
  // 胸
  ex('bench', 'ベンチプレス', 'chest', 'barbell'),
  ex('smith-decline', 'スミスデクラインベンチプレス', 'chest', 'smith'),
  ex('smith-incline', 'スミスインクラインベンチプレス', 'chest', 'smith', {
    aliases: ['インクラインスミスベンチプレス', 'スミスインクラインプレス', 'スミスインラインプレス'],
  }),
  ex('tempo-bench', 'テンポベンチプレス', 'chest', 'barbell', {
    cue: '3-2-1：3秒で下げる → 2秒止める → 1秒で上げる',
  }),
  ex('pec-fly', 'ペックフライ', 'chest', 'machine'),
  ex('db-fly', 'ダンベルフライ', 'chest', 'dumbbell'),
  // 肩
  ex('shoulder-press', 'ショルダープレス', 'shoulder', 'smith', { aliases: ['スミスショルダープレス'] }),
  ex('lateral', 'ラテラルレイズ', 'shoulder', 'dumbbell', {
    cue: '4つの重さを用意し、軽い順に1〜4とする。2→3→4→3→2→1 の順に各12回',
  }),
  ex('rear-delt-fly', 'リアデルトフライ', 'shoulder', 'machine', { aliases: ['リアベルトフライ'] }),
  ex('cable-rear-delt', 'ケーブルリアデルトフライ', 'shoulder', 'cable'),
  ex('face-pull', 'フェイスプル', 'shoulder', 'cable'),
  // 背中
  ex('pullup', '懸垂', 'back', 'assist', { aliases: ['アシスト懸垂', 'チンニング'] }),
  ex('low-row', 'ローロー', 'back', 'machine', {
    cue: '広背筋下部〜僧帽筋中部を狙う（Tバーロウの代わり）',
    aliases: ['シーテッドロウ', 'ロー', 'Tバーロウ'],
  }),
  ex('bent-row', 'ベントオーバーロウ', 'back', 'barbell', { aliases: ['バーベルベントオーバーロウ'] }),
  ex('pulley-row', 'プーリーロウ', 'back', 'cable', { cue: '手幅の広いバーで僧帽筋中部を狙う' }),
  ex('pullover', 'プルオーバー', 'back', 'cable', { aliases: ['ケーブルプルオーバー'] }),
  ex('lat-wide', 'ラットプルダウン（ワイド）', 'back', 'cable', {
    cue: '真上ではなく、体勢を少し下げて斜め上から引っかけるように引く／顎を引く／肩を下げる',
    aliases: ['ラットプルダウン', 'ラットプルダウン広め'],
  }),
  ex('lat-narrow', 'ラットプルダウン（ナロー）', 'back', 'cable', { aliases: ['ラットプルダウン狭め'] }),
  // 脚
  ex('smith-squat', 'スミススクワット', 'legs', 'smith'),
  ex('leg-press', 'レッグプレス', 'legs', 'machine'),
  ex('leg-ext', 'レッグエクステンション', 'legs', 'machine'),
  ex('leg-curl', 'レッグカール', 'legs', 'machine'),
  // 腕
  ex('standing-curl', 'スタンディングバイセップスカール', 'biceps', 'barbell', {
    aliases: ['スタンディングバイセップカール'],
  }),
  ex('preacher-curl', 'ダンベルプリーチャーカール', 'biceps', 'dumbbell'),
  ex('rope-hammer', 'ロープハンマーカール', 'biceps', 'cable', { aliases: ['ケーブルロープハンマーカール'] }),
  ex('pushdown', 'トライセップスプッシュダウン', 'triceps', 'cable', {
    aliases: ['トライセッププッシュダウン', 'ケーブルトライセップスプルダウン'],
  }),
  ex('french-press', 'シーテッドケーブルフレンチプレス', 'triceps', 'cable'),
];

const ASC = [15, 12, 10, 8];
const fixed = (sets, reps) => Array(sets).fill(reps);
const item = (exId, type, reps, extra = {}) => ({ exId: `ex-${exId}`, type, reps, note: '', alts: [], ...extra });

export const DEFAULT_TEMPLATES = [
  {
    id: 'tpl-chest-a',
    name: '胸＋肩 A',
    items: [
      item('bench', 'straight', fixed(4, 8)),
      item('smith-decline', 'straight', fixed(4, 8)),
      item('shoulder-press', 'ascending', ASC),
      item('pec-fly', 'ascending', ASC),
      item('rear-delt-fly', 'straight', fixed(4, 10)),
    ],
  },
  {
    id: 'tpl-back-a',
    name: '背中 A',
    items: [
      item('pullup', 'custom', [10, 10, 10, 6], { note: 'メイン。最後のセットは6回程度でOK' }),
      item('low-row', 'straight', fixed(4, 8), {
        alts: [{ exId: 'ex-bent-row', reps: fixed(4, 8) }],
      }),
      item('pulley-row', 'straight', fixed(4, 10)),
      item('pullover', 'straight', fixed(4, 15)),
      item('face-pull', 'straight', fixed(4, 8)),
    ],
  },
  {
    id: 'tpl-legs-arms',
    name: '脚＋腕',
    items: [
      item('smith-squat', 'straight', fixed(4, 8), {
        alts: [{ exId: 'ex-leg-press', reps: fixed(4, 10) }],
      }),
      item('leg-ext', 'straight', fixed(4, 10)),
      item('leg-curl', 'straight', fixed(4, 10)),
      item('standing-curl', 'straight', fixed(4, 8), {
        alts: [{ exId: 'ex-preacher-curl', reps: ASC, type: 'ascending' }],
      }),
      item('rope-hammer', 'straight', fixed(4, 12)),
      item('pushdown', 'straight', fixed(4, 12)),
      item('french-press', 'ascending', ASC),
    ],
  },
  {
    id: 'tpl-chest-b',
    name: '胸＋肩 B',
    items: [
      item('smith-incline', 'straight', fixed(4, 8)),
      item('tempo-bench', 'straight', fixed(4, 5)),
      item('db-fly', 'straight', fixed(4, 10)),
      item('lateral', 'pyramid', fixed(6, 12)),
      item('cable-rear-delt', 'straight', fixed(4, 12)),
    ],
  },
  {
    id: 'tpl-back-b',
    name: '背中 B',
    items: [
      item('lat-wide', 'straight', fixed(4, 10)),
      item('low-row', 'straight', fixed(4, 8)),
      item('lat-narrow', 'straight', fixed(4, 8)),
      item('pulley-row', 'straight', fixed(4, 10)),
      item('pullover', 'straight', fixed(4, 15)),
      item('pullup', 'straight', fixed(2, 10)),
    ],
  },
];

export const DEFAULT_SETTINGS = {
  id: 'main',
  rotation: ['tpl-chest-a', 'tpl-back-a', 'tpl-legs-arms', 'tpl-chest-b', 'tpl-back-b'],
  nextIndex: 0,
  restSec: 90,
};

export function schemeLabel(type, reps) {
  if (!reps || !reps.length) return '';
  const same = reps.every((r) => r === reps[0]);
  if (type === 'ascending') return `アセンディング ${reps.join('-')}`;
  if (type === 'pyramid') return `ピラミッド ${reps.length}×${reps[0]}${same ? '' : '…'}`;
  if (same) return `${reps.length}×${reps[0]}`;
  return reps.join('-');
}
