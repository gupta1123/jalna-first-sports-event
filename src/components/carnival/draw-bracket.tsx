"use client";

import { Check } from "lucide-react";
import { drawMatches, type DrawMatch } from "@/lib/carnival/draws";
import type { JsonRecord } from "@/lib/carnival/types";
import { cn } from "@/lib/utils";
import { roundName } from "./draw-state";
import { useEventsT } from "./i18n";
import { Empty } from "./shared";

/** `forParticipants` says "to be announced" where an organizer would see "not set". */
export function useMatchLabels(forParticipants = false) {
  const { t, locale } = useEventsT();
  return {
    round: (round: number, total: number) => {
      const name = roundName(round, total);
      return t(`draws.roundName.${name.key}`, { count: name.count });
    },
    when: (match: DrawMatch) => {
      const at = Date.parse(match.scheduledAt);
      if (Number.isNaN(at)) return t(forParticipants ? "draws.timeSoon" : "draws.noTime");
      const time = new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(at);
      return match.court ? `${time} · ${t("draws.court", { court: match.court })}` : time;
    },
  };
}

function Player({ name, winner, muted, mine }: { name: string; winner?: boolean; muted?: boolean; mine?: boolean }) {
  const { t } = useEventsT();
  return (
    <span className={cn("flex items-center justify-between gap-2 px-3 py-1.5 text-sm", (winner || mine) && "font-semibold", muted && "text-muted-foreground")}>
      <span className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 truncate">{name}</span>
        {mine && <span className="shrink-0 rounded-full bg-primary px-1.5 text-[11px] font-medium leading-5 text-primary-foreground">{t("public.you")}</span>}
      </span>
      {winner && <Check className="size-4 shrink-0 text-status-ok" aria-hidden="true" />}
    </span>
  );
}

/**
 * The knockout tree, one compact box per match. With `onSelect`, a match with both players can be opened.
 * `mine` holds the entry ids to point out. Narrow screens get a list by round instead of a sideways strip.
 */
export function BracketView({
  bracket,
  names,
  onSelect,
  mine,
  forParticipants = false,
}: {
  bracket: JsonRecord;
  names?: Record<string, string>;
  onSelect?: (match: DrawMatch) => void;
  mine?: Set<string>;
  forParticipants?: boolean;
}) {
  const { t } = useEventsT();
  const labels = useMatchLabels(forParticipants);
  const matches = drawMatches(bracket, names);
  if (!matches.length) return <Empty title={t("draws.unreadable")} />;
  const rounds = [...new Set(matches.map((match) => match.round))];
  const nameOf = (entry: DrawMatch["a"]) => (entry.id ? entry.name : t("draws.tbd"));
  const isMine = (id: string) => Boolean(id && mine?.has(id));

  const renderMatch = (match: DrawMatch) => {
    if (match.bye) {
      const through = match.a.id ? match.a : match.b;
      return (
        <li
          key={match.match}
          className={cn(
            "flex items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground",
            isMine(through.id) && "border-primary/60 text-foreground",
          )}
        >
          <span className="min-w-0 truncate">
            {through.name}
            {isMine(through.id) && <span className="ml-2 rounded-full bg-primary px-1.5 text-[11px] font-medium leading-5 text-primary-foreground">{t("public.you")}</span>}
          </span>
          <span className="shrink-0 text-xs">{t("draws.bye")}</span>
        </li>
      );
    }
    const ready = Boolean(match.a.id && match.b.id);
    const yours = isMine(match.a.id) || isMine(match.b.id);
    const body = (
      <>
        <span className="flex items-center justify-between gap-2 border-b px-3 py-1 text-xs text-muted-foreground">
          <span className="min-w-0 truncate">{labels.when(match)}</span>
          {match.score && <span className="shrink-0 font-medium text-foreground">{match.score}</span>}
        </span>
        {[match.a, match.b].map((entry, index) => (
          <Player
            key={index}
            name={nameOf(entry)}
            mine={isMine(entry.id)}
            winner={Boolean(match.winner) && match.winner === entry.id}
            muted={!entry.id || (Boolean(match.winner) && match.winner !== entry.id)}
          />
        ))}
      </>
    );
    const frame = cn("flex flex-col overflow-hidden rounded-lg border bg-card", yours && "border-primary ring-2 ring-primary/30");
    return (
      <li key={match.match}>
        {onSelect && ready ? (
          <button
            type="button"
            onClick={() => onSelect(match)}
            aria-label={`${nameOf(match.a)} – ${nameOf(match.b)}. ${match.winner ? t("draws.editResult") : t("draws.enterResult")}`}
            className={cn(frame, "w-full text-left outline-none transition-colors hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50")}
          >
            {body}
          </button>
        ) : (
          <div className={frame}>{body}</div>
        )}
      </li>
    );
  };

  return (
    <>
      <div className="hidden gap-3 overflow-x-auto pb-3 md:flex">
        {rounds.map((round) => (
          <section key={round} className="flex min-w-[220px] flex-1 flex-col gap-2">
            <h3 className="text-sm font-semibold">{labels.round(round, rounds.length)}</h3>
            <ol className="flex flex-1 flex-col justify-around gap-2">
              {matches.filter((match) => match.round === round).map(renderMatch)}
            </ol>
          </section>
        ))}
      </div>
      <div className="space-y-5 md:hidden">
        {rounds.map((round) => (
          <section key={round} className="space-y-2">
            <h3 className="text-sm font-semibold">{labels.round(round, rounds.length)}</h3>
            <ol className="flex flex-col gap-2">
              {matches.filter((match) => match.round === round).map(renderMatch)}
            </ol>
          </section>
        ))}
      </div>
    </>
  );
}
