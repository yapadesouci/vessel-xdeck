export function formatNumber(n) {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return (Math.floor(k * 10) / 10) + 'k';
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
