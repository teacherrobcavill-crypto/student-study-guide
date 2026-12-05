export const POLAR_PATTERNS = Object.freeze([
  { id: 'omni', label: 'Omni', nullText: 'None (360°)', gainAtCos: () => 1 },
  { id: 'cardioid', label: 'Cardioid', nullText: '180° (Rear)', gainAtCos: (c) => 0.5 + 0.5 * c },
  { id: 'hypercardioid', label: 'Hypercardioid', nullText: '110° & 250°', gainAtCos: (c) => Math.abs(0.25 + 0.75 * c) },
  { id: 'fig8', label: 'Figure-of-8', nullText: '90° & 270°', gainAtCos: (c) => Math.abs(c) }
]);

const PATTERN_BY_ID = new Map(POLAR_PATTERNS.map((p) => [p.id, p]));

export function polarGain(pattern, deg) {
  const entry = PATTERN_BY_ID.get(pattern);
  if (!entry) return 1;
  const rad = (Number(deg) * Math.PI) / 180;
  return entry.gainAtCos(Math.cos(rad));
}

export function gainToDb(gain) {
  if (gain < 0.015) return '−∞ dB (Null)';
  const db = 20 * Math.log10(gain);
  return `${db > -0.05 ? '0.0' : db.toFixed(1)} dB`;
}

export function patternNullText(pattern) {
  return PATTERN_BY_ID.get(pattern)?.nullText || '—';
}
