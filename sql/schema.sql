CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'reviewer',
  reviewer_slot INTEGER UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cases (
  image_id TEXT PRIMARY KEY,
  split TEXT NOT NULL DEFAULT 'train',
  raw_finding_text TEXT NOT NULL DEFAULT '',
  raw_impression_text TEXT NOT NULL DEFAULT '',
  atomic_impression JSONB NOT NULL DEFAULT '[]'::jsonb,
  preview_text TEXT NOT NULL DEFAULT '',
  total_findings INTEGER NOT NULL DEFAULT 0,
  abnormal_findings INTEGER NOT NULL DEFAULT 0,
  normal_findings INTEGER NOT NULL DEFAULT 0,
  suspicious_findings INTEGER NOT NULL DEFAULT 0,
  uncertain_findings INTEGER NOT NULL DEFAULT 0,
  total_bboxes INTEGER NOT NULL DEFAULT 0,
  verified_findings INTEGER NOT NULL DEFAULT 0,
  conflict_findings INTEGER NOT NULL DEFAULT 0,
  consensus_status TEXT NOT NULL DEFAULT 'pending',
  resolved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reference_findings (
  id TEXT PRIMARY KEY,
  image_id TEXT NOT NULL REFERENCES cases(image_id) ON DELETE CASCADE,
  rf_label TEXT NOT NULL,
  rf_index INTEGER NOT NULL DEFAULT 0,
  finding_text TEXT NOT NULL,
  original_finding_text TEXT NOT NULL DEFAULT '',
  abnormality_tag TEXT NOT NULL DEFAULT 'BÌNH THƯỜNG',
  abnormality_status TEXT NOT NULL DEFAULT 'normal',
  boxes JSONB NOT NULL DEFAULT '[]'::jsonb,
  box_scores JSONB NOT NULL DEFAULT '[]'::jsonb,
  box_count INTEGER NOT NULL DEFAULT 0,
  verification_status TEXT NOT NULL DEFAULT 'pending',
  consensus_status TEXT NOT NULL DEFAULT 'pending',
  final_reviewer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  doctor_note TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS finding_reviews (
  id BIGSERIAL PRIMARY KEY,
  finding_id TEXT NOT NULL REFERENCES reference_findings(id) ON DELETE CASCADE,
  image_id TEXT NOT NULL REFERENCES cases(image_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  decision TEXT NOT NULL DEFAULT 'approved',
  finding_text_snapshot TEXT NOT NULL DEFAULT '',
  abnormality_tag_snapshot TEXT NOT NULL DEFAULT '',
  boxes_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  note TEXT NOT NULL DEFAULT '',
  is_final_resolution BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (finding_id, user_id)
);

CREATE TABLE IF NOT EXISTS inference_runs (
  run_id TEXT PRIMARY KEY,
  run_batch_id TEXT NOT NULL DEFAULT '',
  model_name TEXT NOT NULL,
  model_version TEXT NOT NULL DEFAULT '',
  configuration JSONB,
  environment JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS model_inferences (
  id BIGSERIAL PRIMARY KEY,
  run_id TEXT REFERENCES inference_runs(run_id) ON DELETE SET NULL,
  image_id TEXT NOT NULL REFERENCES cases(image_id) ON DELETE CASCADE,
  finding_id TEXT REFERENCES reference_findings(id) ON DELETE SET NULL,
  run_batch_id TEXT NOT NULL DEFAULT '',
  model_name TEXT NOT NULL,
  model_version TEXT NOT NULL DEFAULT '',
  predicted_finding TEXT NOT NULL DEFAULT '',
  predicted_boxes JSONB NOT NULL DEFAULT '[]'::jsonb,
  latency_ms INTEGER,
  raw_output JSONB,
  is_selected BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cases_split_status
  ON cases (split, consensus_status, image_id);

CREATE INDEX IF NOT EXISTS idx_cases_abnormal
  ON cases (abnormal_findings, image_id);

CREATE INDEX IF NOT EXISTS idx_cases_bboxes
  ON cases (total_bboxes, image_id);

CREATE INDEX IF NOT EXISTS idx_reference_findings_image_id
  ON reference_findings (image_id, rf_index);

CREATE INDEX IF NOT EXISTS idx_reference_findings_status
  ON reference_findings (verification_status, consensus_status);

CREATE INDEX IF NOT EXISTS idx_reference_findings_abnormality
  ON reference_findings (abnormality_status);

CREATE INDEX IF NOT EXISTS idx_finding_reviews_image_user
  ON finding_reviews (image_id, user_id);

CREATE INDEX IF NOT EXISTS idx_finding_reviews_finding
  ON finding_reviews (finding_id);

CREATE INDEX IF NOT EXISTS idx_inference_runs_batch_model
  ON inference_runs (run_batch_id, model_name);

CREATE INDEX IF NOT EXISTS idx_model_inferences_image_model
  ON model_inferences (image_id, model_name);

CREATE INDEX IF NOT EXISTS idx_model_inferences_finding_model
  ON model_inferences (finding_id, model_name);

CREATE INDEX IF NOT EXISTS idx_model_inferences_run_id
  ON model_inferences (run_id);
