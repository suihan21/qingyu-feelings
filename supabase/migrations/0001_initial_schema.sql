-- ============================================================================
-- 晴雨间 (QingYu) — Production PostgreSQL Schema, Zero-Leak RLS & Server RPCs
-- 安全原则：
-- 1. public.mood_records 强制 RLS 锁死仅本人读写（(select auth.uid()) = user_id）
-- 2. 所有匿名社区与秘密表均存放于不暴露给 PostgREST 的 private schema
-- 3. 前端仅通过脱敏 public.* RPC 交互，严禁任何接口泄露 author_id 或陌生人未拆秘密
-- 4. 管理员鉴权严格校验 auth.jwt() -> 'app_metadata' ->> 'role' = 'admin'
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- 1. 隔离 private Schema（不对 anon / authenticated 开放表级访问）
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ============================================================================
-- 2. Public 用户资料与私密情绪档案表
-- ============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  nickname text not null default '观云旅人' check (char_length(nickname) between 1 and 24),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- 新用户通过 Supabase Auth 注册时自动创建 profile
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nick text;
begin
  v_nick := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'nickname'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    '观云旅人'
  );
  insert into public.profiles (id, email, nickname)
  values (new.id, new.email, left(v_nick, 24))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- 绝对私密的个人情绪记录表（严格仅本人可读/写/删）
create table if not exists public.mood_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  record_date date not null default ((now() at time zone 'Asia/Shanghai')::date),
  emotion text not null check (emotion in ('happy', 'calm', 'tired', 'sad', 'anxious')),
  intensity smallint not null check (intensity between 1 and 3),
  weather text not null check (weather in ('sunny', 'breeze', 'fog', 'rain', 'storm', 'snow')),
  note text not null default '' check (char_length(note) <= 140),
  listening_track_title text check (listening_track_title is null or char_length(listening_track_title) <= 60),
  created_at timestamptz not null default now()
);

create index if not exists mood_records_user_created_idx
  on public.mood_records (user_id, created_at desc);

create index if not exists mood_records_user_date_idx
  on public.mood_records (user_id, record_date desc);

alter table public.mood_records enable row level security;

drop policy if exists mood_records_select_own on public.mood_records;
create policy mood_records_select_own on public.mood_records
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists mood_records_insert_own on public.mood_records;
create policy mood_records_insert_own on public.mood_records
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists mood_records_delete_own on public.mood_records;
create policy mood_records_delete_own on public.mood_records
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 显式确保 authenticated 拥有 public.profiles 与 public.mood_records 表权限
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.mood_records to authenticated;

-- ============================================================================
-- 3. Private 匿名社区、秘密漂流瓶与安全治理表（绝不暴露给 Data API）
-- ============================================================================

create table if not exists private.banned_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reason text not null default '违反社区安全公约',
  banned_at timestamptz not null default now()
);
alter table private.banned_users enable row level security;

-- 匿名树洞主表（author_id 为 null 代表系统冷启动暖心种子）
create table if not exists private.treehole_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users(id) on delete set null,
  author_nickname text not null default '匿名旅人',
  anon_alias text not null,
  is_anonymous boolean not null default true,
  intent_tag text not null check (intent_tag in ('hug_only', 'talk', 'silver_lining')),
  content text not null check (char_length(content) between 2 and 500),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'USER_DELETED', 'REMOVED_BY_ADMIN')),
  created_at timestamptz not null default now()
);
create index if not exists treehole_posts_status_created_idx
  on private.treehole_posts (status, created_at desc);
create index if not exists treehole_posts_author_idx
  on private.treehole_posts (author_id) where author_id is not null;
alter table private.treehole_posts enable row level security;

