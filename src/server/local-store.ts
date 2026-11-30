import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import { mapAbnormalityTag } from '@/domain/abnormality';
import { deriveCaseSummary } from '@/domain/consensus';
import { parseCleaned5400Csv } from '@/lib/csv-reader';
import type {
  BoundingBox,
  CaseFilter,
  CaseSummary,
  CasesPagePayload,
  DatasetStats,
  FindingMutationResponse,
  FindingPatchInput,
  ReferenceFinding,
  SplitFilter,
  VerificationStatus,
  XrayCase,
} from '@/lib/types';

const CLEANED_CSV_PATH = path.join(process.cwd(), 'data', 'ViX-Ray_Cleaned_5400.csv');
const PRE_CSV_PATH = path.join(process.cwd(), 'data', 'ViX-Ray_PreAnnotated.csv');
const LOCAL_CASES_PATH = path.join(process.cwd(), 'data', 'cases-store.json');
const LOCAL_FINDINGS_PATH = path.join(process.cwd(), 'data', 'findings-store.json');

let localWriteChain: Promise<void> = Promise.resolve();

async function ensureLocalSeed(): Promise<{
  cases: XrayCase[];
  findings: ReferenceFinding[];
}> {
  try {
    const [cRaw, fRaw] = await Promise.all([
      fs.readFile(LOCAL_CASES_PATH, 'utf-8'),
      fs.readFile(LOCAL_FINDINGS_PATH, 'utf-8'),
    ]);
    const localCases = JSON.parse(cRaw) as XrayCase[];
    const localFindings = JSON.parse(fRaw) as ReferenceFinding[];
    if (Array.isArray(localCases) && localCases.length > 0 && Array.isArray(localFindings)) {
      return { cases: localCases, findings: localFindings };
    }
  } catch {
  }

  const cleanedText = await fs.readFile(CLEANED_CSV_PATH, 'utf-8');
  let preText: string | undefined;
  try {
    preText = await fs.readFile(PRE_CSV_PATH, 'utf-8');
  } catch {
  }
  const parsed = parseCleaned5400Csv(cleanedText, preText);
  const findingsByImg = new Map<string, ReferenceFinding[]>();
  for (const f of parsed.findings) {
    const arr = findingsByImg.get(f.imageId) ?? [];
    arr.push(f);
    findingsByImg.set(f.imageId, arr);
  }
  const fullCases: XrayCase[] = parsed.cases.map((c) => ({
    ...c,
    findings: findingsByImg.get(c.imageId) ?? [],
  }));

  try {
    await fs.writeFile(LOCAL_CASES_PATH, JSON.stringify(fullCases), 'utf-8');
    await fs.writeFile(LOCAL_FINDINGS_PATH, JSON.stringify(parsed.findings), 'utf-8');
  } catch {
  }

  return { cases: fullCases, findings: parsed.findings };
}

async function writeLocalStore(
  localCases: XrayCase[],
  localFindings: ReferenceFinding[]
): Promise<void> {
  localWriteChain = localWriteChain.then(async () => {
    const tmpC = `${LOCAL_CASES_PATH}.tmp`;
    const tmpF = `${LOCAL_FINDINGS_PATH}.tmp`;
    await fs.writeFile(tmpC, JSON.stringify(localCases), 'utf-8');
    await fs.rename(tmpC, LOCAL_CASES_PATH);
    await fs.writeFile(tmpF, JSON.stringify(localFindings), 'utf-8');
    await fs.rename(tmpF, LOCAL_FINDINGS_PATH);
  });
  return localWriteChain;
}

export async function getLocalStats(): Promise<DatasetStats> {
  const { cases: localCases, findings: localFindings } = await ensureLocalSeed();
  const manualFindings = localFindings.filter((f) => f.boxes.length === 0).length;
  return localCases.reduce<DatasetStats>(
    (acc, c) => {
      acc.totalCases++;
      acc.totalFindings += c.totalFindings;
      acc.abnormalFindings += c.abnormalFindings;
      acc.normalFindings += c.normalFindings;
      acc.suspiciousFindings += c.suspiciousFindings;
      acc.uncertainFindings += c.uncertainFindings;
      acc.verifiedFindings += c.verifiedFindings;
      acc.totalBboxes += c.totalBboxes;
      if (c.consensusStatus === 'conflict') acc.conflictCases++;
      if (c.consensusStatus === 'agreed' || c.consensusStatus === 'resolved') acc.resolvedCases++;
      return acc;
    },
    {
      totalCases: 0,
      totalFindings: 0,
      abnormalFindings: 0,
      normalFindings: 0,
      suspiciousFindings: 0,
      uncertainFindings: 0,
      verifiedFindings: 0,
      conflictCases: 0,
      resolvedCases: 0,
      totalBboxes: 0,
      manualFindings,
    }
  );
}

