"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, Check, EyeOff, Pencil, Printer, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { istDay, scoreItems, type ScoreItem } from "@/lib/carnival/flow";
import { playerName } from "@/lib/carnival/model";
import { organizerHref } from "@/lib/carnival/registration-navigation";
import { cn } from "@/lib/utils";
import { useCarnivalAdmin } from "./admin-context";
import { areaKey, Scores, sideScores, useMatchLabels } from "./draw-bracket";
import { SportArt } from "./home-art";
import { useEventsT } from "./i18n";
import { TimeEditor } from "./match-time-editor";
import { NativeSelect } from "./shared";
import css from "./schedule.module.css";

const sportOf = (event: string) => event.split("|")[0];
const columnOf = (item: ScoreItem) => `${sportOf(item.event)}|${item.match.court}`;

/** The event's dates plus any other day that has a match, in order. */
function dayList(from: string, to: string, used: string[]): string[] {
  const start = Date.parse(from.slice(0, 10));
  const count = Math.round((Date.parse(to.slice(0, 10)) - start) / 86_400_000) + 1;
  const own = count >= 1 && count <= 21 ? Array.from({ length: count }, (_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10)) : [];
  return [...new Set([...own, ...used])].sort();
}

export function ScheduleView({ names }: { names: Record<string, string> }) {
  const { workspace, publicData, refresh } = useCarnivalAdmin();
  const { t, eventLabel, content, locale } = useEventsT();
  const labels = useMatchLabels();
  const [category, setCategory] = useState("");
  const [chosen, setChosen] = useState("");

  const all = scoreItems(workspace.brackets, names).filter((item) => !category || item.event === category);
  const dayOf = (item: ScoreItem) => (Number.isNaN(item.at) ? "" : istDay(item.at));
  const days = dayList(publicData.event.dates?.start ?? "", publicData.event.dates?.end ?? "", all.map(dayOf).filter(Boolean));
  const today = istDay(Date.now());
  const day = days.includes(chosen) ? chosen : days.includes(today) ? today : (days.find((d) => all.some((item) => dayOf(item) === d)) ?? days[0] ?? "");
  const items = all.filter((item) => dayOf(item) === day).sort((a, b) => a.at - b.at);
  const untimed = all.filter((item) => !dayOf(item) && !item.match.winner);

  const clock = (at: number) => new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).format(at);
  const dateText = (value: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options }).format(Date.parse(value));
  const published = (event: string) => workspace.brackets.find((b) => b.event === event)?.published === true;
  const iconOf = (sport: string) => workspace.catalog?.find((s) => s.name === sport)?.icon || publicData.sports.find((s) => s.name === sport)?.icon;
  const areaName = (event: string) => t(areaKey(event));
  const place = (item: ScoreItem) => (item.match.court ? `${areaName(item.event)} ${item.match.court}` : "—");
  const who = (item: ScoreItem) => [item.match.a, item.match.b].map((e) => (e.id ? e.name : t("draws.tbd"))).join(` ${t("fl.vs")} `);
  const round = (item: ScoreItem) => labels.round(item.match.round, new Set(item.all.map((m) => m.round)).size);
  const categoryName = (event: string) => content(event.split("|")[1] ?? "");
  const keyOf = (item: ScoreItem) => `${item.event}-${item.match.round}-${item.match.match}`;

  // Clashes: matches that start together on one playing area, or that share a player.
  const people = (entryId: string) => workspace.registrations.find((r) => r.id === entryId)?.athletes.map((a) => ({ key: `${playerName(a).toLowerCase()}|${a.dob.slice(0, 10)}`, name: playerName(a) })) ?? [];
  const warnings: string[] = [];
  const clashing = new Set<string>();
  items.forEach((first, i) =>
    items.slice(i + 1).forEach((second) => {
      if (first.at !== second.at) return;
      const flag = (text: string) => {
        if (!warnings.includes(text)) warnings.push(text);
        clashing.add(keyOf(first)).add(keyOf(second));
      };
      if (first.match.court && columnOf(first) === columnOf(second))
        flag(t("sched.clashArea", { area: `${content(sportOf(first.event))} ${place(first)}`, time: clock(first.at) }));
      const mine = new Set([first.match.a.id, first.match.b.id].filter(Boolean).flatMap(people).map((p) => p.key));
      [second.match.a.id, second.match.b.id].filter(Boolean).flatMap(people).forEach((p) => {
        if (mine.has(p.key)) flag(t("sched.clashPlayer", { name: p.name, time: clock(first.at) }));
      });
    }),
  );

  // One column per playing area of each sport on this day, so an unused table shows as free.
  const sports = [...new Set(items.map((item) => sportOf(item.event)))];
  const columns = sports.flatMap((sport) => {
    const own = items.filter((item) => sportOf(item.event) === sport);
    const areas = Number(workspace.catalog?.find((s) => s.name === sport)?.defaults?.playingAreas) || 1;
    const count = Math.max(areas, ...own.map((item) => Number(item.match.court) || 0));
    const list = Array.from({ length: count }, (_, i) => ({ key: `${sport}|${i + 1}`, sport, title: `${areaName(sport)} ${i + 1}` }));
    return own.some((item) => !item.match.court) ? [...list, { key: `${sport}|`, sport, title: "—" }] : list;
  });
  const times = [...new Set(items.map((item) => item.at))];

  const block = (item: ScoreItem, showPlace = false) => {
    const { match } = item;
    const open = published(item.event);
    const body = (
      <>
        <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-md bg-muted [&_svg]:size-4">
          <SportArt icon={iconOf(sportOf(item.event))} />
        </span>
        <span className="min-w-0 flex-1">
          {match.winner ? (
            // A played match reads as a result: one line per side, the winner in bold.
            [match.a, match.b].map((side, index) => (
              <span key={index} className={cn("flex items-center gap-1.5 text-sm", side.id === match.winner ? "font-semibold" : "text-muted-foreground")}>
                <span className="min-w-0 flex-1 truncate">{side.name}</span>
                {side.id === match.winner && <Check aria-label={t("dr.won")} className="size-3.5 shrink-0 text-status-ok" />}
                <Scores values={sideScores(match, index === 0 ? 0 : 1)} winner={side.id === match.winner} />
              </span>
            ))
          ) : (
            <span className="block truncate text-sm font-medium">{who(item)}</span>
          )}
          <span className="block truncate text-xs text-muted-foreground">
            {[showPlace && place(item), categoryName(item.event), round(item)].filter(Boolean).join(" · ")}
          </span>
          {match.winner && match.score && !sideScores(match, 0).length && !sideScores(match, 1).length && (
            <span className="block truncate text-xs text-muted-foreground">{match.score}</span>
          )}
          {!match.winner && !open && (
            <span className="flex items-center gap-1 text-xs text-status-warn">
              <EyeOff aria-hidden="true" className="size-3" />
              {t("sched.notPublic")}
            </span>
          )}
        </span>
      </>
    );
    const frame = cn("flex w-full items-start gap-2 rounded-lg border bg-card p-2 text-left outline-none transition-colors hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50", clashing.has(keyOf(item)) && "border-status-warn bg-status-warn/10");
    const draw = organizerHref("draws", { category: item.event });
    if (match.winner)
      return (
        <Link key={keyOf(item)} href={draw} className={frame}>
          {body}
        </Link>
      );
    return (
      <TimeEditor
        key={`${keyOf(item)}-${match.scheduledAt}-${match.court}`}
        match={match}
        event={item.event}
        areaName={areaName(item.event)}
        label={who(item)}
        requireReason={open}
        minDate={publicData.event.dates?.start ?? ""}
        maxDate={publicData.event.dates?.end ?? ""}
        refresh={refresh}
        drawHref={draw}
        trigger={
          <button type="button" className={frame}>
            {body}
            <Pencil aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          </button>
        }
      />
    );
  };

  // Print and share carry only what players are allowed to see.
  const shareable = items.filter((item) => published(item.event));
  const title = `${content(publicData.event.title)} · ${day ? dateText(day, { weekday: "long", day: "numeric", month: "long" }) : ""}`;
  const line = (item: ScoreItem) => `${clock(item.at)} · ${content(sportOf(item.event))} ${place(item)} · ${who(item)} (${categoryName(item.event)}, ${round(item)})${item.match.score ? ` ${item.match.score}` : ""}`;
  const share = async () => {
    const text = [title, ...shareable.map(line)].join("\n");
    if (navigator.share) await navigator.share({ text }).catch(() => undefined);
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t("dm.date")} className="flex max-w-full gap-1 overflow-x-auto p-0.5">
          {days.map((value) => {
            const count = all.filter((item) => dayOf(item) === value).length;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={value === day}
                onClick={() => setChosen(value)}
                className={cn("flex w-16 shrink-0 flex-col items-center rounded-lg border py-1 leading-tight outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", value === day ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted", count === 0 && value !== day && "border-dashed text-muted-foreground")}
              >
                <span className="text-[0.65rem]">{value === today ? t("fl.sched.today") : dateText(value, { weekday: "short" })}</span>
                <span className="text-sm font-semibold">{dateText(value, { day: "numeric", month: "short" })}</span>
                <span className="text-[0.65rem] tabular-nums opacity-80">{t("sched.matches", { count })}</span>
              </button>
            );
          })}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <NativeSelect label={t("common.category")} value={category} onChange={setCategory} className="w-auto min-w-44">
            <option value="">{t("fl.allCategories")}</option>
            {workspace.brackets.map((b) => (
              <option key={String(b.event)} value={String(b.event)}>
                {eventLabel(String(b.event))}
              </option>
            ))}
          </NativeSelect>
          <Button variant="outline" size="icon" disabled={!shareable.length} aria-label={t("sched.print")} title={t("sched.print")} onClick={() => window.print()}>
            <Printer className="size-4" />
          </Button>
          <Button variant="outline" size="icon" disabled={!shareable.length} aria-label={t("sched.share")} title={t("sched.share")} onClick={() => void share()}>
            <Share2 className="size-4" />
          </Button>
        </div>
      </div>

      {warnings.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-status-warn/30 bg-status-warn/10 px-3 py-2 text-sm text-status-warn">
          {warnings.map((warning) => (
            <li key={warning} className="flex items-start gap-2">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {warning}
            </li>
          ))}
        </ul>
      )}

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">{t("sched.noneDay")}</p>
      ) : (
        <>
          <div className={css.frame}>
            <div className={css.grid} style={{ gridTemplateColumns: `5rem repeat(${columns.length}, 16rem)` }}>
              <div className={css.head} />
              {columns.map((column) => (
                <div key={column.key} className={css.head}>
                  <span className="block font-semibold">{column.title}</span>
                  <span className="text-muted-foreground">{content(column.sport)}</span>
                </div>
              ))}
              {times.map((at) => (
                <div key={at} className="contents">
                  <div className={css.time}>{clock(at)}</div>
                  {columns.map((column) => {
                    const here = items.filter((item) => item.at === at && columnOf(item) === column.key);
                    return (
                      <div key={column.key} className={css.cell}>
                        {here.length ? here.map((item) => block(item)) : <span className={css.free}>{t("sched.free")}</span>}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className={cn(css.list, "space-y-3")}>
            {times.map((at) => (
              <section key={at} className="space-y-1.5">
                <h3 className="text-sm font-semibold tabular-nums">{clock(at)}</h3>
                {items.filter((item) => item.at === at).map((item) => block(item, true))}
              </section>
            ))}
          </div>
        </>
      )}

      {untimed.length > 0 && (
        <section className="space-y-1.5">
          <h3 className="text-sm font-semibold">
            {t("draws.noTime")} <span className="ml-1 font-normal text-muted-foreground">{untimed.length}</span>
          </h3>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{untimed.map((item) => block(item))}</div>
        </section>
      )}

      <div className={css.sheet}>
        <h1 style={{ fontSize: "16pt", fontWeight: 700, marginBottom: 12 }}>{title}</h1>
        <table>
          <tbody>
            {shareable.map((item) => (
              <tr key={keyOf(item)}>
                <td>{clock(item.at)}</td>
                <td>{content(sportOf(item.event))} {place(item)}</td>
                <td>{who(item)}{item.match.score ? ` (${item.match.score})` : ""}</td>
                <td>{categoryName(item.event)}, {round(item)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
