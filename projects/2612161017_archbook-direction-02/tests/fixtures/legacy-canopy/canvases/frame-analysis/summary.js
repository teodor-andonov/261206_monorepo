export function railSummary(records, clearance) {
  const rails = records.filter(({ type }) => type === 'rail');
  const width = Math.max(0, ...rails.map(({ width }) => width));
  return { count: rails.length, width, outside: 150 + width / 2 + clearance };
}
