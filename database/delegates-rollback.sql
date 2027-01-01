-- Removes delegate sign-in and coordinator updates. Set delegateDashboardOpen to false and release that first.
-- LOST for good: every post, its file and its history. Export ispae_2027.updates and update_events first.
-- Links and sessions need no export: delegates ask for a new link. Registrations, payments, abstracts and the email
-- queue are not touched. Safe to rerun.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP TABLE IF EXISTS ispae_2027.update_events;
DROP TABLE IF EXISTS ispae_2027.updates;
DROP TABLE IF EXISTS ispae_2027.delegate_sessions;
DROP TABLE IF EXISTS ispae_2027.delegate_links;
COMMIT;
