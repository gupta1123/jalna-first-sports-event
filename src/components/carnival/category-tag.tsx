"use client";

import { cn } from "@/lib/utils";
import type { CategoryState } from "./category-state";
import { useEventsT } from "./i18n";

const STYLES: Record<CategoryState, string> = {
  open: "border-status-ok/30 bg-status-ok/10 text-status-ok",
  approval: "border-status-warn/30 bg-status-warn/10 text-status-warn",
  later: "border-status-info/30 bg-status-info/10 text-status-info",
  closed: "border-border bg-muted text-muted-foreground",
  idle: "border-border bg-muted text-muted-foreground",
  disabled: "border-border bg-muted text-muted-foreground",
  archived: "border-dashed border-border text-muted-foreground",
};

export function StateTag({ state, small }: { state: CategoryState; small?: boolean }) {
  const { t } = useEventsT();
  return (
    <span className={cn("shrink-0 rounded-full border font-medium", small ? "px-1.5 text-[11px] leading-5" : "px-2.5 py-0.5 text-xs", STYLES[state])}>
      {t(`catx.state.${state}`)}
    </span>
  );
}
