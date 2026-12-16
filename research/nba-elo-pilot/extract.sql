-- Read only. Redirect JSON rows to a private file outside this repository.
-- Timestamps are UTC Unix microseconds. Selection probability belongs to the selected side.
select jsonb_build_array(
 id::text, event_id, slate_date::text, matchup,
 (extract(epoch from starts_at)*1000000)::bigint,
 (extract(epoch from captured_at)*1000000)::bigint,
 (extract(epoch from created_at)*1000000)::bigint,
 selection_home, model_probability::float8, snapshot->'neutral',
 snapshot->>'engine', snapshot->'researchOnly',
 (snapshot ? 'labSample' or snapshot::text ilike '%"labSample"%'),
 result, final_home_score::int, final_away_score::int,
 (extract(epoch from graded_at)*1000000)::bigint,
 (extract(epoch from updated_at)*1000000)::bigint
) as game
from public.ai_predictions
where sport='nba' and market='moneyline' and model_version='nba-v1'
  and slate_date between '2026-10-20' and '2026-12-27'
order by id;