-- 树洞抱抱表（每人每帖唯一）
create table if not exists private.treehole_hugs (
  post_id uuid not null references private.treehole_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists treehole_hugs_user_idx on private.treehole_hugs (user_id);
alter table private.treehole_hugs enable row level security;

-- 树洞单帖独立化名映射（防跨帖侧写）
create table if not exists private.treehole_reply_aliases (
  post_id uuid not null references private.treehole_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  alias text not null,
  primary key (post_id, user_id)
);
create index if not exists treehole_reply_aliases_user_idx on private.treehole_reply_aliases (user_id);
alter table private.treehole_reply_aliases enable row level security;

-- 树洞暖心回应表
create table if not exists private.treehole_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references private.treehole_posts(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  alias text not null,
  is_author boolean not null default false,
  is_caretaker boolean not null default false,
  is_preset boolean not null default false,
  content text not null check (char_length(content) between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists treehole_replies_post_created_idx
  on private.treehole_replies (post_id, created_at asc);
create index if not exists treehole_replies_author_created_idx
  on private.treehole_replies (author_id, created_at desc) where author_id is not null;
alter table private.treehole_replies enable row level security;

-- 不能说的秘密（火漆漂流瓶主表，author_id 为 null 代表初始陌生来信种子）
create table if not exists private.secret_envelopes (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users(id) on delete set null,
  seal_code text not null,
  theme text not null check (theme in ('crush_regret', 'hidden_pride', 'unspoken_pressure', 'just_say_it')),
  content text not null check (char_length(content) between 12 and 400),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'WITHDRAWN', 'REMOVED_BY_ADMIN')),
  exchange_date date not null default ((now() at time zone 'Asia/Shanghai')::date),
  created_at timestamptz not null default now()
);
create index if not exists secret_envelopes_active_theme_idx
  on private.secret_envelopes (status, theme, created_at desc);
create index if not exists secret_envelopes_author_date_idx
  on private.secret_envelopes (author_id, exchange_date) where author_id is not null;
alter table private.secret_envelopes enable row level security;

-- 秘密「替你保密」微光计数表
create table if not exists private.secret_keeps (
  secret_id uuid not null references private.secret_envelopes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (secret_id, user_id)
);
create index if not exists secret_keeps_user_idx on private.secret_keeps (user_id);
alter table private.secret_keeps enable row level security;

-- 秘密已拆封防重抽记录（仅存 ID，绝不向前端暴露他人历史原文）
create table if not exists private.secret_seen (
  user_id uuid not null references auth.users(id) on delete cascade,
  secret_id uuid not null references private.secret_envelopes(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, secret_id)
);
create index if not exists secret_seen_secret_idx on private.secret_seen (secret_id);
alter table private.secret_seen enable row level security;

-- 用户本地折叠/屏蔽项
create table if not exists private.user_hidden_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('treehole', 'secret')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, target_type, target_id)
);
alter table private.user_hidden_items enable row level security;

-- 内容举报与冻结快照表
create table if not exists private.content_reports (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('treehole', 'secret')),
  target_id uuid not null,
  target_author_id uuid references auth.users(id) on delete set null,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 120),
  content_snapshot text not null,
  status text not null default 'PENDING' check (status in ('PENDING', 'REMOVED', 'DISMISSED')),
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists content_reports_status_created_idx
  on private.content_reports (status, created_at desc);
create index if not exists content_reports_reporter_idx
  on private.content_reports (reporter_id);
alter table private.content_reports enable row level security;

-- ============================================================================
-- 4. Private 内部安全校验、化名生成与管理员判定辅助函数
-- ============================================================================

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

create or replace function private.assert_not_banned(p_uid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from private.banned_users where user_id = p_uid) then
    raise exception '当前账号因违反社区公约已被限制互动，如有疑问请联系站点管理员';
  end if;
end;
$$;

