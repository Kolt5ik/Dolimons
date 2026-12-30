begin;

create or replace function app_private.valid_profile(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  h jsonb;
  point jsonb;
  previous_at timestamptz := '-infinity';
  point_at timestamptz;
  allowed_badges constant text[] := array[
    'contributor','sword-fighting-champion','roli-award-winner','roli-award-nominee',
    'event-winner','game-night-winner','booster','roligang',
    'boundless-trader','active-trader','frequent-trader','trade-advertiser','verified',
    'value-20m','value-10m','value-5m','value-1m','value-500k','value-100k',
    'lucky-cat','serial-1','l337','sequential-serial','low-serial',
    'big-dominator','dominator','sparkly','federated','enduring','epic-blade-collector',
    'evening-royalty','noobie','noob','rare-supremist','rare-enthusiast','rare-owner',
    'uncontrollable-addiction','unhealthy-obsession','modest-enthusiasm',
    'mega-hoarder','hoarder','mini-hoarder','incurable-collector','devout-collector',
    'collector','accessorized'
  ];
begin
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 65536
    or not (p ?& array['username','displayName','avatar','robloxId','holdings','chartMode','manualPoints'])
    or p - array['username','displayName','avatar','robloxId','holdings','chartMode','manualPoints','badges','wishlist'] <> '{}'::jsonb then return false; end if;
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
  if p ? 'badges' then
    if jsonb_typeof(p->'badges') <> 'array' or jsonb_array_length(p->'badges') > 46 then return false; end if;
    for h in select value from jsonb_array_elements(p->'badges') loop
      if jsonb_typeof(h) <> 'string' or not ((h #>> '{}') = any(allowed_badges)) then return false; end if;
    end loop;
    if (select count(distinct value) from jsonb_array_elements(p->'badges')) <> jsonb_array_length(p->'badges') then return false; end if;
  end if;
  if p ? 'wishlist' then
    if jsonb_typeof(p->'wishlist') <> 'array' or jsonb_array_length(p->'wishlist') > 60 then return false; end if;
    for h in select value from jsonb_array_elements(p->'wishlist') loop
      if jsonb_typeof(h) <> 'string' or (h #>> '{}') !~ '^[12]:[1-9][0-9]{0,15}$' then return false; end if;
    end loop;
    if (select count(distinct value) from jsonb_array_elements(p->'wishlist')) <> jsonb_array_length(p->'wishlist') then return false; end if;
  end if;
  return true;
exception when others then return false;
end;
$$;

commit;
