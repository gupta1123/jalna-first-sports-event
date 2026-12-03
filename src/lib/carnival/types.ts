export type JsonRecord = Record<string, unknown>;

export interface CategoryRule {
  event: string;
  name: string;
  enabled: boolean;
  rulesApproved: boolean;
  registrationOpen: boolean;
  /** null or missing while the fee is still to be announced. */
  fee?: number | null;
  feePending?: boolean;
  feeCurrency?: string;
  feeUnit?: string;
  entryType: string;
  rosterMin: number;
  rosterMax: number;
  genderRule?: string;
  ageReferenceDate?: string;
  minAge?: number | null;
  maxAge?: number | null;
  description?: string;
  registrationOpensAt?: string | null;
  registrationClosesAt?: string | null;
  rulesVersion?: number;
  rulesText?: string;
  rulesStatus?: string;
  capacity?: number;
  remaining?: number;
  captainMin?: number;
  captainMax?: number;
  substituteMax?: number;
  schoolRequired?: boolean;
  teamRequired?: boolean;
  format?: CompetitionFormat;
  /** Sent only when the organizer shows prizes to participants. */
  prizes?: number[];
  ageProofRequired?: boolean;
}

/** How a sport's matches are scored. Decides what an organizer enters and what players see. */
export type Scoring = { type: "sets"; bestOf: number } | { type: "points" } | { type: "result" };

export interface CarnivalSport {
  name: string;
  scoring?: Scoring;
  icon?: string;
  description?: string;
  entryType?: string;
  categories: CategoryRule[];
}

export interface PublicCarnival {
  event: {
    id: string;
    title: string;
    publicName?: string;
    overview?: string;
    organizer?: string;
    dates?: { start?: string; end?: string; timezone?: string };
    venue?: { name?: string; city?: string; state?: string };
    registration?: {
      opensAt?: string;
      closesAt?: string;
      channel?: string;
      status?: string;
    };
    /** Sent by the backend; the single source of truth for the event stage. */
    stage?: EventStageName;
    stageInfo?: { stage: EventStageName; forced: boolean; message: string; archiveAt?: string };
    generalRules?: string[];
    scheduleOutline?: Array<{ date: string; title: string; summary?: string }>;
    assets?: { logo?: string; heroImage?: string };
  };
  sports: CarnivalSport[];
  settings?: Record<string, JsonRecord>;
  draws: JsonRecord[];
  admin: boolean;
}

export interface CarnivalAccount {
  id: string;
  name: string;
  email?: string;
  mobile?: string;
}

