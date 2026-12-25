import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ENHANCEMENT_PARAMS,
  applyImageEnhancements,
  hasEnhancementChanges,
} from './imageProcessor';

test('returns unmodified copy when all enhancement parameters are zero', () => {
  const input = new Uint8ClampedArray([100, 120, 140, 255, 50, 60, 70, 255]);
  assert.equal(hasEnhancementChanges(DEFAULT_ENHANCEMENT_PARAMS), false);
  const output = applyImageEnhancements(
    { data: input, width: 2, height: 1 },
    DEFAULT_ENHANCEMENT_PARAMS
  );
  assert.deepEqual([...output], [...input]);
});

test('brightness shifts RGB channels evenly while preserving alpha', () => {
  const input = new Uint8ClampedArray([100, 110, 120, 255]);
  const brighter = applyImageEnhancements(
    { data: input, width: 1, height: 1 },
    { ...DEFAULT_ENHANCEMENT_PARAMS, brightness: 25 }
  );
  assert.ok(brighter[0] > 100);
  assert.ok(brighter[1] > 110);
  assert.ok(brighter[2] > 120);
  assert.equal(brighter[3], 255);
});

test('sharpening boosts local edge contrast on a 3x3 step edge', () => {
  // 3x3 grayscale image with bright center pixel (180) surrounded by darker pixels (80)
  const w = 3;
  const h = 3;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const val = i === 4 ? 180 : 80;
    data[i * 4] = val;
    data[i * 4 + 1] = val;
    data[i * 4 + 2] = val;
    data[i * 4 + 3] = 255;
  }

  const out = applyImageEnhancements(
    { data, width: w, height: h },
    { ...DEFAULT_ENHANCEMENT_PARAMS, sharpening: 80 }
  );
  assert.ok(out[4 * 4] > 180, 'center pixel should intensify on sharpening');
});

test('noise reduction smooths minor grain while keeping overall mean', () => {
  // 3x3 patch with subtle sensor noise (+/- 10 around 120)
  const values = [112, 126, 115, 125, 130, 118, 114, 124, 116];
  const data = new Uint8ClampedArray(9 * 4);
  values.forEach((v, i) => {
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  });

  const out = applyImageEnhancements(
    { data, width: 3, height: 3 },
    { ...DEFAULT_ENHANCEMENT_PARAMS, noiseReduction: 100 }
  );
  // Center pixel (130) should move closer to neighborhood mean (~120)
  assert.ok(out[4 * 4] < 130 && out[4 * 4] > 115);
});

test('color enhancement increases chroma separation from luminance', () => {
  const input = new Uint8ClampedArray([160, 100, 100, 255]);
  const vivid = applyImageEnhancements(
    { data: input, width: 1, height: 1 },
    { ...DEFAULT_ENHANCEMENT_PARAMS, colorEnhancement: 40 }
  );
  assert.ok(vivid[0] - vivid[1] > 160 - 100);
});
