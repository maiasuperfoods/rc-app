-- A brand can supply its own Claude API key, so the AI features run on their account rather
-- than the program's shared one. It lives in `integrations` like any other credential and is
-- encrypted by the same code, but it is not a data feed: nothing syncs from it, which is why
-- PROVIDERS in src/lib/integrations/store.ts deliberately leaves it out of the sync loop.
alter table integrations drop constraint if exists integrations_provider_check;
alter table integrations add constraint integrations_provider_check
  check (provider = any (array['shopify','meta','triple_whale','lifetimely','commslayer','anthropic']));
