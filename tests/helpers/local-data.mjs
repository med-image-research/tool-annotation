import fs from 'node:fs/promises';

export async function requireLocalData(context, filenames) {
  try {
    await Promise.all(filenames.map((filename) => fs.access(filename)));
    return true;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    context.skip('Local data files are not available in this checkout.');
    return false;
  }
}
