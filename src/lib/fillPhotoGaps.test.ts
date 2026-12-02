import { describe, expect, it } from 'vitest';
import { fillPhotoGaps } from './fillPhotoGaps';

describe('photo color gap fill', () => {
  it('extends the nearest visible colors through gaps and to the page edges', () => {
    const data = new Uint8ClampedArray(5 * 3 * 4);
    data.set([210, 32, 49, 255], (5 + 0) * 4);
    data.set([35, 61, 207, 128], (5 + 4) * 4);

    expect(fillPhotoGaps(data, 5, 3)).toBe(true);
    const pixel = (x: number, y: number) => Array.from(data.slice((y * 5 + x) * 4, (y * 5 + x + 1) * 4));
    expect(pixel(1, 0)).toEqual([210, 32, 49, 255]);
    expect(pixel(3, 2)).toEqual([35, 61, 207, 255]);
    expect(pixel(0, 1)).toEqual([210, 32, 49, 255]);
    expect(pixel(4, 1)).toEqual([35, 61, 207, 255]);
    expect(Array.from(data).filter((_, index) => index % 4 === 3)).toEqual(Array(15).fill(255));
  });

  it('recognizes an empty or fully transparent page', () => {
    const data = new Uint8ClampedArray(4 * 4 * 4);
    expect(fillPhotoGaps(data, 4, 4)).toBe(false);
    expect(data.every((value) => value === 0)).toBe(true);
  });
});
