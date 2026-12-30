begin;
select plan(8);
create temporary table trade_fixture (data jsonb);
insert into trade_fixture values ('{
  "username":"collector_test","displayName":"Collector","avatar":0,"robloxId":"",
  "holdings":[{"id":"1:31101391","quantity":2}],"chartMode":"auto","manualPoints":[],
  "badges":["verified"],"wishlist":[]
}');
select ok(app_private.valid_profile(data), 'legacy profile without trade count stays valid') from trade_fixture;
select ok(app_private.valid_profile(data || '{"tradeAdsCreated":0}'), 'zero accepted') from trade_fixture;
select ok(app_private.valid_profile(data || '{"tradeAdsCreated":146}'), 'editable count accepted') from trade_fixture;
select ok(app_private.valid_profile(data || '{"tradeAdsCreated":1000000000}'), 'maximum accepted') from trade_fixture;
select ok(not app_private.valid_profile(data || '{"tradeAdsCreated":-1}'), 'negative count rejected') from trade_fixture;
select ok(not app_private.valid_profile(data || '{"tradeAdsCreated":1.5}'), 'fraction rejected') from trade_fixture;
select ok(not app_private.valid_profile(data || '{"tradeAdsCreated":null}'), 'null rejected') from trade_fixture;
select ok(not app_private.valid_profile(data || '{"tradeAdsCreated":1000000001}'), 'oversized count rejected') from trade_fixture;
select * from finish();
rollback;
