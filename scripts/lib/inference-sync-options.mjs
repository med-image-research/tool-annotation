function appendModelNames(target, rawValue) {
  const names = rawValue
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  if (names.length === 0) throw new Error('Missing value for --model');
  target.push(...names);
}

function selectModelSources(requested, sources) {
  if (requested.length === 0) return [...sources];

  const byName = new Map(sources.map((source) => [source.modelName, source]));
  return [...new Set(requested)].map((name) => {
    const source = byName.get(name);
    if (!source) {
      throw new Error(
        `Unknown model "${name}". Available models: ${[...byName.keys()].join(', ')}`
      );
    }
    return source;
  });
}

export function parseInferenceSyncOptions(argv, sources) {
  const requested = [];
  let dryRun = false;
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === '--') continue;
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--model') {
      const value = argv[index + 1] ?? '';
      if (!value || value.startsWith('--')) {
        throw new Error('Missing value for --model');
      }
      appendModelNames(requested, value);
      index++;
    } else if (arg.startsWith('--model=')) {
      appendModelNames(requested, arg.slice('--model='.length));
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { dryRun, sources: selectModelSources(requested, sources) };
}