export async function listLocalCases(params: {
  page: number;
  limit: number;
  filter: CaseFilter;
  split: SplitFilter;
  q: string;
}): Promise<CasesPagePayload> {
  const { cases: localCases } = await ensureLocalSeed();
  const qLower = params.q.toLowerCase();
  const offset = (params.page - 1) * params.limit;

  const filtered = localCases.filter((c) => {
    if (params.split !== 'all' && c.split !== params.split) return false;
    if (
      params.filter === 'pending' &&
      (c.consensusStatus === 'agreed' ||
        c.consensusStatus === 'resolved' ||
        (c.totalFindings > 0 && c.verifiedFindings === c.totalFindings))
    ) {
      return false;
    }
    if (params.filter === 'abnormal' && c.abnormalFindings === 0 && c.suspiciousFindings === 0) {
      return false;
    }
    if (params.filter === 'has_boxes' && c.totalBboxes === 0) return false;
    if (params.filter === 'manual' && c.manualFindings === 0) return false;
    if (params.filter === 'conflict' && c.consensusStatus !== 'conflict') return false;
    if (
      params.filter === 'verified' &&
      c.consensusStatus !== 'agreed' &&
      c.consensusStatus !== 'resolved' &&
      !(c.totalFindings > 0 && c.verifiedFindings === c.totalFindings)
    ) {
      return false;
    }
    if (qLower) {
      return (
        c.imageId.toLowerCase().includes(qLower) ||
        c.rawFindingText.toLowerCase().includes(qLower) ||
        c.previewText.toLowerCase().includes(qLower)
      );
    }
    return true;
  });

  const stats = await getLocalStats();
  return {
    cases: filtered.slice(offset, offset + params.limit),
    totalMatched: filtered.length,
    page: params.page,
    limit: params.limit,
    stats,
  };
}

export async function getLocalCaseDetail(imageId: string): Promise<XrayCase | null> {
  const { cases: localCases, findings: localFindings } = await ensureLocalSeed();
  const c = localCases.find((item) => item.imageId === imageId);
  if (!c) return null;
  return {
    ...c,
    findings: localFindings
      .filter((f) => f.imageId === imageId)
      .sort((a, b) => a.rfIndex - b.rfIndex),
  };
}

export async function updateLocalFinding(
  id: string,
  patch: FindingPatchInput,
  sanitizedBoxes: BoundingBox[] | undefined,
  nowIso: string
): Promise<FindingMutationResponse | null> {
  const { cases: localCases, findings: localFindings } = await ensureLocalSeed();
  const targetIdx = localFindings.findIndex((f) => f.id === id);
  if (targetIdx === -1) return null;

  const current = localFindings[targetIdx];
  const nextBoxes = sanitizedBoxes ?? current.boxes;
  const mappedTag =
    patch.abnormalityTag !== undefined
      ? mapAbnormalityTag(patch.abnormalityTag)
      : { tag: current.abnormalityTag, status: current.abnormalityStatus };

  const updated: ReferenceFinding = {
    ...current,
    boxes: nextBoxes,
    boxCount: nextBoxes.length,
    findingText: patch.findingText?.trim() || current.findingText,
    abnormalityTag: mappedTag.tag,
    abnormalityStatus: mappedTag.status,
    verificationStatus: patch.verificationStatus ?? current.verificationStatus,
    doctorNote: patch.doctorNote !== undefined ? patch.doctorNote : current.doctorNote,
    updatedAt: nowIso,
  };
  localFindings[targetIdx] = updated;

  let caseSummary: CaseSummary | null = null;
  const cIdx = localCases.findIndex((c) => c.imageId === current.imageId);
  if (cIdx >= 0) {
    const caseFindings = localFindings.filter((f) => f.imageId === current.imageId);
    const nextSummary = deriveCaseSummary({ ...localCases[cIdx], findings: caseFindings });
    localCases[cIdx] = { ...localCases[cIdx], ...nextSummary, findings: caseFindings };
    caseSummary = nextSummary;
  }

  await writeLocalStore(localCases, localFindings);
  return { finding: updated, caseSummary };
}

export async function verifyLocalCaseFindings(
  imageId: string,
  verificationStatus: VerificationStatus,
  nowIso: string
): Promise<{ findings: ReferenceFinding[]; caseSummary: CaseSummary | null }> {
  const { cases: localCases, findings: localFindings } = await ensureLocalSeed();
  const updatedList: ReferenceFinding[] = [];

  for (let i = 0; i < localFindings.length; i++) {
    if (localFindings[i].imageId === imageId) {
      localFindings[i] = { ...localFindings[i], verificationStatus, updatedAt: nowIso };
      updatedList.push(localFindings[i]);
    }
  }

  let caseSummary: CaseSummary | null = null;
  const cIdx = localCases.findIndex((c) => c.imageId === imageId);
  if (cIdx >= 0) {
    const nextSummary = deriveCaseSummary({ ...localCases[cIdx], findings: updatedList });
    localCases[cIdx] = { ...localCases[cIdx], ...nextSummary, findings: updatedList };
    caseSummary = nextSummary;
  }

  await writeLocalStore(localCases, localFindings);
  return { findings: updatedList, caseSummary };
}

export async function getLocalFindingsForExport(): Promise<
  Array<ReferenceFinding & { split: string }>
> {
  const { cases: localCases, findings: localFindings } = await ensureLocalSeed();
  const splitByImg = new Map(localCases.map((c) => [c.imageId, c.split]));
  return localFindings.map((f) => ({
    ...f,
    split: splitByImg.get(f.imageId) ?? 'train',
  }));
}
