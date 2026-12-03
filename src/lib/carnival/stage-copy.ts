import type { EventStageName } from "./types";

/**
 * Participant-facing wording for each event stage. Mobile uses the same words
 * (upper-cased in its badge). The organizer desk uses the stage names from the
 * `stage.*` translations instead, so its header matches the Event stage card.
 */
export const PARTICIPANT_STAGE_LABEL: Record<EventStageName, string> = {
  registration_not_started: "Registration opens soon",
  registration_open: "Registration open",
  registration_closed: "Registration closed",
  event_running: "Event running",
  event_over: "Event over",
  archived: "Event ended",
};

/** What to tell someone who lands on the register page while registration is not open. */
export function registrationClosedCopy(stage?: string): { title: string; hint: string } {
  switch (stage) {
    case "registration_not_started":
      return { title: "Registration has not opened yet", hint: "Come back when registration opens." };
    case "event_running":
    case "event_over":
    case "archived":
      return { title: "Registration has ended", hint: "The event is under way or over. Fixtures and results are shared as they are published." };
    case "registration_closed":
      return { title: "Registration is closed", hint: "You can still see your entries and fix any documents the organizers asked for." };
    default:
      return { title: "Registration is not currently open", hint: "" };
  }
}
