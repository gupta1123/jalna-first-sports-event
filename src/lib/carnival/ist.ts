const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** "2026-11-26T00:00:00+05:30" -> "2026-11-26T00:00": the value a datetime-local input wants, in IST. */
export const toIstInput = (iso?: string | null) => {
  if (!iso) return "";
  const time = Date.parse(iso);
  return Number.isNaN(time) ? "" : new Date(time + IST_OFFSET_MS).toISOString().slice(0, 16);
};

/** The reverse: a datetime-local value is read as IST. Blank stays blank. */
export const fromIstInput = (value: string) => (value ? `${value}:00+05:30` : "");

// Dates are kept in UTC and shown and typed in IST.
const IST_PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** An ISO timestamp as the date and time a person in Jalna would read off a clock. */
export function istParts(iso: string): { date: string; time: string } {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return { date: "", time: "" };
  const parts = Object.fromEntries(IST_PARTS.formatToParts(at).map((part) => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** The ISO timestamp for a date and time typed in IST, or "" when either is missing. */
export function fromIst(date: string, time: string): string {
  if (!date || !time) return "";
  const at = Date.parse(`${date}T${time}:00+05:30`);
  return Number.isNaN(at) ? "" : new Date(at).toISOString();
}
