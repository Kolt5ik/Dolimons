begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(10);

create function pg_temp.catalog(infernus_value bigint, include_infernus boolean default true)
returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object(
    'id',id,'name','Test item','value',value,'rap',rap,
    'price',null,'available',null,'premium',null,'type','Hat','image','','acronym','','demand',-1,'trend',-1
  )) from (
    select '1:31101391'::text id,infernus_value::numeric value,1973087::numeric rap where include_infernus
    union all
    select '1:'||n,1,1 from generate_series(10000,10099) n
  ) q;
$$;

select public.apply_catalog(pg_temp.catalog(70000000),now(),'https://www.rolimons.com/catalog');
insert into auth.users(id,email) values('33333333-3333-4333-8333-333333333333','pricing@example.test');
insert into public.profiles(user_id,data) values(
  '33333333-3333-4333-8333-333333333333',
  '{"username":"pricing","displayName":"Pricing","avatar":0,"robloxId":"","holdings":[{"id":"1:31101391","quantity":2}],"chartMode":"auto","manualPoints":[]}');

select is((select value from public.portfolio_history where user_id='33333333-3333-4333-8333-333333333333' order by id desc limit 1),
  140000000::bigint,'two Infernus initially contribute 140 million');
select is((select count(*) from public.portfolio_history where user_id='33333333-3333-4333-8333-333333333333'),
  1::bigint,'history starts with one actual valuation');
select public.apply_catalog(pg_temp.catalog(65000000),now()+interval '1 second','https://www.rolimons.com/catalog');
select is((select value from public.portfolio_history where user_id='33333333-3333-4333-8333-333333333333' order by id desc limit 1),
  130000000::bigint,'fall in shared quote reduces profile by ten million');
select is((select value from public.portfolio_history where user_id='33333333-3333-4333-8333-333333333333' order by id limit 1),
  140000000::bigint,'old valuation is not rewritten');
select is((select rap from public.portfolio_history where user_id='33333333-3333-4333-8333-333333333333' order by id desc limit 1),
  3946174::bigint,'Value changes do not overwrite RAP');
select is((select count(*) from public.portfolio_history where user_id='33333333-3333-4333-8333-333333333333'),
  2::bigint,'price change appends a snapshot');
select is(public.apply_catalog(pg_temp.catalog(90000000),now(),'https://www.rolimons.com/catalog'),
  0,'older source snapshot is ignored');
select is((select count(*) from public.portfolio_history where user_id='33333333-3333-4333-8333-333333333333'),
  2::bigint,'stale source adds no false history');
select public.apply_catalog(pg_temp.catalog(0,false),now()+interval '2 seconds','https://www.rolimons.com/catalog');
select is((select count(*) from public.portfolio_history where user_id='33333333-3333-4333-8333-333333333333'),
  2::bigint,'missing quote does not append a zero value');
select is((select value from public.portfolio_history where user_id='33333333-3333-4333-8333-333333333333' order by id desc limit 1),
  130000000::bigint,'last valid historical valuation survives a missing quote');
select * from finish();
rollback;
