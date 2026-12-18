-- Dec 18 2026: college basketball and MLB save closing quotes (quote-only) so Market Check can
-- score them. Only the sport CHECK on the quote table changes. Existing rows, grants and RLS are
-- untouched. Decision and signal tables stay nfl/cfb/nba: no CBB or MLB decisions are written.
alter table public.betting_quote_snapshots drop constraint if exists betting_quote_snapshots_sport_check;
alter table public.betting_quote_snapshots add constraint betting_quote_snapshots_sport_check check (sport = any (array['nfl'::text,'cfb'::text,'nba'::text,'cbb'::text,'mlb'::text]));
