begin;
create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated, service_role;

create function app_private.valid_profile(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  h jsonb;
  point jsonb;
  previous_at timestamptz := '-infinity';
  point_at timestamptz;
begin
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 65536
    or not (p ?& array['username','displayName','avatar','robloxId','holdings','chartMode','manualPoints'])
    or p - array['username','displayName','avatar','robloxId','holdings','chartMode','manualPoints'] <> '{}'::jsonb then return false; end if;
  if jsonb_typeof(p->'username') <> 'string' or (p->>'username') !~ '^[A-Za-z0-9_]{3,20}$'
    or jsonb_typeof(p->'displayName') <> 'string' or length(p->>'displayName') not between 1 and 40
    or jsonb_typeof(p->'avatar') <> 'number' or (p->>'avatar') !~ '^[0-5]$'
    or jsonb_typeof(p->'robloxId') <> 'string' or (p->>'robloxId') !~ '^([1-9][0-9]{0,14})?$'
    or jsonb_typeof(p->'chartMode') <> 'string' or (p->>'chartMode') not in ('auto','manual')
    or jsonb_typeof(p->'holdings') <> 'array' or jsonb_typeof(p->'manualPoints') <> 'array' then return false; end if;
  if jsonb_array_length(p->'holdings') > 100 or jsonb_array_length(p->'manualPoints') > 240 then return false; end if;
  for h in select value from jsonb_array_elements(p->'holdings') loop
    if jsonb_typeof(h) <> 'object' or not (h ?& array['id','quantity'])
      or jsonb_typeof(h->'id') <> 'string' or (h->>'id') !~ '^[12]:[1-9][0-9]{0,15}$'
      or jsonb_typeof(h->'quantity') <> 'number' or (h->>'quantity') !~ '^[1-9][0-9]{0,2}$' then return false; end if;
  end loop;
  if (select count(distinct value->>'id') from jsonb_array_elements(p->'holdings')) <> jsonb_array_length(p->'holdings') then return false; end if;
  if p->>'chartMode' = 'manual' and jsonb_array_length(p->'manualPoints') = 0 then return false; end if;
  for point in select value from jsonb_array_elements(p->'manualPoints') loop
    if jsonb_typeof(point) <> 'object' or not (point ?& array['at','value','rap'])
      or jsonb_typeof(point->'at') <> 'string' or (point->>'at') !~ '^\d{4}-\d{2}-\d{2}(T.*Z)?$'
      or jsonb_typeof(point->'value') <> 'number' or jsonb_typeof(point->'rap') <> 'number'
      or (point->>'value') !~ '^[0-9]+$' or (point->>'rap') !~ '^[0-9]+$'
      or (point->>'value')::numeric > 1000000000000000 or (point->>'rap')::numeric > 1000000000000000 then return false; end if;
    point_at := (point->>'at')::timestamptz;
    if point_at <= previous_at then return false; end if;
    previous_at := point_at;
  end loop;
  return true;
exception when others then return false;
end;
$$;
revoke all on function app_private.valid_profile(jsonb) from public;
grant execute on function app_private.valid_profile(jsonb) to authenticated, service_role;

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null check (app_private.valid_profile(data)),
  username text generated always as (data->>'username') stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_username_unique on public.profiles(lower(username));
create index profiles_recent on public.profiles(updated_at desc);

create table public.site_creator (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references public.profiles(user_id) on delete cascade
);
create table public.site_staff (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  role text not null check (role in ('Administrator','Moderator','Developer'))
);

-- shortcut: one shared JSON catalog suits a small site; use indexed quote rows for thousands of active profiles.
create table public.market_cache (
  singleton boolean primary key default true check (singleton),
  items jsonb not null check (jsonb_typeof(items)='array' and jsonb_array_length(items) between 100 and 10000),
  as_of timestamptz not null,
  source text not null
);
create table public.sync_state (
  singleton boolean primary key default true check (singleton),
  next_attempt_at timestamptz,
  last_error_code text
);
insert into public.sync_state(singleton) values (true);

create table public.portfolio_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  at timestamptz not null default clock_timestamp(),
  value bigint not null check (value between 0 and 9007199254740991),
  rap bigint not null check (rap between 0 and 9007199254740991),
  count integer not null check (count between 0 and 99900)
);
create index portfolio_history_user_time on public.portfolio_history(user_id,at desc);

alter table public.profiles enable row level security;
alter table public.site_creator enable row level security;
alter table public.site_staff enable row level security;
alter table public.market_cache enable row level security;
alter table public.sync_state enable row level security;
alter table public.portfolio_history enable row level security;
revoke all on public.profiles, public.site_creator, public.site_staff, public.market_cache,
  public.sync_state, public.portfolio_history from anon, authenticated;
grant select on public.profiles, public.site_creator, public.site_staff, public.market_cache,
  public.portfolio_history to anon, authenticated;
grant insert(user_id,data), update(user_id,data) on public.profiles to authenticated;
grant delete on public.profiles to authenticated;
grant all on public.profiles, public.site_creator, public.site_staff, public.market_cache,
  public.sync_state, public.portfolio_history to service_role;
grant usage, select on sequence public.portfolio_history_id_seq to service_role;

