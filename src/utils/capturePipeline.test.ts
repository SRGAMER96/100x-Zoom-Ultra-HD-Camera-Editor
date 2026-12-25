import test from 'node:test';
import assert from 'node:assert/strict';
import { clampEnhancementParams, parseAiEnhanceResponse } from './capturePipeline';

test('clampEnhancementParams clamps out-of-range Gemini parameters cleanly', () => {
  const clamped = clampEnhancementParams({
    sharpening: 150,
    noiseReduction: -20,
    brightness: 80,
    contrast: -90,
    colorEnhancement: 24.6,
  });
  assert.deepEqual(clamped, {
    sharpening: 100,
    noiseReduction: 0,
    brightness: 50,
    contrast: -50,
    colorEnhancement: 25,
  });
});

test('parseAiEnhanceResponse parses valid Gemini response and rejects error payloads', () => {
  const ok = parseAiEnhanceResponse({
    params: {
      sharpening: 45,
      noiseReduction: 20,
      brightness: 6,
      contrast: 14,
      colorEnhancement: 18,
    },
    summary: 'Boosted micro-contrast and suppressed telephoto grain.',
  });
  assert.equal(ok.params.sharpening, 45);
  assert.equal(ok.summary, 'Boosted micro-contrast and suppressed telephoto grain.');

  assert.throws(
    () => parseAiEnhanceResponse({ error: 'Gemini AI engine is not configured.' }),
    /Gemini AI engine is not configured/
  );
  assert.throws(
    () => parseAiEnhanceResponse({ summary: 'missing params' }),
    /did not include enhancement parameters/
  );
});
