// @ts-check

/** @param {string} content */
export function parseCsvRows(content) {
  const text = content.replace(/^\uFEFF/, '');
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** @param {string} content */
export function getCsvImageIds(content) {
  const [headers, ...rows] = parseCsvRows(content);
  const imageIdIndex =
    headers?.findIndex((name) => name.trim() === 'image_id') ?? -1;
  if (imageIdIndex < 0) throw new Error('CSV is missing the image_id column');

  /** @type {Set<string>} */
  const imageIds = new Set();
  for (const row of rows) {
    const imageId = row[imageIdIndex]?.trim();
    if (!imageId) continue;
    if (!/^[A-Za-z0-9_-]+$/.test(imageId)) {
      throw new Error(`Invalid CSV image_id: ${imageId}`);
    }
    imageIds.add(imageId);
  }
  return [...imageIds];
}
