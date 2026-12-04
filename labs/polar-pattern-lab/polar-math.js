export const POLAR_PATTERNS = Object.freeze([
  { id: 'omni', label: 'Omni' },
  { id: 'cardioid', label: 'Cardioid' },
  { id: 'hypercardioid', label: 'Hypercardioid' },
  { id: 'fig8', label: 'Figure-of-8' }
]);

export function polarGain(pattern, deg) {
  const rad = (Number(deg) * Math.PI) / 180;
  const c = Math.cos(rad);
  if (pattern === 'omni') return 1;
  if (pattern === 'cardioid') return 0.5 + 0.5 * c;
  if (pattern === 'hypercardioid') return Math.abs(0.25 + 0.75 * c);
  if (pattern === 'fig8') return Math.abs(c);
  return 1;
}

export function gainToDb(gain) {
  if (gain < 0.015) return '−∞ dB (Null)';
  const db = 20 * Math.log10(gain);
  return `${db > -0.05 ? '0.0' : db.toFixed(1)} dB`;
}

export function patternNullText(pattern) {
  if (pattern === 'omni') return 'None (360°)';
  if (pattern === 'cardioid') return '180° (Rear)';
  if (pattern === 'hypercardioid') return '110° & 250°';
  if (pattern === 'fig8') return '90° & 270°';
  return '—';
}
