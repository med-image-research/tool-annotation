-- Keep adjudicator refusals separate from each doctor's own review snapshot.
ALTER TABLE finding_reviews
  ADD COLUMN IF NOT EXISTS adjudication_rejections jsonb NOT NULL DEFAULT '[]'::jsonb;
