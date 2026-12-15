CREATE TEMP TABLE demo_findings ON COMMIT DROP AS
SELECT DISTINCT finding_id, image_id FROM finding_reviews
WHERE user_id IN ('user1', 'user2', 'user3');

-- Refuse to reset a finding that also contains a real doctor's assessment.
CREATE TEMP TABLE demo_removal_guard (
  real_reviews integer CONSTRAINT demo_accounts_must_not_share_findings_with_real_reviews CHECK (real_reviews = 0)
) ON COMMIT DROP;
INSERT INTO demo_removal_guard
SELECT COUNT(*) FROM finding_reviews r JOIN demo_findings d ON d.finding_id = r.finding_id
WHERE r.user_id NOT IN ('user1', 'user2', 'user3');

DELETE FROM users WHERE id IN ('user1', 'user2', 'user3');

UPDATE reference_findings f
SET verification_status = 'pending', consensus_status = 'pending', final_reviewer_id = NULL, updated_at = NOW()
FROM demo_findings d WHERE f.id = d.finding_id;

UPDATE cases c
SET verified_findings = a.verified,
    conflict_findings = a.conflicts,
    consensus_status = CASE
      WHEN a.conflicts > 0 THEN 'conflict'
      WHEN a.total > 0 AND a.resolved = a.total THEN 'resolved'
      WHEN a.total > 0 AND (a.agreed = a.total OR a.verified = a.total) THEN 'agreed'
      WHEN a.in_progress > 0 THEN 'in_progress'
      ELSE 'pending'
    END,
    updated_at = NOW()
FROM (
  SELECT image_id, COUNT(*)::integer total,
    COUNT(*) FILTER (WHERE verification_status = 'verified')::integer verified,
    COUNT(*) FILTER (WHERE consensus_status = 'conflict')::integer conflicts,
    COUNT(*) FILTER (WHERE consensus_status = 'resolved')::integer resolved,
    COUNT(*) FILTER (WHERE consensus_status IN ('agreed', 'resolved'))::integer agreed,
    COUNT(*) FILTER (WHERE consensus_status <> 'pending' OR verification_status = 'verified')::integer in_progress
  FROM reference_findings
  WHERE image_id IN (SELECT image_id FROM demo_findings)
  GROUP BY image_id
) a
WHERE c.image_id = a.image_id;