export interface DocumentReview {
  key?: string;
  status?: string;
  reason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface Athlete extends JsonRecord {
  athleteId: string;
  first: string;
  last: string;
  mobile: string;
  dob: string;
  gender: string;
  photo?: string;
  team?: string;
  captain?: boolean;
  substitute?: boolean;
  emergencyContact?: string;
  guardianConsent?: boolean;
  ageProofKey?: string;
  guardianConsentKey?: string;
  ageProofReview?: DocumentReview;
  guardianConsentReview?: DocumentReview;
}

export type PaymentState =
  | "free"
  | "due"
  | "processing"
  | "failed"
  | "paid"
  | "refunded";

/** The server's summary of an entry's payment. */
export interface PaymentInfo {
  state: PaymentState;
  canPay: boolean;
  /** Why money that is owed cannot be paid right now. */
  blocked: "inactive" | "stage" | "unavailable" | "not_open" | null;
  /** Paid, or payable, with test keys: no real money moves. */
  test: boolean;
  refundNeeded: boolean;
  reference: string;
  refundedAmount: number;
}

export interface CarnivalRegistration {
  paymentInfo?: PaymentInfo;
  id: string;
  event: string;
  name: string;
  contactName: string;
  contactMobile: string;
  contactEmail: string;
  contactRelationship: string;
  reviewStatus: string;
  paymentStatus: string;
  registrationStatus: string;
  eligibilityStatus: string;
  fee: number;
  createdAt: string;
  athletes: Athlete[];
  raw: JsonRecord;
}

export interface CarnivalMe {
  account: CarnivalAccount;
  registrations: CarnivalRegistration[];
  admin: boolean;
}

export interface AdminWorkspace {
  registrations: CarnivalRegistration[];
  brackets: JsonRecord[];
  settings: Record<string, JsonRecord>;
  categoryRules: JsonRecord[];
  eventStage?: EventStageDetails;
  /** Missing on an older backend. */
  tournament?: TournamentSettings;
  /** Sports and categories, including archived ones. Missing on an older backend. */
  catalog?: CatalogSport[];
}

export type EntryType = "individual" | "pair" | "team";
export type GenderRule = "any" | "male" | "female" | "mixed";

export interface CatalogCategory {
  name: string;
  archived: boolean;
  entryType: EntryType;
  rosterMin: number;
  rosterMax: number;
  genderRule: GenderRule;
  minAge: number | null;
  maxAge: number | null;
  /** null: to be announced. */
  baseFee: number | null;
  description: string;
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
  /** Which documents may be added after the entry is submitted, and by when. */
  evidenceLater?: { photo: boolean; ageProof: boolean; guardianConsent: boolean };
  evidenceDueAt?: string | null;
  /** null or missing means "same as the sport". */
  format?: CompetitionFormat | null;
  /** Prize amounts by place; missing means the category still uses what its sport held. */
  prizes?: number[] | null;
  /** Write-only: what an admin sends to change the two settings above. */
  evidence?: { later: { photo: boolean; ageProof: boolean; guardianConsent: boolean }; dueAt: string | null };
}

export type CompetitionFormat = "knockout" | "manual";

/** Starting values for a sport's new categories, plus how many playing areas it has. */
export interface SportDefaults {
  entryType: EntryType;
  rosterMin: number;
  rosterMax: number;
  format: CompetitionFormat;
  playingAreas: number;
}

/** Event-wide competition settings. */
export interface TournamentSettings {
  showPrizes: boolean;
  dayStart: string;
  dayEnd: string;
  breakMinutes: number;
}

export interface CatalogSport {
  name: string;
  scoring?: Scoring;
  defaults?: SportDefaults;
  icon: string;
  description: string;
  archived: boolean;
  formats: string[];
  prizes: number[];
  mixedPrizes: number[] | null;
  matchDurations: number[];
  categories: CatalogCategory[];
}

export const EVENT_STAGES = [
  "registration_not_started",
  "registration_open",
  "registration_closed",
  "event_running",
  "event_over",
  "archived",
] as const;
export type EventStageName = (typeof EVENT_STAGES)[number];

export interface EventSchedule {
  registrationOpensAt: string;
  registrationClosesAt: string;
  eventStartDate: string;
  eventEndDate: string;
  archiveAfterDays: number;
}

export interface EventStageDetails {
  stage: EventStageName;
  automaticStage: EventStageName;
  override: EventStageName | null;
  forced: boolean;
  schedule: EventSchedule;
  archiveAt: string;
}

export interface RegistrationPolicy {
  consentPolicyVersion: string;
  policyDocument: {
    url: string;
    fileName: string;
    contentType: string;
    size: number;
  } | null;
}

export interface PlayerDraft {
  clientId: string;
  first: string;
  last: string;
  mobile: string;
  dob: string;
  gender: string;
  school: string;
  team: string;
  captain: boolean;
  substitute: boolean;
  photo: string;
  ageProofKey: string;
  guardianConsentKey: string;
  guardianName: string;
  guardianRelationship: string;
  guardianMobile: string;
  guardianConsent: boolean;
  emergencyContact: string;
}

export interface RegistrationDraft {
  event: string;
  name: string;
  contactRelationship: string;
  players: PlayerDraft[];
  consent: boolean;
  consentVersion: string;
}

export interface RazorpayResult {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface PaymentOrder {
  /** Set when an earlier payment was found, so no checkout is needed. */
  settled?: boolean;
  paymentStatus?: string;
  message?: string;
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  registrationId: string;
  name?: string;
  email?: string;
  contact?: string;
  description?: string;
}
