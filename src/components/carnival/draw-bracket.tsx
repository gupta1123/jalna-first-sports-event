"use client";

import { ArrowLeftRight, Check, ChevronRight, Clock, Trophy } from "lucide-react";
import { drawMatches, type DrawMatch } from "@/lib/carnival/draws";
import type { JsonRecord } from "@/lib/carnival/types";
import { cn } from "@/lib/utils";
import { roundName } from "./draw-state";
import { useEventsT } from "./i18n";
import { TimeEditor } from "./match-time-editor";
import { Empty } from "./shared";
import css from "./draw-bracket.module.css";

/** What a sport calls the place a match is played on. */
const AREA: Record<string, string> = { "table tennis": "table", chess: "board", carrom: "board", football: "ground", cricket: "ground" };

/** "Table", "Board", "Ground" or "Court" for a category key or sport name. */
export const areaKey = (event: string) => `area.${AREA[event.split("|")[0].toLowerCase()] ?? "court"}`;

/** What one side scored: a number per set, or one total. Empty when the result is only text. */
export function sideScores(match: DrawMatch, side: 0 | 1): string[] {
  const data = match.scoreData;
  if (!match.winner || !data) return [];
  if (data.walkover) return match.winner === (side ? match.b : match.a).id ? ["W/O"] : [];
  if (data.sets) return data.sets.map((set) => String(set[side]));
  if (!data.points) return [];
  const total = data.wickets ? `${data.points[side]}/${data.wickets[side]}` : String(data.points[side]);
  return [data.tiebreak ? `${total} (${data.tiebreak[side]})` : total];
}

export function Scores({ values, winner }: { values: string[]; winner?: boolean }) {
  if (!values.length) return null;
  return (
    <span className={cn("flex shrink-0 gap-1 tabular-nums", winner ? "font-semibold text-foreground" : "text-muted-foreground")}>
      {values.map((value, index) => (
        <span key={index} className="min-w-5 text-center">{value}</span>
      ))}
    </span>
  );
}

const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

function Avatar({ name, winner }: { name?: string; winner?: boolean }) {
  return (
    <span aria-hidden="true" className={cn("grid size-6 shrink-0 place-items-center rounded-full text-[0.65rem] font-semibold", !name ? "border border-dashed" : winner ? "bg-status-ok/15 text-status-ok" : "bg-primary/10 text-primary")}>
      {name ? initials(name) : "?"}
    </span>
  );
}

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

/** What the organizer can do right on a card: change its time, and swap players in round 1. */
export interface BracketEdit {
  event: string;
  /** The draw is public, so a time change needs a reason. */
  requireReason: boolean;
  minDate: string;
  maxDate: string;
  refresh: () => Promise<void>;
  /** Swapping is locked once a match has been played. */
  canSwap: boolean;
  /** The player already picked for a swap. */
  picked: string;
  onPick: (id: string) => void;
}

function Player({ name, known = true, winner, muted, pick, score = [] }: { name: string; score?: string[]; known?: boolean; winner?: boolean; muted?: boolean; pick?: { active: boolean; onClick: () => void } }) {
  const { t } = useEventsT();
  if (pick)
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          pick.onClick();
        }}
        className={cn("flex w-full items-center gap-2 px-3 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50", pick.active && "bg-primary/10 font-semibold ring-1 ring-inset ring-primary")}
      >
        <Avatar name={name} />
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <ArrowLeftRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    );
  return (
    <span className={cn("flex items-center gap-2 px-3 py-2 text-sm", winner && "font-semibold", muted && "text-muted-foreground")}>
      <Avatar name={known ? name : undefined} winner={winner} />
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {winner && <Check className="size-4 shrink-0 text-status-ok" aria-hidden="true" />}
      <Scores values={score} winner={winner} />
    </span>
  );
}

/**
 * The knockout tree, one compact box per match. With `onSelect`, a match with both players can be opened.
 * Narrow screens get a list by round instead of a sideways strip.
 */
