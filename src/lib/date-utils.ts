export type DatePeriod = 'DAY' | 'MONTH' | 'YEAR';

function toValidDate(value: Date | string | number | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getDateParts(
  date: Date,
  options?: { includeTime?: boolean; includeSeconds?: boolean; timeZone?: string }
): Record<string, string> {
  const formatOptions: Intl.DateTimeFormatOptions = {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(options?.includeTime
      ? {
          hour: '2-digit',
          minute: '2-digit',
          ...(options.includeSeconds ? { second: '2-digit' } : {}),
          hour12: true,
        }
      : {}),
    ...(options?.timeZone ? { timeZone: options.timeZone } : {}),
  };

  const parts = new Intl.DateTimeFormat('en-US', formatOptions).formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }
  return map;
}

/** Formats a date as `dd/mm/yyyy`. */
export function formatUniformDate(
  value: Date | string | number | null | undefined,
  options?: { timeZone?: string; fallback?: string }
): string {
  const fallback = options?.fallback ?? '';
  const date = toValidDate(value);
  if (!date) return fallback;
  const parts = getDateParts(date, { timeZone: options?.timeZone });
  return `${parts.day}/${parts.month}/${parts.year}`;
}

/** Formats a date and time as `dd/mm/yyyy hh:mm AM/PM` (or `hh:mm:ss AM/PM`). */
export function formatUniformDateTime(
  value: Date | string | number | null | undefined,
  options?: { includeSeconds?: boolean; timeZone?: string; fallback?: string }
): string {
  const fallback = options?.fallback ?? '';
  const date = toValidDate(value);
  if (!date) return fallback;
  const parts = getDateParts(date, {
    includeTime: true,
    includeSeconds: options?.includeSeconds,
    timeZone: options?.timeZone,
  });
  const timePart = options?.includeSeconds
    ? `${parts.hour}:${parts.minute}:${parts.second}`
    : `${parts.hour}:${parts.minute}`;
  const period = (parts.dayPeriod ?? '').toUpperCase();
  return `${parts.day}/${parts.month}/${parts.year} ${timePart} ${period}`.trim();
}

/** Formats a time as `hh:mm AM/PM` (or `hh:mm:ss AM/PM`). */
export function formatUniformTime(
  value: Date | string | number | null | undefined,
  options?: { includeSeconds?: boolean; timeZone?: string; fallback?: string }
): string {
  const fallback = options?.fallback ?? '';
  const date = toValidDate(value);
  if (!date) return fallback;
  const parts = getDateParts(date, {
    includeTime: true,
    includeSeconds: options?.includeSeconds,
    timeZone: options?.timeZone,
  });
  const timePart = options?.includeSeconds
    ? `${parts.hour}:${parts.minute}:${parts.second}`
    : `${parts.hour}:${parts.minute}`;
  const period = (parts.dayPeriod ?? '').toUpperCase();
  return `${timePart} ${period}`.trim();
}

export function formatDate(referenceDate: Date | string, period: DatePeriod): string {
  const date = new Date(referenceDate);

  switch (period) {
    case 'DAY':
      return formatUniformDate(date);
    case 'MONTH':
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
      });
    case 'YEAR':
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
      });
    default:
      return formatUniformDate(date);
  }
}
