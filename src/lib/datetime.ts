const TIME_ZONE = "Africa/Accra";

const shortDateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: TIME_ZONE,
});

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: TIME_ZONE,
});

const timeFormat = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: TIME_ZONE,
});

const fullFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "full",
  timeStyle: "medium",
  timeZone: TIME_ZONE,
});

/** "30 November 2026" */
export function formatLongDate(date: Date): string {
  return dateFormat.format(date);
}

/** "30 Nov 2026" */
export function formatShortDate(date: Date): string {
  return shortDateFormat.format(date);
}

/** "1:11 PM" */
export function formatClockTime(date: Date): string {
  return timeFormat.format(date);
}

/** "Monday 30 November 2026 at 13:11:12" (for tooltips) */
export function formatFullTimestamp(date: Date): string {
  return fullFormat.format(date);
}
