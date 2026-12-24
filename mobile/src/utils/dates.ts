/** Format a Date as YYYY-MM-DD in the device's time zone (not UTC). */
export function toDateString(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Parse YYYY-MM-DD as local midnight. `new Date('YYYY-MM-DD')` is UTC midnight,
 * which is the previous day in the Americas.
 */
export function parseDateString(value: string): Date {
  const [year, month, day] = value.split('T')[0].split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function formatDateString(value: string): string {
  return parseDateString(value).toLocaleDateString();
}
