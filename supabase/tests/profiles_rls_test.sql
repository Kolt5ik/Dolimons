begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(20);

insert into auth.users(id, email) values
  ('11111111-1111-4111-8111-111111111111', 'owner@example.test'),
  ('22222222-2222-4222-8222-222222222222', 'other@example.test');

set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select results_eq(
  $$insert into public.profiles(user_id, data) values
    ('11111111-1111-4111-8111-111111111111',
     '{"username":"owner","displayName":"Owner","avatar":0,"robloxId":"","holdings":[],"chartMode":"auto","manualPoints":[]}')
    returning username$$,
  array['owner'], 'owner creates their profile');
select results_eq(
  $$update public.profiles set data = jsonb_set(data, '{displayName}', '"Updated"')
    where user_id='11111111-1111-4111-8111-111111111111' returning data->>'displayName'$$,
  array['Updated'], 'owner edits their profile');

set local request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select is_empty(
  $$update public.profiles set data = jsonb_set(data, '{displayName}', '"Stolen"')
    where user_id='11111111-1111-4111-8111-111111111111' returning user_id$$,
  'stranger cannot update owner profile');
select is_empty(
  $$delete from public.profiles where user_id='11111111-1111-4111-8111-111111111111' returning user_id$$,
  'stranger cannot delete owner profile');
select throws_ok(
  $$insert into public.profiles(user_id,data) values
    ('11111111-1111-4111-8111-111111111111',
     '{"username":"stolen","displayName":"Stolen","avatar":0,"robloxId":"","holdings":[],"chartMode":"auto","manualPoints":[]}')$$,
  '42501', null, 'stranger cannot insert as owner');
select throws_ok(
  $$insert into public.site_creator(singleton,user_id) values(true,'22222222-2222-4222-8222-222222222222')$$,
  '42501', null, 'member cannot grant themselves creator badge');
select throws_ok(
  $$insert into public.site_staff(user_id,role) values('22222222-2222-4222-8222-222222222222','Administrator')$$,
  '42501', null, 'member cannot appoint staff');
select throws_ok(
  $$update public.market_cache set source='tampered'$$,
  '42501', null, 'member cannot edit shared prices');
select throws_ok(
  $$insert into public.portfolio_history(user_id,at,value,rap,count)
    values('11111111-1111-4111-8111-111111111111',now(),1,1,1)$$,
  '42501', null, 'member cannot forge automatic history');
select throws_ok(
  $$select public.apply_catalog('[]',now(),'tampered')$$,
  '42501', null, 'member cannot invoke quote updater');

set local role anon;
select results_eq(
  $$select data->>'displayName' from public.profiles where username='owner'$$,
  array['Updated'], 'anonymous visitor reads public profile and denied write changed nothing');
select throws_ok(
  $$delete from public.profiles$$,
  '42501', null, 'anonymous visitor cannot delete profiles');
select throws_ok(
  $$update public.profiles set data=data$$,
  '42501', null, 'anonymous visitor cannot update profiles');
select throws_ok(
  $$insert into public.profiles(user_id,data) values('22222222-2222-4222-8222-222222222222','{}')$$,
  '42501', null, 'anonymous visitor cannot create profiles');
select is_empty($$select * from public.site_creator$$, 'no creator is assigned automatically');
select lives_ok($$select * from public.portfolio_history$$, 'automatic history is publicly readable');

set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select throws_ok(
  $$update public.profiles set data=jsonb_set(data,'{holdings}','[{"id":"1:1","quantity":-1}]')
    where user_id='11111111-1111-4111-8111-111111111111'$$,
  '23514', null, 'negative quantity fails server validation');
select throws_ok(
  $$update public.profiles set data=jsonb_set(data,'{username}','"<script>"')
    where user_id='11111111-1111-4111-8111-111111111111'$$,
  '23514', null, 'invalid username fails server validation');
select results_eq(
  $$delete from public.profiles where user_id='11111111-1111-4111-8111-111111111111' returning username$$,
  array['owner'], 'owner can delete their profile');
select is_empty(
  $$select * from public.portfolio_history where user_id='11111111-1111-4111-8111-111111111111'$$,
  'deleting profile removes its public history');
select * from finish();
rollback;
