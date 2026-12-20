import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  CLEANED_DATASET_FILENAME,
  parseCleaned5400Csv,
} from '@/shared/cleaned-dataset.mjs';
import type { ReferenceFinding } from '@/lib/types/findings';
import type { XrayCase } from '@/lib/types/cases';

const CLEANED_CSV_PATH = path.join(
  process.cwd(),
  'data',
  CLEANED_DATASET_FILENAME
);
const LOCAL_CASES_PATH = path.join(process.cwd(), 'data', 'cases-store.json');
const LOCAL_FINDINGS_PATH = path.join(
  process.cwd(),
  'data',
  'findings-store.json'
);

interface LocalStore {
  cases: XrayCase[];
  findings: ReferenceFinding[];
}

let localWriteChain: Promise<void> = Promise.resolve();

async function loadLocalStore(): Promise<LocalStore> {
  try {
    const [cRaw, fRaw] = await Promise.all([
      fs.readFile(LOCAL_CASES_PATH, 'utf-8'),
      fs.readFile(LOCAL_FINDINGS_PATH, 'utf-8'),
    ]);
    const localCases = JSON.parse(cRaw) as XrayCase[];
    const localFindings = JSON.parse(fRaw) as ReferenceFinding[];
    if (!Array.isArray(localCases) || !Array.isArray(localFindings)) {
      throw new Error('Invalid local annotation store: expected arrays');
    }
    return { cases: localCases, findings: localFindings };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  const cleanedText = await fs.readFile(CLEANED_CSV_PATH, 'utf-8');
  const parsed = parseCleaned5400Csv(cleanedText);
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

  await writeLocalStore({ cases: fullCases, findings: parsed.findings });

  return { cases: fullCases, findings: parsed.findings };
}

async function writeLocalStore(store: LocalStore): Promise<void> {
  const tmpCases = `${LOCAL_CASES_PATH}.tmp`;
  const tmpFindings = `${LOCAL_FINDINGS_PATH}.tmp`;
  await fs.writeFile(tmpCases, JSON.stringify(store.cases), 'utf-8');
  await fs.writeFile(tmpFindings, JSON.stringify(store.findings), 'utf-8');
  await fs.rename(tmpCases, LOCAL_CASES_PATH);
  await fs.rename(tmpFindings, LOCAL_FINDINGS_PATH);
}

function enqueueLocalOperation<T>(run: () => Promise<T>): Promise<T> {
  const operation = localWriteChain.then(run);
  // A failed operation must reject its caller without blocking later requests.
  localWriteChain = operation.then(
    () => undefined,
    () => undefined
  );
  return operation;
}

export function readLocalStore(): Promise<LocalStore> {
  return enqueueLocalOperation(loadLocalStore);
}

export function mutateLocalStore<T>(
  update: (store: LocalStore) => T
): Promise<T> {
  return enqueueLocalOperation(async () => {
    const store = await loadLocalStore();
    const result = update(store);
    await writeLocalStore(store);
    return result;
  });
}
