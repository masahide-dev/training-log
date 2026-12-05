-- 筋トレ記録アプリ用テーブル
-- Supabase ダッシュボード → SQL Editor に貼り付けて「Run」してください。
-- どのテーブルも「ログインした本人の行だけ」読み書きできます（行レベルセキュリティ）。
-- data 列にアプリのデータ（JSON）をそのまま保存します。今後作る分析アプリ②もこのテーブルを読みます。

create table if not exists public.training_exercises (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, id)
);

create table if not exists public.training_templates (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, id)
);

create table if not exists public.training_sessions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  date date,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, id)
);
create index if not exists training_sessions_user_date on public.training_sessions (user_id, date);

create table if not exists public.training_settings (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, id)
);

do $$
declare t text;
begin
  foreach t in array array['training_exercises','training_templates','training_sessions','training_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t);
  end loop;
end $$;

-- 分析用ビュー：1セット1行に展開（アプリ②やSQLでの集計に使う）
create or replace view public.training_sets
with (security_invoker = true) as
select
  s.user_id,
  s.id as session_id,
  s.date,
  s.data ->> 'name' as menu,
  e.ord as exercise_order,
  e.value ->> 'exId' as exercise_id,
  x.data ->> 'name' as exercise_name,
  x.data ->> 'part' as part,
  st.ord as set_no,
  (st.value ->> 'w')::numeric as weight,
  (st.value ->> 'r')::int as reps,
  (st.value ->> 'target')::int as target_reps,
  e.value ->> 'memo' as exercise_memo
from public.training_sessions s
cross join lateral jsonb_array_elements(s.data -> 'entries') with ordinality as e(value, ord)
cross join lateral jsonb_array_elements(e.value -> 'sets') with ordinality as st(value, ord)
left join public.training_exercises x on x.user_id = s.user_id and x.id = e.value ->> 'exId'
where not s.deleted;
