import { describe, expect, it } from 'vitest';
import { sanitize } from '../src/storage/settings';

describe('설정 보정', () => {
  it('범위를 상식적인 값으로 맞춘다', () => {
    expect(sanitize({ spmMin: 50, spmMax: 9999, useAsr: true, micAgc: false })).toEqual({ spmMin: 100, spmMax: 600, useAsr: true, micAgc: false });
  });
  it('최소가 최대보다 크면 폭 10을 보장한다', () => {
    expect(sanitize({ spmMin: 400, spmMax: 300, useAsr: false, micAgc: true })).toEqual({ spmMin: 400, spmMax: 410, useAsr: false, micAgc: true });
  });
});
