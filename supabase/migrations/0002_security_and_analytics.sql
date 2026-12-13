-- ============================================================================
-- 晴雨间 (QingYu) — 0002 评论举报治理 + 隐私安全去标识化运营统计迁移
-- 隐私红线：
-- 1. analytics_events 与 user_attributions 均存放于不对 REST 暴露的 private Schema
-- 2. 仅统计去标识化的数量、渠道与留存，绝不记录情绪备注、树洞、秘密或碎纸机任何文本内容
-- 3. admin_get_ops_dashboard 严格校核 app_metadata.role = 'admin'
-- ============================================================================

-- ============================================================================
-- 1. 树洞评论举报与审核下架支持（treehole_reply）
-- ============================================================================

alter table private.treehole_replies
  add column if not exists status text not null default 'ACTIVE'
  check (status in ('ACTIVE', 'REMOVED_BY_ADMIN'));

create index if not exists treehole_replies_post_status_created_idx
  on private.treehole_replies (post_id, status, created_at asc);

-- 放宽 content_reports.target_type 约束以支持 treehole_reply
do $$
declare
  v_conname text;
begin
  for v_conname in
    select conname
    from pg_constraint
    where conrelid = 'private.content_reports'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%target_type%'
  loop
    execute format('alter table private.content_reports drop constraint %I', v_conname);
  end loop;
end $$;

alter table private.content_reports
  add constraint content_reports_target_type_check
  check (target_type in ('treehole', 'treehole_reply', 'secret'));

-- 更新树洞列表 RPC：过滤掉被管理员下架的评论（status = 'ACTIVE'）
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
        where r.post_id = p.id and r.status = 'ACTIVE'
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
      'replyCount', (select count(*)::int from private.treehole_replies r where r.post_id = p.id and r.status = 'ACTIVE'),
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
        where r.post_id = p.id and r.status = 'ACTIVE'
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

-- 更新举报 RPC：支持 treehole / treehole_reply / secret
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
  elsif p_target_type = 'treehole_reply' then
    select content, author_id into v_snapshot, v_author
    from private.treehole_replies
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

  if p_target_type = 'secret' then
    insert into private.user_hidden_items (user_id, target_type, target_id)
    values (v_uid, 'secret', p_target_id)
    on conflict do nothing;
  end if;
end;
$$;

-- 更新管理员处置举报 RPC：支持下架树洞评论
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
    elsif v_rep.target_type = 'treehole_reply' then
      update private.treehole_replies set status = 'REMOVED_BY_ADMIN' where id = v_rep.target_id;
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

-- ============================================================================
-- 2. 去标识化行为统计表与渠道归因表（位于 private Schema，严格 RLS）
-- ============================================================================

create table if not exists private.analytics_events (
  id bigint generated always as identity primary key,
  event_date date not null default ((now() at time zone 'Asia/Shanghai')::date),
  visitor_id text not null check (char_length(visitor_id) between 6 and 64),
  user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in ('page_view', 'shredder_visit', 'music_play', 'auth_email_sent', 'auth_login')),
  route_path text not null default '/' check (char_length(route_path) <= 64),
  channel text not null default 'direct' check (char_length(channel) <= 32),
  utm_campaign text not null default '' check (char_length(utm_campaign) <= 64),
  created_at timestamptz not null default now()
);

create index if not exists analytics_events_date_type_idx
  on private.analytics_events (event_date, event_type);

create index if not exists analytics_events_channel_date_idx
  on private.analytics_events (channel, event_date);

create index if not exists analytics_events_user_date_idx
  on private.analytics_events (user_id, event_date) where user_id is not null;

alter table private.analytics_events enable row level security;

create table if not exists private.user_attributions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  channel text not null default 'direct' check (char_length(channel) <= 32),
  utm_campaign text not null default '' check (char_length(utm_campaign) <= 64),
  first_seen_date date not null default ((now() at time zone 'Asia/Shanghai')::date),
  created_at timestamptz not null default now()
);

create index if not exists user_attributions_channel_date_idx
  on private.user_attributions (channel, first_seen_date);

alter table private.user_attributions enable row level security;

-- ============================================================================
-- 3. 轻量行为埋点 RPC（仅采计数与路由，绝不采任何用户输入正文）
-- ============================================================================

