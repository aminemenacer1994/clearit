export function parseDay(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return null;
  }
  const time = Date.parse(`${trimmed}T00:00:00.000Z`);
  return Number.isFinite(time) ? time : null;
}

export function formatDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}
