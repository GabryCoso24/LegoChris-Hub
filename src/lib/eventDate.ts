export function toLocalDateTimeValue(date: Date): string {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const day = date.getDate().toString().padStart(2, "0");
  const hours = date.getHours().toString().padStart(2, "0");
  const minutes = date.getMinutes().toString().padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function parseEventDate(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatEventDateRange(startValue: string, endValue?: string | null): string {
  const start = parseEventDate(startValue);
  if (!start) return startValue || "";

  const end = parseEventDate(endValue);
  const fullDateOpts: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  };

  if (!end) {
    return start.toLocaleDateString("it-IT", fullDateOpts);
  }

  if (isSameCalendarDay(start, end)) {
    const startStr = start.toLocaleDateString("it-IT", fullDateOpts);
    const endTimeStr = end.toLocaleTimeString("it-IT", {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `${startStr} – ${endTimeStr}`;
  }

  const shortDateOpts: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  };
  return `${start.toLocaleDateString("it-IT", shortDateOpts)} – ${end.toLocaleDateString("it-IT", shortDateOpts)}`;
}
