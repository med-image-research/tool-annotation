export function finding(overrides = {}) {
  return {
    id: 'finding-1',
    imageId: 'case-1',
    rfLabel: 'RF1',
    rfIndex: 1,
    findingText: 'Finding',
    originalFindingText: 'Finding',
    abnormalityTag: 'BẤT THƯỜNG',
    abnormalityStatus: 'abnormal',
    boxes: [],
    boxScores: [],
    boxCount: 0,
    verificationStatus: 'pending',
    consensusStatus: 'pending',
    finalReviewerId: null,
    doctorNote: '',
    updatedAt: '2026-12-03T00:00:00.000Z',
    reviews: [],
    ...overrides,
  };
}

export function xrayCase(findings = [finding()], overrides = {}) {
  return {
    imageId: 'case-1',
    split: 'train',
    previewText: '',
    rawFindingText: '',
    rawImpressionText: '',
    atomicImpression: [],
    findings,
    ...overrides,
  };
}

export const reviewer = {
  id: 'user-1',
  username: 'user1',
  displayName: 'Reviewer 1',
  role: 'reviewer',
  reviewerSlot: 1,
};
