// @ts-check

/** @param {string} rawTag
 * @returns {{tag: string, status: import('../lib/types/findings').AbnormalityStatus}}
 */
export function mapAbnormalityTag(rawTag) {
  const upper = rawTag.trim().toUpperCase();
  if (upper === 'BẤT THƯỜNG - NGHI NGỜ' || upper.includes('NGHI NGỜ')) {
    return { tag: 'BẤT THƯỜNG - NGHI NGỜ', status: 'suspicious' };
  }
  if (upper === 'BẤT THƯỜNG' || upper.includes('BẤT THƯỜNG')) {
    return { tag: 'BẤT THƯỜNG', status: 'abnormal' };
  }
  if (upper === 'BÌNH THƯỜNG' || upper.includes('BÌNH THƯỜNG')) {
    return { tag: 'BÌNH THƯỜNG', status: 'normal' };
  }
  if (upper === 'CHƯA RÕ' || upper.includes('CHƯA RÕ')) {
    return { tag: 'CHƯA RÕ', status: 'uncertain' };
  }
  return { tag: upper || 'KHÁC', status: 'other' };
}
