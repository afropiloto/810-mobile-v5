-- Notes shown to admins on a market: who/what drafted it and why (e.g. the market agent's
-- reasoning for the line and timing). Never shown to users.
alter table lockin.markets add column if not exists draft_notes text;
