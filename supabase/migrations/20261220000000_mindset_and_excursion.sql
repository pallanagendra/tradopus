-- Mindset: how the trader felt going in, how confident they were and whether they followed their plan.
-- Excursion: how far price went against (MAE) and for (MFE) the trade while it was open, in points.
-- Worked out from the trade's chart bars, or typed in by the trader.

alter table public.trades
  add column emotions text[] not null default '{}',
  add column confidence smallint check (confidence between 1 and 5),
  add column followed_plan boolean,
  add column mae_points numeric check (mae_points >= 0),
  add column mfe_points numeric check (mfe_points >= 0);
