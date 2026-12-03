const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** "2026-11-26T00:00:00+05:30" -> "2026-11-26T00:00": the value a datetime-local input wants, in IST. */
export const toIstInput = (iso?: string | null) => {
  if (!iso) return "";
  const time = Date.parse(iso);
  return Number.isNaN(time) ? "" : new Date(time + IST_OFFSET_MS).toISOString().slice(0, 16);
};

/** The reverse: a datetime-local value is read as IST. Blank stays blank. */
export const fromIstInput = (value: string) => (value ? `${value}:00+05:30` : "");
