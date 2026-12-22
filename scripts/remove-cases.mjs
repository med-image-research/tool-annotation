import { parseRemoveCasesArgs, runCaseRemoval } from './lib/case-removal.mjs';

async function main() {
  const options = parseRemoveCasesArgs(process.argv.slice(2));
  await runCaseRemoval({ ...options, reason: 'manual_case_removal' });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
