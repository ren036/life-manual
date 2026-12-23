function dimension(value: string) {
  if (['week', 'expired', 'expiring'].includes(value)) return 'expiry';
  if (value === 'special:cooked' || value === 'special:uncooked') return 'cooking';
  if (value === 'anniversary' || value.startsWith('month:') || value.startsWith('day:'))
    return 'period';
  if (value.startsWith('cabinet:')) return 'category';
  if (value.startsWith('tag:')) return value;
  return value.split(':')[0];
}
export function toggleFilter(active: string[], value: string) {
  if (value === 'all') return [];
  if (active.includes(value)) return active.filter((v) => v !== value);
  return [...active.filter((v) => dimension(v) !== dimension(value)), value];
}
