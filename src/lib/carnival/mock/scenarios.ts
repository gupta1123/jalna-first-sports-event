/** Mock scenarios. Chosen with `?mock=<name>` in the address bar, or with the panel at the bottom-left. */
export const SCENARIOS = {
  "not-started": "1. Registration not started (no players)",
  "no-players": "2. Registration open, no players yet",
  open: "3. Registration open, players coming in",
  "closed-fresh": "4a. Registration closed, no draws yet (some paid, some not)",
  "closed-drawn": "4b. Registration closed, most draws made (some timed, some public)",
  closed: "4c. Registration closed: a few draws in each state",
  live: "5. Event running: enter scores",
  over: "6. Event over: final results",
  participant: "Participant view (event running)",
  "old-rule": "Old server rule: unpaid or pending entries block a draw",
  slow: "Slow network (2 seconds per call)",
  "server-error": "Every call fails",
} as const;

export type ScenarioName = keyof typeof SCENARIOS;
export const DEFAULT_SCENARIO: ScenarioName = "open";
export const SCENARIO_KEY = "carnival.mock.scenario";
export const STATE_KEY = "carnival.mock.state";

export function currentScenario(): ScenarioName {
  if (typeof window === "undefined") return DEFAULT_SCENARIO;
  const asked = new URLSearchParams(window.location.search).get("mock");
  if (asked && asked in SCENARIOS) {
    window.localStorage.setItem(SCENARIO_KEY, asked);
    window.sessionStorage.removeItem(STATE_KEY);
  }
  const stored = window.localStorage.getItem(SCENARIO_KEY) ?? "";
  return stored in SCENARIOS ? (stored as ScenarioName) : DEFAULT_SCENARIO;
}

export const MOCK_ON = process.env.NEXT_PUBLIC_CARNIVAL_MOCK === "1";
