import { describe, expect, it } from 'vitest';
import { rollPageRule } from './print-page';

describe('rollPageRule', () => {
  it('gives a real length, never "auto", which browsers ignore', () => {
    expect(rollPageRule(80, 600)).toBe('@page { size: 80mm 161mm; margin: 0; }');
    expect(rollPageRule(58, 600)).toBe('@page { size: 58mm 161mm; margin: 0; }');
  });

  it('keeps a short ticket upright', () => {
    expect(rollPageRule(80, 100)).toBe('@page { size: 80mm 85mm; margin: 0; }');
    expect(rollPageRule(58, 0)).toBe('@page { size: 58mm 63mm; margin: 0; }');
  });
});
