import type {
  Athlete,
  CarnivalRegistration,
  CategoryRule,
  DocumentReview,
  JsonRecord,
  PaymentInfo,
  PaymentState,
  PlayerDraft,
  RegistrationDraft,
} from "./types.ts";

export function record(value: unknown): JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : {};
}

export function textValue(...values: unknown[]): string {
  return (
    values.find(
      (value): value is string => typeof value === "string" && value.length > 0,
    ) ?? ""
  );
}

export function objectList(value: unknown): JsonRecord[] {
  return Array.isArray(value) ? value.map(record) : [];
}

function documentReview(
  value: unknown,
  fallbackStatus?: unknown,
): DocumentReview {
  const item = record(value);
  return {
    ...item,
    key: textValue(item.key),
    status: textValue(item.status, item.reviewStatus, fallbackStatus),
    reason: textValue(item.reason),
  };
}

/**
 * The review of one document. The server keeps its status and reason as flat fields on the athlete.
 * Without a file there is nothing to review, so only "not required" is worth keeping.
 */
function athleteDocumentReview(
  nested: unknown,
  key: string,
  status: unknown,
  reason: unknown,
): DocumentReview {
  const review = documentReview(nested, status);
  return {
    ...review,
    status: key || review.status === "not_required" ? review.status : "",
    reason: key ? review.reason || textValue(reason) : "",
  };
}

export function normalizeAthlete(value: unknown): Athlete {
  const source = record(value);
  const item = { ...record(source.details), ...source };
  const reviews = record(item.documentReviews);
  const proof = record(item.ageProof);
  const consent = record(item.guardianConsentDocument);
  const ageProofKey = textValue(item.ageProofKey, proof.key);
  const guardianConsentKey = textValue(item.guardianConsentKey, consent.key);
  return {
    ...item,
    athleteId: textValue(item.athleteId, item.id, item._id),
    first: textValue(item.first, item.firstName, item.name),
    last: textValue(item.last, item.lastName),
    mobile: textValue(item.mobile, item.phoneNumber),
    dob: textValue(item.dob, item.dateOfBirth),
    gender: textValue(item.gender),
    photo: textValue(item.photo, item.photoKey, item.photoUrl),
    team: textValue(item.team, item.clubTeam),
    captain: item.captain === true || item.isCaptain === true,
    substitute: item.substitute === true || item.isSubstitute === true,
    emergencyContact: textValue(
      item.emergencyContactMobile,
      item.emergencyContact,
      item.secondaryContactMobile,
    ),
    guardianConsent:
      item.guardianConsent === true || item.guardianConsentAffirmed === true,
    ageProofKey,
    guardianConsentKey,
    ageProofReview: athleteDocumentReview(
      item.ageProofReview ?? reviews.age_proof ?? proof,
      ageProofKey,
      item.ageProofReviewStatus ?? item.ageProofStatus,
      item.ageProofReviewReason,
    ),
    guardianConsentReview: athleteDocumentReview(
      item.guardianConsentReview ?? reviews.guardian_consent ?? consent,
      guardianConsentKey,
      item.guardianConsentReviewStatus ?? item.guardianConsentStatus,
      item.guardianConsentReviewReason,
    ),
  };
}

function normalizePaymentInfo(value: unknown): PaymentInfo | undefined {
  const item = record(value);
  const states = ["free", "due", "processing", "failed", "paid", "refunded"];
  const state = textValue(item.state);
  if (!states.includes(state)) return undefined;
  const blocked = textValue(item.blocked);
  return {
    state: state as PaymentState,
    canPay: item.canPay === true,
    blocked: ["inactive", "stage", "unavailable", "not_open"].includes(blocked)
      ? (blocked as PaymentInfo["blocked"])
      : null,
    test: item.test === true,
    refundNeeded: item.refundNeeded === true,
    reference: textValue(item.reference),
    refundedAmount:
      typeof item.refundedAmount === "number" ? item.refundedAmount : 0,
  };
}

const entryInactive = (entry: CarnivalRegistration) =>
  entry.reviewStatus === "rejected" ||
  ["rejected", "withdrawn", "cancelled", "expired"].includes(
    entry.registrationStatus,
  );

/** The payment summary of an entry. Older servers send none, so it is worked out from the status. */
export function paymentOf(entry: CarnivalRegistration): PaymentInfo {
  if (entry.paymentInfo) return entry.paymentInfo;
  const state: PaymentState = !(entry.fee > 0)
    ? "free"
    : (["paid", "processing", "failed", "refunded"] as const).find(
        (value) => value === entry.paymentStatus,
      ) ?? "due";
  const owed = state === "due" || state === "failed";
  const inactive = entryInactive(entry);
  return {
    state,
    canPay: owed && !inactive,
    blocked: owed && inactive ? "inactive" : null,
    test: false,
    refundNeeded: false,
    reference: textValue(entry.raw.razorpayPaymentId, entry.raw.paymentId),
    refundedAmount: 0,
  };
}