create or replace function private.assert_safe_text(p_text text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_norm text;
begin
  v_norm := regexp_replace(coalesce(p_text, ''), '[\s·•\-_*~`|/\\]+', '', 'g');

  if v_norm ~ '(不想活|活着没意思|我想死|想自杀|自杀|轻生|跳楼|割腕|自残|结束生命|离开这个世界|吞安眠药|不想再醒来)' then
    raise exception 'CRISIS_DETECTED:我们感受到了你此刻承受着很重的痛苦，请优先寻求 24 小时免费心理援助（12356 / 400-161-9995）';
  end if;

  if p_text ~ '(^|[^0-9])1[3-9][0-9]{9}([^0-9]|$)' then
    raise exception '检测到疑似手机号，为保护隐私请勿在匿名内容中包含个人联系方式';
  end if;

  if v_norm ~* '(加微信|加v|vx号|代刷|兼职日结|博彩|刷单|办证|卖片|免费领红包)' then
    raise exception '检测到疑似广告或引流信息，这里仅用于真实情绪倾诉';
  end if;

  if v_norm ~* '(去死吧|蠢货|废物东西|傻逼|草泥马|滚出|脑残|贱人)' then
    raise exception '检测到可能伤害他人的激烈字眼，请换一种温柔的方式表达';
  end if;
end;
$$;

create or replace function private.assert_secret_quality(p_text text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_compact text;
  v_distinct int;
begin
  v_compact := regexp_replace(coalesce(p_text, ''), '\s+', '', 'g');
  if char_length(v_compact) < 12 then
    raise exception '真诚的秘密至少需要 12 个字，写完后再交换陌生人的心事吧';
  end if;

  if v_compact ~ '^[0-9[:punct:]！。，、；：（）【】《》“”‘’…—？]+$' then
    raise exception '请写下一句真实的话，纯数字或符号无法封缄交换';
  end if;

  select count(distinct ch)
    into v_distinct
    from regexp_split_to_table(lower(v_compact), '') as ch;

  if v_distinct <= 3 then
    raise exception '检测到大量重复字符，敷衍凑字无法交换陌生人的真心';
  end if;

  if v_compact ~ '(.)\1{6,}' then
    raise exception '请去掉过长的重复字符，用真诚的文字封进信里吧';
  end if;
end;
$$;

create or replace function private.random_alias()
returns text
language sql
volatile
set search_path = ''
as $$
  select (array[
    '云朵','微风','晚霞','雨滴','星屑','青苔','松风','月色',
    '薄雾','纸船','晴空','灯火','海盐','林间','白露','朝露','远山','落叶'
  ])[1 + floor(random() * 18)::int] || '#' || (10 + floor(random() * 89)::int)::text;
$$;

create or replace function private.random_seal_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select (array[
    '深海来信','星河密缄','晚风封笺','微光来信','远岸漂流'
  ])[1 + floor(random() * 5)::int] || ' · #' || (100 + floor(random() * 899)::int)::text;
$$;

revoke execute on function private.is_admin() from public, anon, authenticated;
revoke execute on function private.assert_not_banned(uuid) from public, anon, authenticated;
revoke execute on function private.assert_safe_text(text) from public, anon, authenticated;
revoke execute on function private.assert_secret_quality(text) from public, anon, authenticated;
revoke execute on function private.random_alias() from public, anon, authenticated;
revoke execute on function private.random_seal_code() from public, anon, authenticated;

-- ============================================================================
-- 5. Public 脱敏业务 RPC（匿名树洞）
-- ============================================================================

create or replace function public.list_public_treehole(
  p_tag text default 'all',
  p_limit int default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_lim int := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_result jsonb;
begin
  with base_posts as (
    select
      p.id,
      case when p.is_anonymous then p.anon_alias else p.author_nickname end as alias,
      p.is_anonymous,
      p.intent_tag,
      p.content,
      p.created_at,
      (v_uid is not null and p.author_id = v_uid) as is_mine,
      (select count(*)::int from private.treehole_hugs h where h.post_id = p.id) as hug_count,
      (v_uid is not null and exists (
        select 1 from private.treehole_hugs h where h.post_id = p.id and h.user_id = v_uid
      )) as has_hugged,
      coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', r.id,
            'postId', r.post_id,
            'alias', r.alias,
            'isAuthor', r.is_author,
            'isCaretaker', r.is_caretaker,
            'isPreset', r.is_preset,
            'content', r.content,
            'createdAt', r.created_at
          ) order by r.created_at asc
        )
        from private.treehole_replies r
        where r.post_id = p.id
      ), '[]'::jsonb) as replies
    from private.treehole_posts p
    where p.status = 'ACTIVE'
      and (p_tag = 'all' or p.intent_tag = p_tag)
      and (v_uid is null or not exists (
        select 1 from private.user_hidden_items hi
        where hi.user_id = v_uid and hi.target_type = 'treehole' and hi.target_id = p.id
      ))
  ),
  ordered as (
    select
      *,
      (
        case
          when hug_count = 0 and extract(epoch from (now() - created_at)) < 43200 then 8.0
          else 0.0
        end
        - (extract(epoch from (now() - created_at)) / 3600.0)
      ) as warm_score
    from base_posts
    order by warm_score desc, created_at desc
    limit v_lim
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', o.id,
      'alias', o.alias,
      'isAnonymous', o.is_anonymous,
      'intentTag', o.intent_tag,
      'content', o.content,
      'hugCount', o.hug_count,
      'hasHugged', o.has_hugged,
      'isMine', o.is_mine,
      'replyCount', jsonb_array_length(o.replies),
      'replies', o.replies,
      'createdAt', o.created_at
    )
  ), '[]'::jsonb)
  into v_result
  from ordered o;

  return v_result;
