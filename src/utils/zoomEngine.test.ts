import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ZOOM_PRESETS,
  computeAspectCropRect,
  computeZoomBreakdown,
  formatDuration,
  getSupportedVideoMimeType,
  isResolutionSupported,
  parseCapabilities,
  sliderToZoom,
  zoomToSlider,
} from './zoomEngine';

test('ZOOM_PRESETS includes all requested 1X to 100X steps', () => {
  assert.deepEqual([...ZOOM_PRESETS], [1, 2, 5, 10, 20, 30, 50, 75, 100]);
});

test('logarithmic zoom slider maps endpoints and midpoint cleanly', () => {
  assert.equal(sliderToZoom(0), 1);
  assert.equal(sliderToZoom(500), 10);
  assert.equal(sliderToZoom(1000), 100);
  assert.equal(zoomToSlider(1), 0);
  assert.equal(zoomToSlider(10), 500);
  assert.equal(zoomToSlider(100), 1000);
});

test('never falsely advertises digital zoom as optical when hardware zoom is unavailable', () => {
  const b1 = computeZoomBreakdown(1, null);
  assert.equal(b1.isNativeBase, true);
  assert.equal(b1.digitalScale, 1);

  const b10 = computeZoomBreakdown(10, null);
  assert.equal(b10.method, 'digital');
  assert.equal(b10.hardwareZoom, 1);
  assert.equal(b10.digitalScale, 10);
  assert.equal(b10.label, 'DIGITAL ZOOM');
});

test('uses optical within hardware cap and switches to hybrid beyond hardware max', () => {
  const hwCap = { min: 1, max: 5, step: 0.1 };

  const at3x = computeZoomBreakdown(3, hwCap);
  assert.equal(at3x.method, 'optical');
  assert.equal(at3x.hardwareZoom, 3);
  assert.equal(at3x.digitalScale, 1);

  const at20x = computeZoomBreakdown(20, hwCap);
  assert.equal(at20x.method, 'hybrid');
  assert.equal(at20x.hardwareZoom, 5);
  assert.equal(at20x.digitalScale, 4);
});

test('computeAspectCropRect crops centered 1:1 and digital zoom accurately', () => {
  const rect = computeAspectCropRect(1920, 1080, '1:1', 2);
  assert.equal(rect.outWidth, 1080);
  assert.equal(rect.outHeight, 1080);
  assert.equal(rect.sw, 540);
  assert.equal(rect.sh, 540);
  assert.equal(rect.sx, 690);
  assert.equal(rect.sy, 270);
});

test('parseCapabilities extracts real hardware controls and ignores missing ones', () => {
  const caps = parseCapabilities({
    zoom: { min: 1, max: 8, step: 0.1 },
    torch: true,
    focusMode: ['continuous', 'manual'],
    iso: { min: 100, max: 3200, step: 50 },
  });

  assert.deepEqual(caps.zoom, { min: 1, max: 8, step: 0.1 });
  assert.equal(caps.torch, true);
  assert.deepEqual(caps.focusModes, ['continuous', 'manual']);
  assert.deepEqual(caps.iso, { min: 100, max: 3200, step: 50 });
  assert.equal(caps.exposureTime, null);
  assert.equal(caps.exposureCompensation, null);
  assert.equal(isResolutionSupported('uhd', caps), true);

  const limitedCaps = parseCapabilities({
    width: { min: 320, max: 1920, step: 1 },
    height: { min: 240, max: 1080, step: 1 },
  });
  assert.equal(isResolutionSupported('uhd', limitedCaps), false);
  assert.equal(isResolutionSupported('fhd', limitedCaps), true);
});

test('getSupportedVideoMimeType selects highest priority supported codec', () => {
  const mime = getSupportedVideoMimeType((m) => m === 'video/webm;codecs=vp8,opus' || m === 'video/webm');
  assert.equal(mime, 'video/webm;codecs=vp8,opus');
  assert.equal(getSupportedVideoMimeType(() => false), null);
});

test('formatDuration pads minutes and seconds cleanly', () => {
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(65), '01:05');
});
