-- Keep clinical predictions and review history; remove execution diagnostics.
ALTER TABLE users DROP COLUMN IF EXISTS password_hash;
ALTER TABLE model_inferences DROP COLUMN IF EXISTS run_id;
ALTER TABLE model_inferences DROP COLUMN IF EXISTS latency_ms;
ALTER TABLE model_inferences DROP COLUMN IF EXISTS raw_output;
DROP TABLE IF EXISTS inference_runs;
-- Retain referenced legacy identities solely for attribution of existing reviews.
UPDATE users SET is_active = FALSE WHERE id IN ('user1', 'user2', 'user3');
DELETE FROM users u
WHERE u.id IN ('user1', 'user2', 'user3')
  AND NOT EXISTS (SELECT 1 FROM finding_reviews r WHERE r.user_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM reference_findings f WHERE f.final_reviewer_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM cases c WHERE c.resolved_by = u.id);
