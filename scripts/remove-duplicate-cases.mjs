import { runCaseRemoval } from './lib/case-removal.mjs';

export const EXACT_DUPLICATE_REMOVALS = [
  {
    imageId: 'VX-001883',
    duplicateOf: 'VX-001266',
    split: 'train',
    note: '100% identical image, findings, impression, and model predictions',
  },
  {
    imageId: 'VX-002685',
    duplicateOf: 'VX-000565',
    split: 'train',
    note: '100% identical image, findings, impression, and model predictions',
  },
  {
    imageId: 'VX-003367',
    duplicateOf: 'VX-003049',
    split: 'train',
    note: '100% identical image, findings, impression, and model predictions',
  },
  {
    imageId: 'VX-005140',
    duplicateOf: 'VX-001266',
    split: 'test',
    note: '100% identical duplicate in test split (prevents train/test leakage)',
  },
];

// Kept intentionally because both are in train and differ on RF2 text.
export const KEPT_DIFFERENT_TEXT_PAIRS = [
  ['VX-001913', 'VX-004196'],
];

function parseArgs(argv) {
  let apply = false;
  let azureOnly = false;
  let dbOnly = false;
  for (const arg of argv) {
    if (arg === '--apply') apply = true;
    else if (arg === '--azure-only') azureOnly = true;
    else if (arg === '--db-only') dbOnly = true;
    else {
      throw new Error(
        `Unknown argument: ${arg}. Usage: node scripts/remove-duplicate-cases.mjs [--apply] [--azure-only | --db-only]`
      );
    }
  }
  if (azureOnly && dbOnly) {
    throw new Error('Cannot combine --azure-only and --db-only.');
  }
  return { apply, removeAzure: !dbOnly, removeDb: !azureOnly };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  await runCaseRemoval({
    ...options,
    imageIds: EXACT_DUPLICATE_REMOVALS.map((entry) => entry.imageId),
    reason: 'exact_sha256_duplicate_removal',
    metadata: {
      exactDuplicateRemovals: EXACT_DUPLICATE_REMOVALS,
      keptDifferentTextPairs: KEPT_DIFFERENT_TEXT_PAIRS,
    },
  });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
