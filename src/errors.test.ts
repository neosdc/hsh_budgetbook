import { describe, expect, it } from 'vitest';
import { describeError } from './errors';

describe('describeError', () => {
  it('동작마다 자연스러운 문장으로 알린다', () => {
    const e = { message: 'x', status: 500 };
    expect(describeError(e, '불러오기')).toBe('불러오지 못했습니다. 잠시 후 다시 시도하세요.');
    expect(describeError(e, '저장')).toBe('저장하지 못했습니다. 잠시 후 다시 시도하세요.');
    expect(describeError(e, '삭제')).toBe('삭제하지 못했습니다. 잠시 후 다시 시도하세요.');
  });
});