/** What a participant is told about their payment, in one or two sentences. */
export function paymentMessage(
  info: PaymentInfo,
  entry: CarnivalRegistration,
): string {
  if (info.state === "free") return "There is no fee for this entry.";
  if (info.state === "processing")
    return "Your payment is being confirmed. Please don’t pay again.";
  if (info.state === "refunded") return "This payment was refunded.";
  if (info.state === "paid") {
    if (info.refundNeeded && entryInactive(entry))
      return "Paid. This entry is no longer active, so contact the organizers about a refund.";
    if (info.refundNeeded)
      return "Paid. A second payment was also received. Contact the organizers about a refund.";
    if (info.refundedAmount > 0)
      return `Paid. ${money(info.refundedAmount)} has been refunded.`;
    return "Paid. Thank you.";
  }
  if (info.blocked === "inactive")
    return "Nothing to pay. This entry is no longer active.";
  if (info.blocked === "not_open") return "Online payment opens soon.";
  if (info.blocked === "stage")
    return "Online payment is closed. Please contact the organizers.";
  if (info.blocked === "unavailable")
    return "Online payment is not available yet.";
  return info.state === "failed"
    ? "The last payment didn’t go through. You can try again."
    : "You can pay now. Organizer approval is separate.";
}

export function normalizeRegistration(value: unknown): CarnivalRegistration {
  const item = record(value);
  const contact = record(
    item.designatedContact ?? item.contact ?? item.account,
  );
  return {
    id: textValue(item.id, item.registrationId, item._id),
    event: textValue(item.event),
    name: textValue(item.name, item.teamName),
    contactName: textValue(contact.name, contact.fullName, item.contactName),
    contactMobile: textValue(
      contact.mobile,
      contact.phoneNumber,
      item.contactMobile,
    ),
    contactEmail: textValue(contact.email, item.contactEmail),
    contactRelationship: textValue(item.contactRelationship),
    reviewStatus: textValue(item.reviewStatus) || "pending_review",
    paymentStatus: textValue(item.paymentStatus) || "unknown",
    registrationStatus:
      textValue(item.registrationStatus, item.status) || "submitted",
    eligibilityStatus: textValue(item.eligibilityStatus) || "not_reviewed",
    fee:
      typeof item.fee === "number" && Number.isFinite(item.fee)
        ? item.fee
        : Number.NaN,
    createdAt: textValue(item.createdAt, item.submittedAt),
    athletes: objectList(item.athletes ?? item.players).map(normalizeAthlete),
    raw: item,
    paymentInfo: normalizePaymentInfo(item.paymentInfo),
  };
}

export function playerName(player: { first?: string; last?: string }): string {
  return (
    [player.first, player.last].filter(Boolean).join(" ") || "Unnamed athlete"
  );
}

