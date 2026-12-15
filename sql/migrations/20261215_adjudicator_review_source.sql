-- Additive migration: retain reviewer snapshots and record the selected author.
ALTER TABLE finding_reviews
  ADD COLUMN IF NOT EXISTS source_review_user_id text REFERENCES users(id) ON DELETE SET NULL;
