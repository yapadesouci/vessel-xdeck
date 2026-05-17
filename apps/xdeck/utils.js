// apps/xdeck/utils.js
export function formatNumber(n) {
  if (n == null) return '0';
  if (n < 1000) return String(n);
  if (n < 1e6)  return (Math.floor(n / 100) / 10).toString().replace(/\.0$/, '') + 'K';
  return (Math.floor(n / 1e5) / 10).toString().replace(/\.0$/, '') + 'M';
}

export function formatTimestamp(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const sec = Math.floor(diff / 1000);
  const min = Math.floor(sec / 60);
  const hr  = Math.floor(min / 60);
  const day = Math.floor(hr  / 24);

  if (sec < 60)  return 'just now';
  if (min < 60)  return `${min}m`;
  if (hr  < 24)  return `${hr}h`;
  if (day < 30)  return `${day}d`;

  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// "Updated 2m ago" — used in the column header subtitle
export function formatUpdatedAgo(ts) {
  if (!ts) return '';
  const diff = Date.now() - ts;
  const sec = Math.floor(diff / 1000);
  const min = Math.floor(sec / 60);
  const hr  = Math.floor(min / 60);
  if (sec < 5)   return 'just now';
  if (sec < 60)  return `${sec}s ago`;
  if (min < 60)  return `${min}m ago`;
  if (hr  < 24)  return `${hr}h ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// Deterministic gradient pair per string — used for avatar placeholders.
// Picks one of N curated 2-color gradients keyed off the first 2 chars.
const GRADIENTS = [
  ['#1d9bf0', '#5d6cdb'],
  ['#00ba7c', '#1d9bf0'],
  ['#f91880', '#ff5e3a'],
  ['#7950f2', '#1d9bf0'],
  ['#ff7a3d', '#f91880'],
  ['#5c8aff', '#a26bff'],
  ['#00bcd4', '#7950f2'],
  ['#ffb946', '#f91880'],
];

export function gradFor(str) {
  const s = String(str || '?');
  const i = (s.charCodeAt(0) + (s.charCodeAt(1) || 0)) % GRADIENTS.length;
  return GRADIENTS[i];
}

// Escape for HTML text content. Does NOT escape ", so don't use in attribute values.
export function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Escape for HTML attribute values
export function escAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Linkify URLs in tweet text. Returns HTML — input must already be escaped.
export function linkify(escapedText) {
  return escapedText.replace(/(https?:\/\/[^\s<]+)/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
}