end;
$$;

revoke execute on function public.list_public_treehole(text, int) from public;
grant execute on function public.list_public_treehole(text, int) to anon, authenticated;

create or replace function public.list_my_treehole_posts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_result jsonb;
begin
  if v_uid is null then
    raise exception '请先登录';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'alias', case when p.is_anonymous then p.anon_alias else p.author_nickname end,
      'isAnonymous', p.is_anonymous,
      'intentTag', p.intent_tag,
      'content', p.content,
      'hugCount', (select count(*)::int from private.treehole_hugs h where h.post_id = p.id),
      'hasHugged', exists (
        select 1 from private.treehole_hugs h where h.post_id = p.id and h.user_id = v_uid
      ),
      'isMine', true,
      'replyCount', (select count(*)::int from private.treehole_replies r where r.post_id = p.id),
      'replies', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', r.id,
            'postId', r.post_id,
            'alias', r.alias,
            'isAuthor', r.is_author,
            'isCaretaker', r.is_caretaker,
            'isPreset', r.is_preset,
            'content', r.content,
            'createdAt', r.created_at
          ) order by r.created_at asc
        )
        from private.treehole_replies r
        where r.post_id = p.id
      ), '[]'::jsonb),
      'createdAt', p.created_at
    ) order by p.created_at desc
  ), '[]'::jsonb)
  into v_result
  from private.treehole_posts p
  where p.author_id = v_uid and p.status = 'ACTIVE';

  return v_result;
end;
$$;

revoke execute on function public.list_my_treehole_posts() from public;
grant execute on function public.list_my_treehole_posts() to authenticated;

