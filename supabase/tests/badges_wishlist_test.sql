begin;
select plan(12);

create temporary table badge_fixture (data jsonb);
insert into badge_fixture values ('{
  "username":"collector_test","displayName":"Collector","avatar":0,"robloxId":"",
  "holdings":[{"id":"1:31101391","quantity":2}],"chartMode":"auto","manualPoints":[]
}');

select ok(app_private.valid_profile(data), 'legacy profiles stay valid') from badge_fixture;
select ok(app_private.valid_profile(data || '{"badges":["verified","value-20m"],"wishlist":["1:31101391"]}'), 'new fields accepted') from badge_fixture;
select ok(not app_private.valid_profile(data || '{"badges":["creator"]}'), 'creator cannot be self-issued') from badge_fixture;
select ok(not app_private.valid_profile(data || '{"badges":["Administrator"]}'), 'staff cannot be self-issued') from badge_fixture;
select ok(not app_private.valid_profile(data || '{"badges":["verified","verified"]}'), 'duplicate badges rejected') from badge_fixture;
select ok(not app_private.valid_profile(data || '{"badges":null}'), 'null badges rejected') from badge_fixture;
select ok(not app_private.valid_profile(data || '{"wishlist":["1:1","1:1"]}'), 'duplicate wishlist rejected') from badge_fixture;
select ok(not app_private.valid_profile(data || '{"wishlist":["<script>"]}'), 'invalid wishlist ids rejected') from badge_fixture;
select ok(not app_private.valid_profile(data || '{"wishlist":null}'), 'null wishlist rejected') from badge_fixture;
select ok(not app_private.valid_profile(data || jsonb_build_object('wishlist',
  (select jsonb_agg('1:' || n) from generate_series(1,61) n))), 'wishlist bounded to sixty items') from badge_fixture;
select ok(app_private.valid_profile(data || '{"badges":[],"wishlist":[]}'), 'empty optional fields accepted') from badge_fixture;
select ok(not app_private.valid_profile(data || '{"role":"Administrator"}'), 'unknown privilege fields rejected') from badge_fixture;

select * from finish();
rollback;