create policy profiles_read on public.profiles for select to anon, authenticated using (true);
create policy profiles_insert on public.profiles for insert to authenticated with check ((select auth.uid())=user_id);
create policy profiles_update on public.profiles for update to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy profiles_delete on public.profiles for delete to authenticated using ((select auth.uid())=user_id);
create policy creator_read on public.site_creator for select to anon, authenticated using (true);
create policy staff_read on public.site_staff for select to anon, authenticated using (true);
create policy market_read on public.market_cache for select to anon, authenticated using (true);
create policy history_read on public.portfolio_history for select to anon, authenticated using (true);

create function app_private.record_portfolio(p_user uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  profile_data jsonb;
  quotes jsonb;
  total_value numeric;
  total_rap numeric;
  total_count integer;
  missing bigint;
  last_value bigint;
  last_rap bigint;
  last_count integer;
begin
  select data into profile_data from public.profiles where user_id=p_user for update;
  if not found then return 0; end if;
  select items into quotes from public.market_cache where singleton;
  select coalesce(sum(coalesce(q.value,q.rap)*h.quantity),0),
         coalesce(sum(q.rap*h.quantity),0), coalesce(sum(h.quantity),0),
         count(*) filter (where q.id is null or coalesce(q.value,q.rap) is null or q.rap is null)
  into total_value,total_rap,total_count,missing
  from jsonb_to_recordset(profile_data->'holdings') as h(id text,quantity integer)
  left join jsonb_to_recordset(coalesce(quotes,'[]'::jsonb)) as q(id text,value numeric,rap numeric) on h.id=q.id;
  if missing > 0 or total_value > 9007199254740991 or total_rap > 9007199254740991 then return 0; end if;
  select value,rap,count into last_value,last_rap,last_count
    from public.portfolio_history where user_id=p_user order by at desc,id desc limit 1;
  if total_value is not distinct from last_value and total_rap is not distinct from last_rap
    and total_count is not distinct from last_count then return 0; end if;
  insert into public.portfolio_history(user_id,value,rap,count) values(p_user,total_value,total_rap,total_count);
  return 1;
end;
$$;
revoke all on function app_private.record_portfolio(uuid) from public;
grant execute on function app_private.record_portfolio(uuid) to service_role;

create function app_private.profile_updated()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := clock_timestamp(); return new; end;
$$;
create function app_private.profile_snapshot()
returns trigger language plpgsql security definer set search_path = '' as $$
begin perform app_private.record_portfolio(new.user_id); return new; end;
$$;
revoke all on function app_private.profile_updated(), app_private.profile_snapshot() from public;
create trigger profile_updated before update on public.profiles for each row execute function app_private.profile_updated();
create trigger profile_snapshot after insert or update of data on public.profiles for each row execute function app_private.profile_snapshot();

create function public.apply_catalog(p_items jsonb,p_as_of timestamptz,p_source text)
returns integer language plpgsql set search_path = '' as $$
declare
  person record;
  snapshots integer := 0;
  current_time timestamptz;
  item jsonb;
begin
  perform pg_advisory_xact_lock(614825);
  if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 100 and 10000
    or p_as_of is null or p_as_of > clock_timestamp()+interval '5 minutes'
    or p_source is distinct from 'https://www.rolimons.com/catalog' then raise exception 'Invalid catalog snapshot'; end if;
  for item in select value from jsonb_array_elements(p_items) loop
    if not (item ?& array['id','name','value','rap']) or jsonb_typeof(item->'id')<>'string' or (item->>'id') !~ '^[12]:[1-9][0-9]{0,15}$'
      or jsonb_typeof(item->'name')<>'string'
      or jsonb_typeof(item->'value') not in ('number','null') or jsonb_typeof(item->'rap') not in ('number','null')
      or coalesce((item->>'value')::numeric,0) not between 0 and 1000000000000000
      or coalesce((item->>'rap')::numeric,0) not between 0 and 1000000000000000
      or coalesce((item->>'value')::numeric,0)<>trunc(coalesce((item->>'value')::numeric,0))
      or coalesce((item->>'rap')::numeric,0)<>trunc(coalesce((item->>'rap')::numeric,0)) then
      raise exception 'Invalid quote'; end if;
  end loop;
  if (select count(distinct value->>'id') from jsonb_array_elements(p_items))<>jsonb_array_length(p_items) then raise exception 'Duplicate quotes'; end if;
  select as_of into current_time from public.market_cache where singleton;
  if current_time is not null and p_as_of<=current_time then return 0; end if;
  insert into public.market_cache(singleton,items,as_of,source) values(true,p_items,p_as_of,p_source)
    on conflict(singleton) do update set items=excluded.items,as_of=excluded.as_of,source=excluded.source;
  for person in select user_id from public.profiles order by user_id loop
    snapshots := snapshots + app_private.record_portfolio(person.user_id);
  end loop;
  update public.sync_state set next_attempt_at=null,last_error_code=null where singleton;
  return snapshots;
end;
$$;
revoke all on function public.apply_catalog(jsonb,timestamptz,text) from public, anon, authenticated;
grant execute on function public.apply_catalog(jsonb,timestamptz,text) to service_role;
commit;
