/** Pure helpers for the category editor: what state a category is in, and which edits are unsaved. */

export type CategoryState =
  | "archived"
  | "disabled"
  | "approval"
  | "closed"
  | "later"
  | "idle"
  | "open";

/** The one word that answers "can people register for this?", most decisive reason first. */
export function categoryState(input: {
  archived: boolean;
  enabled: boolean;
  approved: boolean;
  closed: boolean;
  /** The category's own registration opening, if it has one. */
  opensAt?: string | null;
  /** What the public API says right now; also false when the whole event is not taking entries. */
  registrationOpen: boolean;
  now: number;
}): CategoryState {
  if (input.archived) return "archived";
  if (!input.enabled) return "disabled";
  if (!input.approved) return "approval";
  if (input.closed) return "closed";
  if (input.opensAt && Date.parse(input.opensAt) > input.now) return "later";
  return input.registrationOpen ? "open" : "idle";
}

/** Everything an organizer can edit on a category, as the inputs hold it. */
export type CategoryForm = {
  entryType: string;
  genderRule: string;
  rosterMin: string;
  rosterMax: string;
  description: string;
  opens: string;
  closes: string;
  archived: boolean;
  minAge: string;
  maxAge: string;
  laterPhoto: boolean;
  laterAgeProof: boolean;
  laterConsent: boolean;
  dueAt: string;
  referenceDate: string;
  captainMin: string;
  captainMax: string;
  substituteMax: string;
  rulesText: string;
  approved: boolean;
  fee: string;
  capacity: string;
  closed: boolean;
  /** "" means the same as the sport. */
  format: string;
  /** Prize amounts by place, as a JSON list of what the boxes hold. */
  prizes: string;
  schoolRequired: boolean;
  clubRequired: boolean;
};

export type Field = keyof CategoryForm;
export type Section = "details" | "settings" | "rules";
export type Tab = "details" | "rules" | "fee";

/** Which backend action saves each field. */
export const SECTION_FIELDS: Record<Section, Field[]> = {
  details: [
    "entryType", "genderRule", "rosterMin", "rosterMax", "description", "opens", "closes", "archived",
    "minAge", "maxAge", "laterPhoto", "laterAgeProof", "laterConsent", "dueAt", "format", "prizes",
  ],
  settings: ["fee", "capacity", "closed"],
  rules: ["referenceDate", "captainMin", "captainMax", "substituteMax", "rulesText", "approved", "schoolRequired", "clubRequired"],
};

/** Which tab shows each field. `archived` and `closed` live in the header control, on no tab. */
export const TAB_FIELDS: Record<Tab, Field[]> = {
  details: ["entryType", "genderRule", "format", "rosterMin", "rosterMax", "description", "opens", "closes"],
  rules: [
    "minAge", "maxAge", "referenceDate", "captainMin", "captainMax", "substituteMax",
    "laterPhoto", "laterAgeProof", "laterConsent", "dueAt", "schoolRequired", "clubRequired", "rulesText", "approved",
  ],
  fee: ["fee", "capacity", "prizes"],
};

/** Fields whose change can make existing entries ineligible, so it must be acknowledged. */
export const RISKY_FIELDS = ["entryType", "rosterMin", "rosterMax", "genderRule", "minAge", "maxAge"] as const;

/** Edited fields that really differ from what is saved. */
export const changedFields = (saved: CategoryForm, edits: Partial<CategoryForm>): Field[] =>
  (Object.keys(edits) as Field[]).filter((key) => edits[key] !== saved[key]);

export const sectionsToSave = (changed: Field[]): Section[] =>
  (["details", "settings", "rules"] as Section[]).filter((section) =>
    SECTION_FIELDS[section].some((field) => changed.includes(field)),
  );

/** Edits that remain after the given sections were saved. */
export function withoutSections(edits: Partial<CategoryForm>, saved: Section[]): Partial<CategoryForm> {
  const done = new Set<Field>(saved.flatMap((section) => SECTION_FIELDS[section]));
  return Object.fromEntries(
    Object.entries(edits).filter(([key]) => !done.has(key as Field)),
  ) as Partial<CategoryForm>;
}

const wholeOrBlank = (text: string, minimum: number) =>
  text === "" || (Number.isInteger(Number(text)) && Number(text) >= minimum);

/** The prize boxes: one string per place. */
export const prizeBoxes = (prizes: string): string[] => JSON.parse(prizes || "[]") as string[];
export const prizeText = (amounts: Array<string | number>) => JSON.stringify(amounts.map(String));
const badPrize = (text: string) => text.trim() === "" || !Number.isFinite(Number(text)) || Number(text) < 0;

/** True when a number box holds something that can't be saved. */
export function hasBadNumbers(form: CategoryForm): boolean {
  const fee = Number(form.fee);
  return (
    prizeBoxes(form.prizes).some(badPrize) ||
    // Blank is allowed: the fee is then "to be announced".
    (form.fee.trim() !== "" && (!Number.isFinite(fee) || fee < 0)) ||
    !wholeOrBlank(form.capacity, 1) ||
    form.rosterMin === "" || !wholeOrBlank(form.rosterMin, 1) ||
    form.rosterMax === "" || !wholeOrBlank(form.rosterMax, 1) ||
    !wholeOrBlank(form.minAge, 0) || !wholeOrBlank(form.maxAge, 1) ||
    !wholeOrBlank(form.captainMin, 0) || !wholeOrBlank(form.captainMax, 0) || !wholeOrBlank(form.substituteMax, 0)
  );
}
