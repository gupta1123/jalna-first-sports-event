"use client";

import { useEffect, useState } from "react";
import { DEFAULT_SCENARIO, SCENARIO_KEY, SCENARIOS, STATE_KEY, currentScenario, type ScenarioName } from "@/lib/carnival/mock/scenarios";

/** Bottom-left switch for the pretend backend. Only rendered when NEXT_PUBLIC_CARNIVAL_MOCK=1. */
export function MockPanel() {
  const [scenario, setScenario] = useState<ScenarioName>(DEFAULT_SCENARIO);
  useEffect(() => setScenario(currentScenario()), []);
  const restart = (next: ScenarioName) => {
    window.localStorage.setItem(SCENARIO_KEY, next);
    window.sessionStorage.removeItem(STATE_KEY);
    const url = new URL(window.location.href);
    url.searchParams.delete("mock");
    window.location.href = url.toString();
  };
  return (
    <div className="fixed bottom-3 left-3 z-[100] max-w-[19rem] space-y-1.5 rounded-lg border border-amber-500/60 bg-background/95 p-2.5 text-xs shadow-lg">
      <p className="font-semibold text-amber-500">MOCK DATA · nothing is saved to the real server</p>
      <select aria-label="Mock scenario" className="w-full rounded border bg-background p-1" value={scenario} onChange={(event) => restart(event.target.value as ScenarioName)}>
        {Object.entries(SCENARIOS).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
      <button type="button" className="rounded border px-2 py-1 hover:bg-muted" onClick={() => restart(scenario)}>
        Reset this scenario
      </button>
    </div>
  );
}
