import { looksLikeObjectId, toNumber } from '../src/utils';

describe('utils', () => {
  it('looksLikeObjectId returns true for 24 hex chars', () => {
    expect(looksLikeObjectId('507f1f77bcf86cd799439011')).toBe(true);
  });

  it('toNumber converts numeric strings', () => {
    expect(toNumber('42')).toBe(42);
    expect(toNumber('3.14')).toBeCloseTo(3.14);
  });
});
