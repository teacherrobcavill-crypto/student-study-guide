import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POLAR_PATTERNS,
  polarGain,
  gainToDb,
  patternNullText
} from '../labs/polar-pattern-lab/polar-math.js';

test('Polar math exports expected patterns and computes accurate gains & nulls', () => {
  assert.deepEqual(
    POLAR_PATTERNS.map((p) => p.id),
    ['omni', 'cardioid', 'hypercardioid', 'fig8']
  );

  // Omni: uniform 1.0 sensitivity everywhere, no nulls
  assert.equal(polarGain('omni', 0), 1);
  assert.equal(polarGain('omni', 180), 1);
  assert.equal(gainToDb(polarGain('omni', 90)), '0.0 dB');
  assert.equal(patternNullText('omni'), 'None (360°)');

  // Cardioid: 1.0 at 0°, 0.5 (-6 dB) at 90°, 0.0 (null) at 180°
  assert.ok(Math.abs(polarGain('cardioid', 0) - 1) < 1e-9);
  assert.ok(Math.abs(polarGain('cardioid', 90) - 0.5) < 1e-9);
  assert.ok(Math.abs(polarGain('cardioid', 180)) < 1e-9);
  assert.equal(gainToDb(polarGain('cardioid', 180)), '−∞ dB (Null)');
  assert.equal(patternNullText('cardioid'), '180° (Rear)');

  // Hypercardioid: nulls near ~109.5°/250.5°, rear lobe 0.5 at 180°
  assert.ok(Math.abs(polarGain('hypercardioid', 0) - 1) < 1e-9);
  assert.ok(polarGain('hypercardioid', 110) < 0.02);
  assert.ok(polarGain('hypercardioid', 250) < 0.02);
  assert.ok(Math.abs(polarGain('hypercardioid', 180) - 0.5) < 1e-9);
  assert.equal(patternNullText('hypercardioid'), '110° & 250°');

  // Figure-of-8: 1.0 at 0° and 180°, nulls at 90° and 270°
  assert.ok(Math.abs(polarGain('fig8', 0) - 1) < 1e-9);
  assert.ok(Math.abs(polarGain('fig8', 180) - 1) < 1e-9);
  assert.ok(polarGain('fig8', 90) < 1e-9);
  assert.ok(polarGain('fig8', 270) < 1e-9);
  assert.equal(gainToDb(polarGain('fig8', 90)), '−∞ dB (Null)');
  assert.equal(patternNullText('fig8'), '90° & 270°');
});