create or replace function public.track_analytics_event(
  p_visitor_id text,
  p_event_type text,
  p_route_path text default '/',
  p_channel text default 'direct',
  p_utm_campaign text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Shanghai')::date;
  v_vid text := left(regexp_replace(coalesce(p_visitor_id, ''), '[^a-zA-Z0-9_-]', '', 'g'), 64);
  v_route text := left(coalesce(nullif(trim(p_route_path), ''), '/'), 64);
  v_ch text := left(coalesce(nullif(regexp_replace(lower(coalesce(p_channel, '')), '[^a-z0-9_-]', '', 'g'), ''), 'direct'), 32);
  v_camp text := left(regexp_replace(coalesce(p_utm_campaign, ''), '[^a-zA-Z0-9_.-]', '', 'g'), 64);
begin
  if char_length(v_vid) < 6 then
    return;
  end if;

  if p_event_type not in ('page_view', 'shredder_visit', 'music_play', 'auth_email_sent', 'auth_login') then
    return;
  end if;

  insert into private.analytics_events (event_date, visitor_id, user_id, event_type, route_path, channel, utm_campaign)
  values (v_today, v_vid, v_uid, p_event_type, v_route, v_ch, v_camp);

  -- 首次登录后锁定该用户的首触推广渠道归因
  if v_uid is not null then
    insert into private.user_attributions (user_id, channel, utm_campaign, first_seen_date)
    values (v_uid, v_ch, v_camp, v_today)
    on conflict (user_id) do nothing;
  end if;
end;
$$;

revoke execute on function public.track_analytics_event(text, text, text, text, text) from public;
grant execute on function public.track_analytics_event(text, text, text, text, text) to anon, authenticated;

-- ============================================================================
-- 4. 管理员运营数据看板聚合 RPC（日活/渠道转化/功能使用/次日与七日留存）
-- ============================================================================

create or replace function public.admin_get_ops_dashboard(p_days int default 14)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days int := least(greatest(coalesce(p_days, 14), 7), 60);
  v_today date := (now() at time zone 'Asia/Shanghai')::date;
  v_start date := v_today - (v_days - 1);

  v_total_users int := 0;
  v_total_moods int := 0;
  v_total_posts int := 0;
  v_total_secrets int := 0;
  v_total_shredder int := 0;
  v_pending_reports int := 0;

  v_d1_eligible int := 0;
  v_d1_retained int := 0;
  v_d7_eligible int := 0;
  v_d7_retained int := 0;

  v_daily_series jsonb := '[]'::jsonb;
  v_channel_breakdown jsonb := '[]'::jsonb;
  v_retention_cohorts jsonb := '[]'::jsonb;
  v_today_row jsonb := '{}'::jsonb;
begin
  if not private.is_admin() then
    raise exception '无管理员访问权限';
  end if;

  -- 全量累计核心指标（严格只统计聚合数量，绝不读取任何用户隐私文本）
  select count(*)::int into v_total_users from public.profiles;
  select count(*)::int into v_total_moods from public.mood_records;
  select count(*)::int into v_total_posts from private.treehole_posts where author_id is not null;
  select count(*)::int into v_total_secrets from private.secret_envelopes where author_id is not null;
  select count(*)::int into v_total_shredder from private.analytics_events where event_type = 'shredder_visit';
  select count(*)::int into v_pending_reports from private.content_reports where status = 'PENDING';

  -- 1. 每日趋势序列（按 Asia/Shanghai 自然日对齐）
  with days as (
    select generate_series(v_start, v_today, interval '1 day')::date as d
  ),
  ev_day as (
    select
      event_date as d,
      count(distinct visitor_id) filter (where event_type = 'page_view')::int as visitors,
      count(*) filter (where event_type = 'page_view')::int as page_views,
      count(*) filter (where event_type = 'shredder_visit')::int as shredder_visits
    from private.analytics_events
    where event_date between v_start and v_today
    group by event_date
  ),
  reg_day as (
    select
      (created_at at time zone 'Asia/Shanghai')::date as d,
      count(*)::int as new_users
    from public.profiles
    where (created_at at time zone 'Asia/Shanghai')::date between v_start and v_today
    group by 1
  ),
  mood_day as (
    select
      (created_at at time zone 'Asia/Shanghai')::date as d,
      count(*)::int as cnt
    from public.mood_records
    where (created_at at time zone 'Asia/Shanghai')::date between v_start and v_today
    group by 1
  ),
  post_day as (
    select
      (created_at at time zone 'Asia/Shanghai')::date as d,
      count(*)::int as cnt
    from private.treehole_posts
    where author_id is not null
      and (created_at at time zone 'Asia/Shanghai')::date between v_start and v_today
    group by 1
  ),
  secret_day as (
    select
      exchange_date as d,
      count(*)::int as cnt
    from private.secret_envelopes
    where author_id is not null
      and exchange_date between v_start and v_today
    group by 1
  ),
  active_pairs as (
    select event_date as d, user_id as uid
    from private.analytics_events
    where user_id is not null and event_date between v_start and v_today
    union
    select (created_at at time zone 'Asia/Shanghai')::date as d, user_id as uid
    from public.mood_records
    where (created_at at time zone 'Asia/Shanghai')::date between v_start and v_today
    union
    select (created_at at time zone 'Asia/Shanghai')::date as d, author_id as uid
    from private.treehole_posts
    where author_id is not null and (created_at at time zone 'Asia/Shanghai')::date between v_start and v_today
    union
    select exchange_date as d, author_id as uid
    from private.secret_envelopes
    where author_id is not null and exchange_date between v_start and v_today
  ),
  active_day as (
    select d, count(distinct uid)::int as active_users
    from active_pairs
    group by d
  ),
  merged as (
    select
      days.d,
      coalesce(ev_day.visitors, 0) as visitors,
      coalesce(ev_day.page_views, 0) as page_views,
      coalesce(reg_day.new_users, 0) as new_users,
      coalesce(active_day.active_users, 0) as active_users,
      coalesce(mood_day.cnt, 0) as mood_checkins,
      coalesce(post_day.cnt, 0) as treehole_posts,
      coalesce(secret_day.cnt, 0) as secret_exchanges,
      coalesce(ev_day.shredder_visits, 0) as shredder_visits
    from days
    left join ev_day on ev_day.d = days.d
    left join reg_day on reg_day.d = days.d
    left join active_day on active_day.d = days.d
    left join mood_day on mood_day.d = days.d
    left join post_day on post_day.d = days.d
    left join secret_day on secret_day.d = days.d
    order by days.d asc
  )
  select
    coalesce(jsonb_agg(
      jsonb_build_object(
        'date', to_char(m.d, 'YYYY-MM-DD'),
        'visitors', m.visitors,
        'pageViews', m.page_views,
        'newUsers', m.new_users,
        'activeUsers', m.active_users,
        'moodCheckins', m.mood_checkins,
        'treeholePosts', m.treehole_posts,
        'secretExchanges', m.secret_exchanges,
        'shredderVisits', m.shredder_visits
      ) order by m.d asc
    ), '[]'::jsonb),
    coalesce((
      select jsonb_build_object(
        'visitors', m2.visitors,
        'pageViews', m2.page_views,
        'newUsers', m2.new_users,
        'activeUsers', m2.active_users,
        'moodCheckins', m2.mood_checkins,
        'treeholePosts', m2.treehole_posts,
        'secretExchanges', m2.secret_exchanges,
        'shredderVisits', m2.shredder_visits
      )
      from merged m2 where m2.d = v_today limit 1
    ), '{}'::jsonb)
  into v_daily_series, v_today_row
  from merged m;

  -- 2. 各推广渠道引流人数与注册转化率（窗口期内）
  with ch_visitors as (
    select
      channel,
      count(distinct visitor_id)::int as visitors
    from private.analytics_events
    where event_type = 'page_view'
      and event_date between v_start and v_today
    group by channel
  ),
  ch_signups as (
    select
      coalesce(ua.channel, 'direct') as channel,
      count(*)::int as signups
    from public.profiles p
    left join private.user_attributions ua on ua.user_id = p.id
    where (p.created_at at time zone 'Asia/Shanghai')::date between v_start and v_today
    group by 1
  ),
  all_ch as (
    select channel from ch_visitors
    union
    select channel from ch_signups
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'channel', c.channel,
      'visitors', coalesce(cv.visitors, 0),
      'signups', coalesce(cs.signups, 0),
      'conversionRate',
        case
          when coalesce(cv.visitors, 0) > 0 then
            least(100.0, round((coalesce(cs.signups, 0)::numeric * 100.0) / cv.visitors, 1))
          else null
        end
    ) order by coalesce(cv.visitors, 0) desc, coalesce(cs.signups, 0) desc, c.channel asc
  ), '[]'::jsonb)
  into v_channel_breakdown
  from all_ch c
  left join ch_visitors cv on cv.channel = c.channel
  left join ch_signups cs on cs.channel = c.channel;

  -- 3. 次日留存（D1）与七日留存（D7）队列分析
  with cohort_users as (
    select
      id as user_id,
      (created_at at time zone 'Asia/Shanghai')::date as cohort_date
    from public.profiles
    where (created_at at time zone 'Asia/Shanghai')::date between v_start and v_today
  ),
  user_active_days as (
    select user_id, event_date as active_date
    from private.analytics_events
    where user_id is not null and event_date >= v_start
    union
    select user_id, (created_at at time zone 'Asia/Shanghai')::date as active_date
    from public.mood_records
    where (created_at at time zone 'Asia/Shanghai')::date >= v_start
    union
    select author_id as user_id, (created_at at time zone 'Asia/Shanghai')::date as active_date
    from private.treehole_posts
    where author_id is not null and (created_at at time zone 'Asia/Shanghai')::date >= v_start
    union
    select author_id as user_id, exchange_date as active_date
    from private.secret_envelopes
    where author_id is not null and exchange_date >= v_start
  ),
  cohort_calc as (
    select
      cu.cohort_date,
      count(*)::int as cohort_size,
      count(*) filter (
        where cu.cohort_date <= v_today - 1
          and exists (
            select 1 from user_active_days uad
            where uad.user_id = cu.user_id and uad.active_date = cu.cohort_date + 1
          )
      )::int as d1_retained,
      count(*) filter (
        where cu.cohort_date <= v_today - 7
          and exists (
            select 1 from user_active_days uad
            where uad.user_id = cu.user_id and uad.active_date = cu.cohort_date + 7
          )
      )::int as d7_retained
    from cohort_users cu
    group by cu.cohort_date
    order by cu.cohort_date desc
  )
  select
    coalesce(sum(case when cc.cohort_date <= v_today - 1 then cc.cohort_size else 0 end), 0)::int,
    coalesce(sum(cc.d1_retained), 0)::int,
    coalesce(sum(case when cc.cohort_date <= v_today - 7 then cc.cohort_size else 0 end), 0)::int,
    coalesce(sum(cc.d7_retained), 0)::int,
    coalesce(jsonb_agg(
      jsonb_build_object(
        'cohortDate', to_char(cc.cohort_date, 'YYYY-MM-DD'),
        'cohortSize', cc.cohort_size,
        'd1Retained', cc.d1_retained,
        'd1Rate',
          case
            when cc.cohort_date <= v_today - 1 and cc.cohort_size > 0 then
              round((cc.d1_retained::numeric * 100.0) / cc.cohort_size, 1)
            else null
          end,
        'd7Retained', cc.d7_retained,
        'd7Rate',
          case
            when cc.cohort_date <= v_today - 7 and cc.cohort_size > 0 then
              round((cc.d7_retained::numeric * 100.0) / cc.cohort_size, 1)
            else null
          end
      ) order by cc.cohort_date desc
    ), '[]'::jsonb)
  into v_d1_eligible, v_d1_retained, v_d7_eligible, v_d7_retained, v_retention_cohorts
  from cohort_calc cc;

  return jsonb_build_object(
    'windowDays', v_days,
    'generatedAt', now(),
    'summary', jsonb_build_object(
      'totalUsers', v_total_users,
      'todayVisitors', coalesce((v_today_row ->> 'visitors')::int, 0),
      'todayPageViews', coalesce((v_today_row ->> 'pageViews')::int, 0),
      'todayNewUsers', coalesce((v_today_row ->> 'newUsers')::int, 0),
      'todayActiveUsers', coalesce((v_today_row ->> 'activeUsers')::int, 0),
      'todayMoodCheckins', coalesce((v_today_row ->> 'moodCheckins')::int, 0),
      'todayTreeholePosts', coalesce((v_today_row ->> 'treeholePosts')::int, 0),
      'todaySecretExchanges', coalesce((v_today_row ->> 'secretExchanges')::int, 0),
      'todayShredderVisits', coalesce((v_today_row ->> 'shredderVisits')::int, 0),
      'totalMoodCheckins', v_total_moods,
      'totalTreeholePosts', v_total_posts,
      'totalSecretExchanges', v_total_secrets,
      'totalShredderVisits', v_total_shredder,
      'pendingReports', v_pending_reports,
      'd1EligibleUsers', v_d1_eligible,
      'd1RetainedUsers', v_d1_retained,
      'd1RetentionRate', case when v_d1_eligible > 0 then round((v_d1_retained::numeric * 100.0) / v_d1_eligible, 1) else null end,
      'd7EligibleUsers', v_d7_eligible,
      'd7RetainedUsers', v_d7_retained,
      'd7RetentionRate', case when v_d7_eligible > 0 then round((v_d7_retained::numeric * 100.0) / v_d7_eligible, 1) else null end
    ),
    'dailySeries', v_daily_series,
    'channelBreakdown', v_channel_breakdown,
    'retentionCohorts', v_retention_cohorts
  );
end;
$$;

revoke execute on function public.admin_get_ops_dashboard(int) from public;
grant execute on function public.admin_get_ops_dashboard(int) to authenticated;