export function statusLabel(status: string): string {
  return status
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function money(
  amount: number,
  currency = "INR",
  locale = "en-IN",
): string {
  if (!Number.isFinite(amount)) return "Not provided";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    // Whole amounts read as ₹500; paise are shown only when there are any.
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function dateLabel(value?: string, locale = "en-IN"): string {
  if (!value) return "Not set";
  const date = new Date(
    value.length === 10 ? `${value}T00:00:00+05:30` : value,
  );
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(date);
}

export function ageOn(dob: string, referenceDate: string): number | null {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(dob) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(referenceDate)
  )
    return null;
  const birth = new Date(`${dob}T00:00:00Z`);
  const reference = new Date(`${referenceDate}T00:00:00Z`);
  if (
    Number.isNaN(birth.getTime()) ||
    Number.isNaN(reference.getTime()) ||
    birth.toISOString().slice(0, 10) !== dob ||
    reference.toISOString().slice(0, 10) !== referenceDate ||
    dob > referenceDate
  )
    return null;
  let age = reference.getUTCFullYear() - birth.getUTCFullYear();
  if (
    reference.getUTCMonth() < birth.getUTCMonth() ||
    (reference.getUTCMonth() === birth.getUTCMonth() &&
      reference.getUTCDate() < birth.getUTCDate())
  )
    age--;
  return age;
}

export function blankPlayer(): PlayerDraft {
  return {
    clientId:
      globalThis.crypto?.randomUUID?.() ??
      `player-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    first: "",
    last: "",
    mobile: "",
    dob: "",
    gender: "",
    school: "",
    team: "",
    captain: false,
    substitute: false,
    photo: "",
    ageProofKey: "",
    guardianConsentKey: "",
    guardianName: "",
    guardianRelationship: "",
    guardianMobile: "",
    guardianConsent: false,
    emergencyContact: "",
  };
}

export const FEE_PENDING_TEXT = "Entry fee to be announced";

/** True while the organisers have not set the fee. Only an approved 0 is free. */
export const feeIsPending = (category: Pick<CategoryRule, "fee" | "feePending">): boolean =>
  category.feePending === true || typeof category.fee !== "number" || !Number.isFinite(category.fee);

/** "Entry fee to be announced", "Free entry", or the amount (per team, pair or athlete). */
export function categoryFeeText(category: Pick<CategoryRule, "fee" | "feePending" | "feeUnit">): string {
  if (feeIsPending(category)) return FEE_PENDING_TEXT;
  if (category.fee === 0) return "Free entry";
  return `${money(category.fee as number)} per ${category.feeUnit ?? "entry"}`;
}

/** The cash awards listed for a category, by place. A place with no award is left out. */
export function prizeRows(category: Pick<CategoryRule, "prizes">): { place: string; amount: number }[] {
  return ["Winner", "Runner-up", "Third"]
    .map((place, index) => ({ place, amount: category.prizes?.[index] }))
    .filter((row): row is { place: string; amount: number } => typeof row.amount === "number" && row.amount > 0);
}

/** Who receives the award. */
export const awardNote = (entryType: string): string =>
  entryType === "team" ? "Awards go to the team." : entryType === "pair" ? "Awards go to the pair." : "Awards go to the player.";

export function categoryAvailable(category: CategoryRule): boolean {
  return (
    category.enabled === true &&
    category.rulesApproved === true &&
    category.registrationOpen === true
  );
}

export const GUARDIAN_RELATIONSHIPS = [
  { value: "parent", label: "Parent" },
  { value: "legal_guardian", label: "Legal guardian" },
  { value: "other", label: "Other" },
];

/** A mobile number as the server accepts it: ten digits, without spacing or the India prefix. */
export function mobileNumber(value: string): string {
  return value
    .replace(/[\s()-]/g, "")
    .replace(/^(\+91|91(?=\d{10}$)|0(?=\d{10}$))/, "");
}

const validMobile = (value: string) => /^[6-9]\d{9}$/.test(mobileNumber(value));

/** What the server lets anyone correct on a submitted athlete. Date of birth and gender are fixed. */
export function editableDetails(athlete: Athlete) {
  return {
    first: athlete.first,
    last: athlete.last,
    mobile: athlete.mobile,
    school: textValue(athlete.school),
    team: textValue(athlete.team),
    captain: athlete.captain === true,
    substitute: athlete.substitute === true,
  };
}

/** Only what was changed, under the server's field names. */
export function athleteChanges(
  before: ReturnType<typeof editableDetails>,
  after: ReturnType<typeof editableDetails>,
): JsonRecord {
  const names: Record<string, string> = {
    team: "clubTeam",
    captain: "isCaptain",
    substitute: "isSubstitute",
  };
  return Object.fromEntries(
    Object.entries(after)
      .filter(([key, value]) => value !== before[key as keyof typeof before])
      .map(([key, value]) => [
        names[key] ?? key,
        key === "mobile" ? mobileNumber(String(value)) : value,
      ]),
  );
}

/** Brings an athlete saved in the browser by an earlier version up to the current choices. */
export function restorePlayer(saved: Partial<PlayerDraft>): PlayerDraft {
  const blank = blankPlayer();
  const player = { ...blank, ...saved, clientId: saved.clientId || blank.clientId };
  const relationship = player.guardianRelationship
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  return {
    ...player,
    gender: ["male", "female"].includes(player.gender) ? player.gender : "",
    guardianRelationship: GUARDIAN_RELATIONSHIPS.some(
      (option) => option.value === relationship,
    )
      ? relationship
      : "",
  };
}

/** Moves a draft to another category, keeping what has already been typed. */
export function draftForCategory(
  draft: RegistrationDraft,
  category: CategoryRule,
): RegistrationDraft {
  const count = Math.max(
    category.rosterMin,
    Math.min(draft.players.length, category.rosterMax),
  );
  return {
    ...draft,
    event: category.event,
    players: Array.from(
      { length: count },
      (_, index) =>
        draft.players[index] ?? {
          ...blankPlayer(),
          captain: category.entryType === "team" && index === 0,
        },
    ),
  };
}

/** One athlete as the register action expects it. The server's field names differ from the form's. */
export function playerPayload(
  player: PlayerDraft,
  category: CategoryRule,
): JsonRecord {
  const age = ageOn(player.dob, category.ageReferenceDate ?? "");
  const team = category.entryType === "team";
  return {
    first: player.first.trim(),
    last: player.last.trim(),
    mobile: mobileNumber(player.mobile),
    dob: player.dob,
    gender: { male: "Male", female: "Female" }[player.gender] ?? "",
    school: player.school.trim(),
    clubTeam: player.team.trim(),
    isCaptain: team && player.captain,
    isSubstitute: team && player.substitute,
    photo: player.photo,
    ageProofKey: player.ageProofKey,
    ...(age !== null && age < 18
      ? {
          guardianName: player.guardianName.trim(),
          guardianRelationship: player.guardianRelationship,
          guardianMobile: mobileNumber(player.guardianMobile),
          secondaryContactMobile: mobileNumber(player.emergencyContact),
          guardianConsentAffirmed: player.guardianConsent,
          guardianConsentKey: player.guardianConsentKey,
        }
      : {}),
  };
}

export function validateDraft(
  draft: RegistrationDraft,
  category: CategoryRule,
): string[] {
  const errors: string[] = [];
  if (draft.event !== category.event || !categoryAvailable(category))
    errors.push("This category is not open for registration.");
  if (!draft.contactRelationship)
    errors.push("Select your relationship to the athletes.");
  if (category.entryType !== "individual" && !draft.name.trim())
    errors.push("Enter a team or pair name.");
  if (
    draft.players.length < category.rosterMin ||
    draft.players.length > category.rosterMax
  )
    errors.push(
      `This category requires ${category.rosterMin}–${category.rosterMax} athletes.`,
    );
  const keys = new Set<string>();
  draft.players.forEach((player, index) => {
    const prefix = `Athlete ${index + 1}: `;
    if (!player.first.trim() || !player.last.trim())
      errors.push(prefix + "enter first and last names.");
    if (!validMobile(player.mobile))
      errors.push(prefix + "enter a valid mobile number.");
    const age = ageOn(player.dob, category.ageReferenceDate ?? "");
    if (age === null)
      errors.push(
        prefix +
          "enter a valid DOB. The category must have an age reference date.",
      );
    if (
      age !== null &&
      typeof category.maxAge === "number" &&
      age >= category.maxAge
    )
      errors.push(
        prefix +
          `must be under ${category.maxAge} on ${dateLabel(category.ageReferenceDate)}.`,
      );
    if (!player.gender) errors.push(prefix + "select gender.");
    if (
      ["male", "female"].includes(category.genderRule ?? "") &&
      player.gender !== category.genderRule
    )
      errors.push(prefix + "gender does not match this category.");
    if (!player.photo) errors.push(prefix + "upload a photo.");
    if (category.ageProofRequired !== false && !player.ageProofKey)
      errors.push(prefix + "upload age proof.");
    if (category.schoolRequired && !player.school.trim())
      errors.push(prefix + "enter school or club.");
    if (category.teamRequired && !player.team.trim())
      errors.push(prefix + "enter team affiliation.");
    if (age !== null && age < 18) {
      if (
        !player.guardianName.trim() ||
        !player.guardianRelationship.trim() ||
        !validMobile(player.guardianMobile) ||
        !validMobile(player.emergencyContact)
      )
        errors.push(
          prefix + "complete guardian and emergency contact details.",
        );
      if (!player.guardianConsent || !player.guardianConsentKey)
        errors.push(prefix + "guardian consent and its document are required.");
    }
    const key = `${player.first.trim().toLowerCase()}|${player.last.trim().toLowerCase()}|${player.dob}`;
    if (keys.has(key))
      errors.push(prefix + "this athlete is already in this roster.");
    keys.add(key);
  });
  if (
    category.genderRule === "mixed" &&
    !["male", "female"].every((gender) =>
      draft.players.some((player) => player.gender === gender),
    )
  )
    errors.push("Mixed doubles requires one male and one female athlete.");
  const captains = draft.players.filter((player) => player.captain).length;
  const substitutes = draft.players.filter(
    (player) => player.substitute,
  ).length;
  if (category.captainMin !== undefined && captains < category.captainMin)
    errors.push(`Select at least ${category.captainMin} captain(s).`);
  if (category.captainMax !== undefined && captains > category.captainMax)
    errors.push(`Select no more than ${category.captainMax} captain(s).`);
  if (
    category.substituteMax !== undefined &&
    substitutes > category.substituteMax
  )
    errors.push(`Select no more than ${category.substituteMax} substitutes.`);
  if (!draft.consent || !draft.consentVersion)
    errors.push("Read and accept the current registration policy.");
  return errors;
}

export function csvValue(value: unknown): string {
  let safe = value == null ? "" : String(value);
  // Prevent spreadsheet formula execution when an export is opened in Excel/Sheets.
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(safe)) safe = `'${safe}`;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function makeCsv(rows: unknown[][]): string {
  return "\uFEFF" + rows.map((row) => row.map(csvValue).join(",")).join("\r\n");
}
