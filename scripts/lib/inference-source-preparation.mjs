import { prepareInferenceResults } from './inference-results.mjs';

function imageIdOf(item) {
  return String(item?.imageId ?? item?.image_id ?? '').trim();
}

function modelNameOf(item) {
  return String(item?.modelName ?? item?.model_name ?? '').trim();
}

function parseStagingItems(text, description) {
  const items = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (!Array.isArray(items)) {
    throw new Error(`${description} must be a JSON array`);
  }
  return items;
}

function mergeOrientationResults(modelName, originalItems, orientationItems) {
  const orientationImageIds = new Set();
  for (const item of orientationItems) {
    const imageId = imageIdOf(item);
    if (!imageId || modelNameOf(item) !== modelName) {
      throw new Error(
        `${modelName} orientation results require an imageId and matching modelName`
      );
    }
    orientationImageIds.add(imageId);
  }

  // Replace the whole image so boxes from its old orientation cannot leak in.
  return [
    ...originalItems.filter((item) => !orientationImageIds.has(imageIdOf(item))),
    ...orientationItems,
  ];
}

function selectExistingCases(items, modelName, caseImageIds) {
  const existingCaseIds = caseImageIds ? new Set(caseImageIds) : null;
  const selected = [];
  const missingCaseImageIds = new Set();
  let sourceRows = 0;
  let missingCaseRows = 0;

  for (const item of items) {
    const isSourceModel = modelNameOf(item) === modelName;
    const imageId = imageIdOf(item);
    if (isSourceModel) sourceRows++;
    if (
      existingCaseIds &&
      isSourceModel &&
      imageId &&
      !existingCaseIds.has(imageId)
    ) {
      missingCaseRows++;
      missingCaseImageIds.add(imageId);
    } else {
      selected.push(item);
    }
  }
  return { items: selected, sourceRows, missingCaseRows, missingCaseImageIds };
}

function validatePreparedRows(modelName, rows, expectedRowCount, stats) {
  if (rows.length === 0) {
    throw new Error(`No ${modelName} inference rows in configured source files`);
  }
  if (rows.length !== expectedRowCount) {
    throw new Error(
      `${modelName} prepared ${rows.length} of ${expectedRowCount} source inference rows for existing cases ` +
        `(missing-case rows excluded: ${stats.missingCaseRows}, unmatched: ${stats.unmatchedSkipped}, duplicates: ${stats.duplicateInFile})`
    );
  }
  for (const row of rows) {
    for (const field of ['finding_id', 'run_batch_id', 'model_version']) {
      if (!row[field]) {
        throw new Error(`${modelName} inference row is missing ${field}`);
      }
    }
  }
}

export function prepareModelSource(
  source,
  resultsText,
  referenceFindings,
  orientationResultsText = '[]',
  options = {}
) {
  const originalItems = parseStagingItems(
    resultsText,
    `${source.modelName} results file`
  );
  const orientationItems = parseStagingItems(
    orientationResultsText,
    `${source.modelName} orientation file`
  );
  const combinedItems = mergeOrientationResults(
    source.modelName,
    originalItems,
    orientationItems
  );
  const scope = selectExistingCases(
    combinedItems,
    source.modelName,
    options.caseImageIds
  );
  const expectedRowCount = scope.sourceRows - scope.missingCaseRows;
  if (expectedRowCount === 0) {
    throw new Error(
      `No ${source.modelName} inference rows for cases currently in the database`
    );
  }

  const { rows, batchModelPairs, stats } = prepareInferenceResults(
    scope.items,
    referenceFindings,
    '',
    { modelName: source.modelName }
  );
  validatePreparedRows(source.modelName, rows, expectedRowCount, {
    ...stats,
    missingCaseRows: scope.missingCaseRows,
  });
  const importedOrientationItems = orientationItems.filter(
    (item) => !scope.missingCaseImageIds.has(imageIdOf(item))
  );

  return {
    source,
    rows,
    batchModelPairs,
    stats: {
      ...stats,
      sourceRows: scope.sourceRows,
      missingCaseRows: scope.missingCaseRows,
      missingCaseImages: scope.missingCaseImageIds.size,
      orientationImages: new Set(importedOrientationItems.map(imageIdOf)).size,
      orientationRows: importedOrientationItems.length,
      totalBoxes: rows.reduce((sum, row) => sum + row.predicted_boxes.length, 0),
    },
  };
}