create or replace function public.create_treehole_post(
  p_content text,
  p_is_anonymous boolean default true,
  p_intent_tag text default 'hug_only'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_clean text := trim(coalesce(p_content, ''));
  v_nick text;
  v_recent_min int;
  v_recent_day int;
  v_row private.treehole_posts;
begin
  if v_uid is null then
    raise exception '请先登录后再发布树洞';
  end if;

  perform private.assert_not_banned(v_uid);

  if p_intent_tag not in ('hug_only', 'talk', 'silver_lining') then
    raise exception '无效的树洞标签';
  end if;

  if char_length(v_clean) < 2 or char_length(v_clean) > 500 then
    raise exception '树洞内容请控制在 2 至 500 字之间';
  end if;

  perform private.assert_safe_text(v_clean);

  -- 服务端滑动窗口限流：1 条/分钟，10 条/24 小时
  select count(*) into v_recent_min
  from private.treehole_posts
  where author_id = v_uid and created_at > now() - interval '1 minute';

  if v_recent_min >= 1 then
    raise exception '倾诉需要一点呼吸间隙，请等待 1 分钟后再发布下一条树洞';
  end if;

  select count(*) into v_recent_day
  from private.treehole_posts
  where author_id = v_uid and created_at > now() - interval '24 hours';

  if v_recent_day >= 10 then
    raise exception '24 小时内最多发布 10 条树洞，先去私密碎纸机里写写吧';
  end if;

  select coalesce(nickname, '观云旅人') into v_nick
  from public.profiles where id = v_uid;

  insert into private.treehole_posts (author_id, author_nickname, anon_alias, is_anonymous, intent_tag, content)
  values (v_uid, coalesce(v_nick, '观云旅人'), private.random_alias(), coalesce(p_is_anonymous, true), p_intent_tag, v_clean)
  returning * into v_row;

  return jsonb_build_object(
    'id', v_row.id,
    'alias', case when v_row.is_anonymous then v_row.anon_alias else v_row.author_nickname end,
    'isAnonymous', v_row.is_anonymous,
    'intentTag', v_row.intent_tag,
    'content', v_row.content,
    'hugCount', 0,
    'hasHugged', false,
    'isMine', true,
    'replyCount', 0,
    'replies', '[]'::jsonb,
    'createdAt', v_row.created_at
  );
end;
$$;

revoke execute on function public.create_treehole_post(text, boolean, text) from public;
grant execute on function public.create_treehole_post(text, boolean, text) to authenticated;

create or replace function public.delete_my_treehole_post(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception '请先登录';
  end if;

  update private.treehole_posts
  set status = 'USER_DELETED'
  where id = p_post_id and author_id = v_uid and status = 'ACTIVE';

  if not found then
    raise exception '仅可删除自己发布且未删除的树洞';
  end if;
end;
$$;

revoke execute on function public.delete_my_treehole_post(uuid) from public;
grant execute on function public.delete_my_treehole_post(uuid) to authenticated;

create or replace function public.toggle_treehole_hug(p_post_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_has boolean;
  v_count int;
begin
  if v_uid is null then
    raise exception '请先登录后再送出抱抱';
  end if;

  perform private.assert_not_banned(v_uid);

  if not exists (select 1 from private.treehole_posts where id = p_post_id and status = 'ACTIVE') then
    raise exception '该树洞不存在或已被删除';
  end if;

  if exists (select 1 from private.treehole_hugs where post_id = p_post_id and user_id = v_uid) then
    delete from private.treehole_hugs where post_id = p_post_id and user_id = v_uid;
    v_has := false;
  else
    insert into private.treehole_hugs (post_id, user_id) values (p_post_id, v_uid) on conflict do nothing;
    v_has := true;
  end if;

  select count(*)::int into v_count from private.treehole_hugs where post_id = p_post_id;
  return jsonb_build_object('hugCount', v_count, 'hasHugged', v_has);
end;
$$;

revoke execute on function public.toggle_treehole_hug(uuid) from public;
grant execute on function public.toggle_treehole_hug(uuid) to authenticated;

create or replace function public.add_treehole_reply(
  p_post_id uuid,
  p_content text,
  p_is_preset boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_clean text := trim(coalesce(p_content, ''));
  v_post private.treehole_posts;
  v_recent int;
  v_is_author boolean;
  v_alias text;
  v_reply private.treehole_replies;
begin
  if v_uid is null then
    raise exception '请先登录后再回应';
  end if;

  perform private.assert_not_banned(v_uid);

  if char_length(v_clean) < 1 or char_length(v_clean) > 200 then
    raise exception '温柔回应请控制在 1 至 200 字以内';
  end if;

  select * into v_post
  from private.treehole_posts
  where id = p_post_id and status = 'ACTIVE';

  if not found then
    raise exception '该树洞不存在或已被删除';
  end if;

  -- 服务端强制守卫：#只想抱抱 禁止自由文字评论
  if v_post.intent_tag = 'hug_only' and not coalesce(p_is_preset, false) then
    raise exception '发帖人选择了「#只想抱抱」，本帖仅支持抱抱与快捷暖心短句';
  end if;

  if not coalesce(p_is_preset, false) then
    perform private.assert_safe_text(v_clean);
  end if;

  select count(*) into v_recent
  from private.treehole_replies
  where author_id = v_uid and created_at > now() - interval '1 minute';

  if v_recent >= 5 then
    raise exception '回应速度太快啦，稍等片刻再送出下一份温暖吧';
  end if;

  v_is_author := (v_post.author_id = v_uid);
  if v_is_author then
    v_alias := '发帖人';
  else
    select alias into v_alias
    from private.treehole_reply_aliases
    where post_id = p_post_id and user_id = v_uid;

    if v_alias is null then
      v_alias := private.random_alias();
      insert into private.treehole_reply_aliases (post_id, user_id, alias)
      values (p_post_id, v_uid, v_alias)
      on conflict (post_id, user_id) do nothing;
    end if;
  end if;

  insert into private.treehole_replies (post_id, author_id, alias, is_author, is_caretaker, is_preset, content)
  values (p_post_id, v_uid, v_alias, v_is_author, false, coalesce(p_is_preset, false), v_clean)
  returning * into v_reply;

  return jsonb_build_object(
    'id', v_reply.id,
    'postId', v_reply.post_id,
    'alias', v_reply.alias,
    'isAuthor', v_reply.is_author,
    'isCaretaker', v_reply.is_caretaker,
    'isPreset', v_reply.is_preset,
    'content', v_reply.content,
    'createdAt', v_reply.created_at
  );
end;
$$;

revoke execute on function public.add_treehole_reply(uuid, text, boolean) from public;
grant execute on function public.add_treehole_reply(uuid, text, boolean) to authenticated;

-- ============================================================================
-- 6. Public 脱敏业务 RPC（不能说的秘密 · 以 1 换 1 火漆漂流瓶）
-- ============================================================================

create or replace function public.get_secret_daily_quota()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Shanghai')::date;
  v_used int := 0;
begin
  if v_uid is not null then
    select count(*)::int into v_used
    from private.secret_envelopes
    where author_id = v_uid and exchange_date = v_today;
  end if;

  return jsonb_build_object(
    'usedToday', v_used,
    'remainingToday', greatest(0, 5 - v_used),
    'limit', 5
  );
end;
$$;

revoke execute on function public.get_secret_daily_quota() from public;
grant execute on function public.get_secret_daily_quota() to anon, authenticated;

create or replace function public.list_my_secrets()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_result jsonb;
begin
  if v_uid is null then
    raise exception '请先登录';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', s.id,
      'sealCode', s.seal_code,
      'theme', s.theme,
      'content', s.content,
      'keptCount', (select count(*)::int from private.secret_keeps k where k.secret_id = s.id),
      'createdAt', s.created_at
    ) order by s.created_at desc
  ), '[]'::jsonb)
  into v_result
  from private.secret_envelopes s
  where s.author_id = v_uid and s.status = 'ACTIVE';

  return v_result;
end;
$$;

revoke execute on function public.list_my_secrets() from public;
grant execute on function public.list_my_secrets() to authenticated;

create or replace function public.exchange_secret(
  p_content text,
  p_theme text,
  p_prefer_same_theme boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Shanghai')::date;
  v_clean text := trim(coalesce(p_content, ''));
  v_used int;
  v_mine private.secret_envelopes;
  v_picked private.secret_envelopes;
  v_matched_same boolean := false;
  v_kept_count int;
  v_has_kept boolean;
begin
  if v_uid is null then
    raise exception '请先登录后再以秘密换秘密';
  end if;

  perform private.assert_not_banned(v_uid);

  if p_theme not in ('crush_regret', 'hidden_pride', 'unspoken_pressure', 'just_say_it') then
    raise exception '无效的火漆主题';
  end if;

  if char_length(v_clean) > 400 then
    raise exception '单封秘密请控制在 400 字以内';
  end if;

  perform private.assert_secret_quality(v_clean);
  perform private.assert_safe_text(v_clean);

  select count(*)::int into v_used
  from private.secret_envelopes
  where author_id = v_uid and exchange_date = v_today;

  if v_used >= 5 then
    raise exception '今天已经交换了 5 封秘密，留一点安静消化，明天再来吧';
  end if;

  -- 1. 优先从「未拆封 + 非本人 + 未举报屏蔽」的陌生池抽取
  if coalesce(p_prefer_same_theme, false) then
    select s.* into v_picked
    from private.secret_envelopes s
    where s.status = 'ACTIVE'
      and (s.author_id is null or s.author_id <> v_uid)
      and s.theme = p_theme
      and not exists (select 1 from private.user_hidden_items hi where hi.user_id = v_uid and hi.target_type = 'secret' and hi.target_id = s.id)
      and not exists (select 1 from private.secret_seen ss where ss.user_id = v_uid and ss.secret_id = s.id)
    order by random()
    limit 1;
  end if;

  -- 2. 未命中同主题或未勾选同主题时，从未拆封跨主题池抽取
  if v_picked.id is null then
    select s.* into v_picked
    from private.secret_envelopes s
    where s.status = 'ACTIVE'
      and (s.author_id is null or s.author_id <> v_uid)
      and not exists (select 1 from private.user_hidden_items hi where hi.user_id = v_uid and hi.target_type = 'secret' and hi.target_id = s.id)
      and not exists (select 1 from private.secret_seen ss where ss.user_id = v_uid and ss.secret_id = s.id)
    order by random()
    limit 1;
  end if;

  -- 3. 若当前用户已将现有陌生池全拆完，重置该用户的已读记录并重新抽取
  if v_picked.id is null then
    delete from private.secret_seen where user_id = v_uid;

    select s.* into v_picked
    from private.secret_envelopes s
    where s.status = 'ACTIVE'
      and (s.author_id is null or s.author_id <> v_uid)
      and not exists (select 1 from private.user_hidden_items hi where hi.user_id = v_uid and hi.target_type = 'secret' and hi.target_id = s.id)
    order by (case when coalesce(p_prefer_same_theme, false) and s.theme = p_theme then 0 else 1 end), random()
    limit 1;
  end if;

  if v_picked.id is null then
    raise exception '此刻漂流海里暂时没有可交换的陌生来信，请稍后再试';
  end if;

  v_matched_same := (v_picked.theme = p_theme);

  -- 4. 写入当前用户封存的新秘密
  insert into private.secret_envelopes (author_id, seal_code, theme, content, exchange_date)
  values (v_uid, private.random_seal_code(), p_theme, v_clean, v_today)
  returning * into v_mine;

  -- 5. 记录本次已拆封 ID（仅用于防重复）
  insert into private.secret_seen (user_id, secret_id)
  values (v_uid, v_picked.id)
  on conflict (user_id, secret_id) do update set seen_at = now();

  select count(*)::int into v_kept_count from private.secret_keeps where secret_id = v_picked.id;
  v_has_kept := exists (select 1 from private.secret_keeps where secret_id = v_picked.id and user_id = v_uid);

  return jsonb_build_object(
    'mySecret', jsonb_build_object(
      'id', v_mine.id,
      'sealCode', v_mine.seal_code,
      'theme', v_mine.theme,
      'content', v_mine.content,
      'keptCount', 0,
      'createdAt', v_mine.created_at
    ),
    'receivedEnvelope', jsonb_build_object(
      'id', v_picked.id,
      'sealCode', v_picked.seal_code,
      'theme', v_picked.theme,
      'content', v_picked.content,
      'keptCount', v_kept_count,
      'hasKept', v_has_kept
    ),
    'matchedSameTheme', v_matched_same,
    'quota', jsonb_build_object(
      'usedToday', v_used + 1,
      'remainingToday', greatest(0, 5 - (v_used + 1)),
      'limit', 5
    )
  );
end;
$$;

revoke execute on function public.exchange_secret(text, text, boolean) from public;
grant execute on function public.exchange_secret(text, text, boolean) to authenticated;

create or replace function public.keep_stranger_secret(p_secret_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count int;
begin
  if v_uid is null then
    raise exception '请先登录';
  end if;

  if exists (select 1 from private.secret_envelopes where id = p_secret_id and status = 'ACTIVE') then
    insert into private.secret_keeps (secret_id, user_id)
    values (p_secret_id, v_uid)
    on conflict do nothing;
  end if;

  select count(*)::int into v_count from private.secret_keeps where secret_id = p_secret_id;
  return jsonb_build_object('keptCount', v_count);
end;
$$;

revoke execute on function public.keep_stranger_secret(uuid) from public;
grant execute on function public.keep_stranger_secret(uuid) to authenticated;

create or replace function public.withdraw_my_secret(p_secret_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception '请先登录';
  end if;

  update private.secret_envelopes
  set status = 'WITHDRAWN'
  where id = p_secret_id and author_id = v_uid and status = 'ACTIVE';

  if not found then
    raise exception '仅可撤回自己封存的秘密';
  end if;
end;
$$;

revoke execute on function public.withdraw_my_secret(uuid) from public;
grant execute on function public.withdraw_my_secret(uuid) to authenticated;

-- ============================================================================
-- 7. 通用屏蔽、举报快照与管理员治理 RPC
-- ============================================================================

create or replace function public.hide_item_locally(
  p_target_type text,
  p_target_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception '请先登录';
  end if;

  if p_target_type not in ('treehole', 'secret') then
    raise exception '无效目标类型';
  end if;

  insert into private.user_hidden_items (user_id, target_type, target_id)
  values (v_uid, p_target_type, p_target_id)
  on conflict do nothing;
end;
$$;

revoke execute on function public.hide_item_locally(text, uuid) from public;
grant execute on function public.hide_item_locally(text, uuid) to authenticated;

create or replace function public.report_content(
  p_target_type text,
  p_target_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_snapshot text;
  v_author uuid;
begin
  if v_uid is null then
    raise exception '请先登录后再提交举报';
  end if;

  if p_target_type = 'treehole' then
    select content, author_id into v_snapshot, v_author
    from private.treehole_posts
    where id = p_target_id;
  elsif p_target_type = 'secret' then
    select content, author_id into v_snapshot, v_author
    from private.secret_envelopes
    where id = p_target_id;
  else
    raise exception '无效的举报类型';
  end if;

  if v_snapshot is not null then
    insert into private.content_reports (target_type, target_id, target_author_id, reporter_id, reason, content_snapshot)
    values (p_target_type, p_target_id, v_author, v_uid, left(trim(coalesce(p_reason, '其他违规情形')), 120), v_snapshot);
  end if;

  -- 举报秘密后立刻加入举报人屏蔽列表，不再抽到
  if p_target_type = 'secret' then
    insert into private.user_hidden_items (user_id, target_type, target_id)
    values (v_uid, 'secret', p_target_id)
    on conflict do nothing;
  end if;
end;
$$;

revoke execute on function public.report_content(text, uuid, text) from public;
grant execute on function public.report_content(text, uuid, text) to authenticated;

-- 管理员审核列表（严格校验 app_metadata.role = 'admin'）
create or replace function public.admin_list_reports(p_status text default 'PENDING')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not private.is_admin() then
    raise exception '无管理员访问权限';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'targetType', r.target_type,
      'targetId', r.target_id,
      'hasTargetAuthor', (r.target_author_id is not null),
      'reason', r.reason,
      'contentSnapshot', r.content_snapshot,
      'status', r.status,
      'createdAt', r.created_at,
      'resolvedAt', r.resolved_at
    ) order by r.created_at desc
  ), '[]'::jsonb)
  into v_result
  from private.content_reports r
  where p_status = 'ALL' or r.status = p_status;

  return v_result;
end;
$$;

revoke execute on function public.admin_list_reports(text) from public;
grant execute on function public.admin_list_reports(text) to authenticated;

-- 管理员处置举报：remove（下架）| remove_and_ban（下架并封禁）| dismiss（忽略）
create or replace function public.admin_handle_report(
  p_report_id uuid,
  p_action text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rep private.content_reports;
begin
  if not private.is_admin() then
    raise exception '无管理员操作权限';
  end if;

  select * into v_rep from private.content_reports where id = p_report_id;
  if not found then
    raise exception '举报记录不存在';
  end if;

  if p_action in ('remove', 'remove_and_ban') then
    if v_rep.target_type = 'treehole' then
      update private.treehole_posts set status = 'REMOVED_BY_ADMIN' where id = v_rep.target_id;
    elsif v_rep.target_type = 'secret' then
      update private.secret_envelopes set status = 'REMOVED_BY_ADMIN' where id = v_rep.target_id;
    end if;

    if p_action = 'remove_and_ban' and v_rep.target_author_id is not null then
      insert into private.banned_users (user_id, reason)
      values (v_rep.target_author_id, v_rep.reason)
      on conflict (user_id) do update set reason = excluded.reason, banned_at = now();
    end if;

    update private.content_reports
    set status = 'REMOVED', resolved_by = v_uid, resolved_at = now()
    where id = p_report_id;
  elsif p_action = 'dismiss' then
    update private.content_reports
    set status = 'DISMISSED', resolved_by = v_uid, resolved_at = now()
    where id = p_report_id;
  else
    raise exception '未知处置动作';
  end if;
end;
$$;

revoke execute on function public.admin_handle_report(uuid, text) from public;
grant execute on function public.admin_handle_report(uuid, text) to authenticated;
