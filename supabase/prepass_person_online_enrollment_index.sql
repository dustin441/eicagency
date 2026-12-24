-- PrePass Sales Overview: index for weekly online enrollment counts. ADDITIVE, about 1.5 MB.
-- Applied live 2026-12-24 as migration prepass_person_online_enrollment_index_20261224.
-- Without it, prepass_spend_vs_enrollment and prepass_enrollment_tracking read every Online Enrollment row in
-- mk.person (about 34,000 disk pages, 40 seconds). gclid is left out on purpose: an unusually long value would
-- exceed the index row limit and fail the nightly Marketo load.
-- Rollback: drop index mk.person_online_enrollment_created_idx;

create index if not exists person_online_enrollment_created_idx
  on mk.person (created_at) include (id)
  where lead_source = 'Online Enrollment';

comment on index mk.person_online_enrollment_created_idx is
  'Sales Overview: weekly online enrollment counts without reading every enrollment row. Undo: drop index mk.person_online_enrollment_created_idx;';
