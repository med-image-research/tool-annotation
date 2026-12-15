export async function ensureDatasetSchema(sql, schemaSql) {
  const [tables] =
    await sql`SELECT to_regclass('public.cases') AS cases_table, to_regclass('public.reference_findings') AS findings_table`;
  if (tables?.findings_table) {
    const columns =
      await sql`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reference_findings'`;
    const names = new Set(columns.map((column) => column.column_name));
    if (
      !tables.cases_table ||
      ![
        'abnormality_tag',
        'box_scores',
        'consensus_status',
        'original_finding_text',
      ].every((name) => names.has(name))
    ) {
      throw new Error(
        'Legacy database schema detected. Apply the appropriate migration before importing; existing annotations were not changed.'
      );
    }
  }
  const statements = schemaSql
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);
  for (const statement of statements) await sql.query(statement);
}

export async function seedDataset(sql, dataset) {
  const caseRecords = dataset.cases.map((item) => ({
    image_id: item.imageId,
    split: item.split,
    raw_finding_text: item.rawFindingText,
    raw_impression_text: item.rawImpressionText,
    atomic_impression: item.atomicImpression,
    preview_text: item.previewText,
    total_findings: item.totalFindings,
    abnormal_findings: item.abnormalFindings,
    normal_findings: item.normalFindings,
    suspicious_findings: item.suspiciousFindings,
    uncertain_findings: item.uncertainFindings,
    total_bboxes: item.totalBboxes,
    verified_findings: item.verifiedFindings,
    conflict_findings: item.conflictFindings,
    consensus_status: item.consensusStatus,
    updated_at: new Date().toISOString(),
  }));
  const findingRecords = dataset.findings.map((item) => ({
    id: item.id,
    image_id: item.imageId,
    rf_label: item.rfLabel,
    rf_index: item.rfIndex,
    finding_text: item.findingText,
    original_finding_text: item.originalFindingText,
    abnormality_tag: item.abnormalityTag,
    abnormality_status: item.abnormalityStatus,
    boxes: item.boxes,
    box_scores: item.boxScores,
    box_count: item.boxCount,
    verification_status: item.verificationStatus,
    consensus_status: item.consensusStatus,
    doctor_note: item.doctorNote,
    updated_at: item.updatedAt,
  }));
  let casesInserted = 0;
  let findingsInserted = 0;
  const CASE_BATCH = 500;
  for (let i = 0; i < caseRecords.length; i += CASE_BATCH) {
    const batch = caseRecords.slice(i, i + CASE_BATCH);
    const payload = JSON.stringify(batch);
    const inserted = await sql`
      INSERT INTO cases (
        image_id, split, raw_finding_text, raw_impression_text,
        atomic_impression, preview_text,
        total_findings, abnormal_findings, normal_findings,
        suspicious_findings, uncertain_findings, total_bboxes,
        verified_findings, conflict_findings, consensus_status, updated_at
      )
      SELECT
        x.image_id, x.split, x.raw_finding_text, x.raw_impression_text,
        x.atomic_impression, x.preview_text,
        x.total_findings, x.abnormal_findings, x.normal_findings,
        x.suspicious_findings, x.uncertain_findings, x.total_bboxes,
        x.verified_findings, x.conflict_findings, x.consensus_status, x.updated_at::timestamptz
      FROM jsonb_to_recordset(${payload}::jsonb) AS x(
        image_id text, split text, raw_finding_text text, raw_impression_text text,
        atomic_impression jsonb, preview_text text,
        total_findings int, abnormal_findings int, normal_findings int,
        suspicious_findings int, uncertain_findings int, total_bboxes int,
        verified_findings int, conflict_findings int, consensus_status text, updated_at text
      )
      ON CONFLICT (image_id) DO NOTHING
      RETURNING image_id
    `;
    casesInserted += inserted.length;
  }

  const FINDING_BATCH = 1000;
  for (let i = 0; i < findingRecords.length; i += FINDING_BATCH) {
    const batch = findingRecords.slice(i, i + FINDING_BATCH);
    const payload = JSON.stringify(batch);
    const inserted = await sql`
      INSERT INTO reference_findings (
        id, image_id, rf_label, rf_index, finding_text, original_finding_text,
        abnormality_tag, abnormality_status, boxes, box_scores,
        box_count, verification_status, consensus_status,
        doctor_note, updated_at
      )
      SELECT
        x.id, x.image_id, x.rf_label, x.rf_index, x.finding_text, x.original_finding_text,
        x.abnormality_tag, x.abnormality_status, x.boxes, x.box_scores,
        x.box_count, x.verification_status, x.consensus_status,
        x.doctor_note, x.updated_at::timestamptz
      FROM jsonb_to_recordset(${payload}::jsonb) AS x(
        id text, image_id text, rf_label text, rf_index int, finding_text text, original_finding_text text,
        abnormality_tag text, abnormality_status text, boxes jsonb, box_scores jsonb,
        box_count int, verification_status text, consensus_status text,
        doctor_note text, updated_at text
      )
      ON CONFLICT (id) DO NOTHING
      RETURNING id
    `;
    findingsInserted += inserted.length;
  }
  return { casesInserted, findingsInserted };
}
