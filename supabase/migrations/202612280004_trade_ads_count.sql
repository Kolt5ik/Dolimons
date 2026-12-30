begin;

-- Reuse all existing inventory, badge and chart validation without rewriting any profile.
alter function app_private.valid_profile(jsonb) rename to valid_profile_without_trade_ads;

create function app_private.valid_profile(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
begin
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 65536 then return false; end if;
  if p ? 'tradeAdsCreated' then
    if jsonb_typeof(p->'tradeAdsCreated') <> 'number'
      or (p->>'tradeAdsCreated') !~ '^(0|[1-9][0-9]{0,9})$'
      or (p->>'tradeAdsCreated')::numeric > 1000000000 then return false; end if;
  end if;
  return app_private.valid_profile_without_trade_ads(p - 'tradeAdsCreated');
exception when others then return false;
end;
$$;
revoke all on function app_private.valid_profile(jsonb) from public;
grant execute on function app_private.valid_profile(jsonb) to authenticated, service_role;

-- The old CHECK references the renamed function by OID, so bind it to the new validator.
alter table public.profiles drop constraint profiles_data_check;
alter table public.profiles add constraint profiles_data_check check (app_private.valid_profile(data));

commit;
