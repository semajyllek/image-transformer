import { applyRotation, normalizeAngle } from './transformationFunctions';
import { runPipeline } from './pipeline';

// jsdom has no ImageData; provide a minimal one
if (typeof global.ImageData === 'undefined') {
  global.ImageData = class {
    constructor(a, b, c) {
      if (typeof a === 'number') {
        this.width = a;
        this.height = b;
        this.data = new Uint8ClampedArray(a * b * 4);
      } else {
        this.data = a;
        this.width = b;
        this.height = c;
      }
    }
  };
}

// 3x2 image where each pixel's red channel encodes its index
const makeImage = (w = 3, h = 2) => {
  const img = new ImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    img.data[i * 4] = i + 1;
    img.data[i * 4 + 3] = 255;
  }
  return img;
};
const red = (img, x, y) => img.data[(y * img.width + x) * 4];

describe('normalizeAngle', () => {
  test.each([[0, 0], [90, 90], [270, -90], [-270, 90], [180, 180], [-180, 180], [450, 90]])(
    '%i -> %i', (input, expected) => expect(normalizeAngle(input)).toBe(expected)
  );
});

describe('applyRotation', () => {
  test('90° swaps width and height', () => {
    const out = applyRotation(makeImage(3, 2), 90);
    expect([out.width, out.height]).toEqual([2, 3]);
  });

  test('90° is clockwise: top-left moves to top-right', () => {
    const src = makeImage(3, 2);
    const out = applyRotation(src, 90);
    expect(red(out, out.width - 1, 0)).toBe(red(src, 0, 0));
    // bottom-left of source moves to top-left
    expect(red(out, 0, 0)).toBe(red(src, 0, 1));
  });

  test('-90° is counter-clockwise: top-left moves to bottom-left', () => {
    const src = makeImage(3, 2);
    const out = applyRotation(src, -90);
    expect(red(out, 0, out.height - 1)).toBe(red(src, 0, 0));
  });

  test('180° keeps size and reverses pixels', () => {
    const src = makeImage(3, 2);
    const out = applyRotation(src, 180);
    expect([out.width, out.height]).toEqual([3, 2]);
    expect(red(out, 2, 1)).toBe(red(src, 0, 0));
  });

  test('four 90° rotations are the identity', () => {
    const src = makeImage(3, 2);
    let out = src;
    for (let i = 0; i < 4; i++) out = applyRotation(out, 90);
    expect([out.width, out.height]).toEqual([3, 2]);
    expect(Array.from(out.data)).toEqual(Array.from(src.data));
  });

  test('45° expands to the bounding box instead of cropping', () => {
    const out = applyRotation(makeImage(10, 10), 45);
    expect(out.width).toBeGreaterThanOrEqual(14);
    expect(out.height).toBeGreaterThanOrEqual(14);
  });

  test('does not mutate its input', () => {
    const src = makeImage(3, 2);
    const before = Array.from(src.data);
    applyRotation(src, 37);
    expect(Array.from(src.data)).toEqual(before);
  });
});

describe('runPipeline', () => {
  test('chained steps keep the dimensions of the previous step', () => {
    const out = runPipeline(makeImage(3, 2), [
      { type: 'rotation', params: { rotationAngle: 90 } },
      { type: 'invert', params: {} }
    ]);
    expect([out.width, out.height]).toEqual([2, 3]);
  });
});