export function BracketView({
  bracket,
  names,
  onSelect,
  showHelp = false,
  edit,
}: {
  bracket: JsonRecord;
  names?: Record<string, string>;
  onSelect?: (match: DrawMatch) => void;
  /** Organizer view: explain how to open a match and what the colours mean. */
  showHelp?: boolean;
  /** Organizer edit mode: times and round-1 players can be changed on the cards. */
  edit?: BracketEdit;
}) {
  const { t } = useEventsT();
  const labels = useMatchLabels();
  const matches = drawMatches(bracket, names);
  if (!matches.length) return <Empty title={t("draws.unreadable")} />;
  const rounds = [...new Set(matches.map((match) => match.round))];
  const areaName = t(areaKey(String(bracket.event ?? edit?.event ?? "")));
  // With a single first-round match, swapping would only change which name is on top.
  const canSwap = Boolean(edit?.canSwap) && matches.filter((m) => m.round === 0).length > 1;
  const lineFor = (match: DrawMatch) => {
    const text = labels.when({ ...match, court: "" });
    return match.court ? `${text} · ${areaName} ${match.court}` : text;
  };
  const final = matches.filter((m) => m.round === rounds[rounds.length - 1])[0];
  const champion = final?.winner ? (final.winner === final.a.id ? final.a.name : final.b.name) : "";
  const roundTitle = (round: number) => {
    const real = matches.filter((m) => m.round === round && !m.bye);
    const done = real.filter((m) => m.winner).length;
    return (
      <h3 className="flex items-baseline justify-between gap-2 text-sm font-semibold">
        {labels.round(round, rounds.length)}
        {onSelect && real.length > 0 && <span className="text-xs font-normal tabular-nums text-muted-foreground">{t("draws.roundProgress", { done, total: real.length })}</span>}
      </h3>
    );
  };
  const nameOf = (entry: DrawMatch["a"]) => (entry.id ? entry.name : t("draws.tbd"));

  const renderMatch = (match: DrawMatch) => {
    if (match.bye) {
      const through = match.a.id ? match.a : match.b;
      if (edit && canSwap && match.round === 0 && through.id)
        return (
          <li key={match.match} className={css.slot}>
            <div className="overflow-hidden rounded-lg border border-dashed bg-card">
              <Player name={through.name} pick={{ active: edit.picked === through.id, onClick: () => edit.onPick(through.id) }} />
              <span className="block border-t px-3 py-0.5 text-xs text-muted-foreground">{t("draws.bye")}</span>
            </div>
            <span className={css.upright} />
          </li>
        );
      return (
        <li key={match.match} className={css.slot}>
          <div className="flex items-center gap-2 rounded-lg border border-dashed bg-card px-3 py-2 text-sm text-muted-foreground">
            <Avatar name={through.name} />
            <span className="min-w-0 flex-1 truncate">{through.name}</span>
            <span className="shrink-0 text-xs">{t("draws.bye")}</span>
          </div>
          <span className={css.upright} />
        </li>
      );
    }
    const ready = Boolean(match.a.id && match.b.id);
    const editing = Boolean(edit) && !match.winner;
    const body = (
      <>
        {editing && edit ? (
          <TimeEditor key={`${match.scheduledAt}-${match.court}`} match={match} label={lineFor(match)} areaName={areaName} event={edit.event} requireReason={edit.requireReason} minDate={edit.minDate} maxDate={edit.maxDate} refresh={edit.refresh} />
        ) : (
          <span className="flex items-center gap-1.5 border-b bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
            <Clock aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="min-w-0 flex-1 truncate">{lineFor(match)}</span>
            {/* The numbers sit beside each player; text-only results stay up here. */}
            {match.score && !sideScores(match, 0).length && !sideScores(match, 1).length && <span className="shrink-0 font-medium text-foreground">{match.score}</span>}
          </span>
        )}
        {[match.a, match.b].map((entry, index) => (
          <span key={index} className="block">
            {index === 1 && (
              <span aria-hidden="true" className="flex items-center gap-2 px-3 text-[0.65rem] text-muted-foreground">
                {t("draws.versus")}
                <span className="h-px flex-1 bg-border" />
              </span>
            )}
            <Player
              pick={edit && canSwap && match.round === 0 && entry.id ? { active: edit.picked === entry.id, onClick: () => edit.onPick(entry.id) } : undefined}
              name={nameOf(entry)}
              score={sideScores(match, index === 0 ? 0 : 1)}
              known={Boolean(entry.id)}
              winner={Boolean(match.winner) && match.winner === entry.id}
              muted={!entry.id || (Boolean(match.winner) && match.winner !== entry.id)}
            />
          </span>
        ))}
        {onSelect && (!edit || match.winner) && (
          <span className={cn("flex items-center justify-between gap-2 border-t px-3 py-1 text-xs", match.winner ? "bg-status-ok/10 text-status-ok" : ready ? "bg-muted/50 text-primary" : "text-muted-foreground")}>
            {match.winner ? t("draws.matchPlayed") : ready ? t("draws.enterResult") : t("draws.matchWaiting")}
            {ready && <ChevronRight className="size-3.5" aria-hidden="true" />}
          </span>
        )}
      </>
    );
    const frame = "flex flex-col overflow-hidden rounded-lg border bg-card";
    return (
      <li key={match.match} className={css.slot}>
        {onSelect && (!edit || match.winner) && ready ? (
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
        <span className={css.upright} />
      </li>
    );
  };

  const winnerBox = (
    <div className={cn("flex flex-col items-center gap-1 rounded-lg border px-3 py-3 text-center", champion ? "border-status-ok/40 bg-status-ok/10" : "border-dashed text-muted-foreground")}>
      <Trophy aria-hidden="true" className={cn("size-5", champion && "text-status-ok")} />
      <span className={cn("max-w-full truncate text-sm", champion && "font-semibold")}>{champion || t("draws.tbd")}</span>
    </div>
  );

  return (
    <>
      {showHelp && onSelect && (
        <p className="mb-3 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">{t("draws.bracketHelp")}</p>
      )}
      <div className={css.tree}>
        {rounds.map((round, index) => (
          <section key={round} className={cn(css.column, css.joins, index > 0 && css.fed)}>
            {roundTitle(round)}
            <ol>{matches.filter((match) => match.round === round).map(renderMatch)}</ol>
          </section>
        ))}
        <section className={cn(css.column, css.fed, "!w-48")}>
          <h3 className="text-sm font-semibold">{t("draws.champion")}</h3>
          <ol>
            <li className={css.slot}>{winnerBox}</li>
          </ol>
        </section>
      </div>
      <div className="max-w-sm space-y-5 md:hidden">
        {rounds.map((round) => (
          <section key={round} className="space-y-1">
            {roundTitle(round)}
            <ol className="flex flex-col">
              {matches.filter((match) => match.round === round).map(renderMatch)}
            </ol>
          </section>
        ))}
        {winnerBox}
      </div>
    </>
  );
}
