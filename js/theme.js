export const ACCENTS = ['#8b5cf6', '#6366f1', '#3b82f6', '#06b6d4', '#10b981', '#84cc16', '#f59e0b', '#f97316', '#ef4444', '#ec4899'];
export const BGS = ['#0d0f16', '#05060a', '#111827', '#1a1625', '#0f1a1a', '#1c1917', '#f6f7fb', '#fdf6ec'];
const SIZES = { sm: '14px', md: '16px', lg: '18px', xl: '20px' };

function hexToRgb(h) { const n = parseInt(h.replace('#', ''), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function mix(a, b, t) { const A = hexToRgb(a), B = hexToRgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
const lum = (h) => { const [r, g, b] = hexToRgb(h); return (r * 299 + g * 587 + b * 114) / 1000; };

export function applyTheme(settings) {
  const th = settings?.theme || { mode: 'dark', accent: '#8b5cf6', bg: '#0d0f16', textSize: 'md' };
  const root = document.documentElement;
  const light = th.mode === 'light' || lum(th.bg) > 150;
  root.dataset.mode = light ? 'light' : 'dark';
  root.style.setProperty('--accent', th.accent);
  root.style.setProperty('--accent-ink', lum(th.accent) > 160 ? '#111' : '#fff');
  root.style.setProperty('--accent-soft', th.accent + '26');
  root.style.setProperty('--bg', th.bg);
  root.style.setProperty('--panel', light ? mix(th.bg, '#ffffff', 0.7) : mix(th.bg, '#ffffff', 0.045));
  root.style.setProperty('--panel2', light ? mix(th.bg, '#000000', 0.04) : mix(th.bg, '#ffffff', 0.08));
  root.style.setProperty('--border', light ? mix(th.bg, '#000000', 0.12) : mix(th.bg, '#ffffff', 0.12));
  root.style.fontSize = SIZES[th.textSize] || '16px';
  document.body.classList.toggle('privacy', !!settings?.privacy);
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = th.bg;
}
