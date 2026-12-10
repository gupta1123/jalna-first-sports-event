"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { carnivalSWRConfig, getCarnivalMe, getPublicCarnival } from "@/lib/carnival/api";
import { playerName, textValue } from "@/lib/carnival/model";
import { drawMatches, type DrawMatch } from "@/lib/carnival/draws";
import { myFixture, type MyFixture } from "@/lib/carnival/my-fixtures";
import type { CarnivalRegistration, JsonRecord } from "@/lib/carnival/types";
import { cn } from "@/lib/utils";
import { useMatchLabels } from "./draw-bracket";
import { SportArt } from "./home-art";
import { useEventsT } from "./i18n";
import { Busy, Empty, ErrorPanel } from "./shared";
import styles from "./public-fixtures.module.css";

const activeEntry = (entry: CarnivalRegistration) =>
  entry.reviewStatus !== "rejected" &&
  !["withdrawn", "rejected", "cancelled", "expired"].includes(entry.registrationStatus);

/** Entries with a match to play come first, then those waiting, then the finished ones. */
const ORDER: Record<MyFixture["status"], number> = { upcoming: 0, waiting: 1, champion: 2, out: 3, none: 4 };

type Mine = { entry: CarnivalRegistration; fixture: MyFixture };

/** One of the person's entries that is in a draw: the next match, or how it ended. */
function MyMatch({ entry, fixture, onView }: Mine & { onView: () => void }) {
  const { t, eventLabel } = useEventsT();
  const labels = useMatchLabels(true);
  const round = labels.round(fixture.round, fixture.totalRounds);
  const title = entry.name || entry.athletes.map(playerName).join(" & ") || entry.id;
  const headline =
    fixture.status === "upcoming" && fixture.match
      ? labels.when(fixture.match)
      : fixture.status === "champion"
        ? t("public.won")
        : fixture.status === "out"
          ? t("public.out", { round })
          : t("public.waiting", { round });
  return (
    <li>
      <button type="button" onClick={onView} className={styles.mine} data-next={fixture.status === "upcoming" || undefined}>
        <span className={styles.mineMeta}>
          {title}, {eventLabel(entry.event)}
        </span>
        <span className={styles.mineHeadline}>{headline}</span>
        {fixture.status === "upcoming" && (
          <span className="text-sm">
            {round}, {fixture.opponent ? t("public.vs", { name: fixture.opponent }) : t("public.opponentTbd")}
          </span>
        )}
      </button>
    </li>
  );
}

function Side({ entry, match, mine }: { entry: DrawMatch["a"]; match: DrawMatch; mine: Set<string> }) {
  const { t } = useEventsT();
  const won = Boolean(match.winner) && match.winner === entry.id;
  return (
    <p className={styles.side} data-won={won || undefined} data-lost={(Boolean(match.winner) && !won) || !entry.id || undefined}>
      <span className="min-w-0 truncate">{entry.id ? entry.name : t("draws.tbd")}</span>
      {entry.id && mine.has(entry.id) && <span className={styles.you}>{t("public.you")}</span>}
      {won && <span className={styles.wonTag}>{t("public.winner")}</span>}
    </p>
  );
}

function Match({ match, mine }: { match: DrawMatch; mine: Set<string> }) {
  const { t } = useEventsT();
  const labels = useMatchLabels(true);
  const yours = mine.has(match.a.id) || mine.has(match.b.id);
  if (match.bye) {
    const through = match.a.id ? match.a : match.b;
    return (
      <li className={styles.bye} data-yours={yours || undefined}>
        <span className="min-w-0 truncate font-medium">{through.name}</span>
        <span className="shrink-0 text-muted-foreground">{t("public.through")}</span>
      </li>
    );
  }
  return (
    <li className={styles.match} data-yours={yours || undefined}>
      <p className={styles.when}>
        <span>{labels.when(match)}</span>
        {match.score && <span className={styles.score}>{match.score}</span>}
      </p>
      <Side entry={match.a} match={match} mine={mine} />
      <Side entry={match.b} match={match} mine={mine} />
    </li>
  );
}

/** The knockout, round by round, ending at the champion's place. */
function Board({ draw, mine }: { draw: JsonRecord; mine: Set<string> }) {
  const { t, eventLabel } = useEventsT();
  const labels = useMatchLabels(true);
  const matches = drawMatches(draw);
  if (!matches.length) return <Empty title={t("draws.unreadable")} />;
  const rounds = [...new Set(matches.map((match) => match.round))];
  const real = matches.filter((match) => !match.bye);
  const final = matches.find((match) => match.round === rounds.length - 1 && !match.bye);
  const champion = final?.winner ? [final.a, final.b].find((side) => side.id === final.winner) : undefined;
  return (
    <section className={styles.board} aria-labelledby="fixture-board">
      <header className={styles.boardHead}>
        <h2 id="fixture-board" className="font-semibold">{eventLabel(textValue(draw.event))}</h2>
        <p className="text-sm text-muted-foreground">{t("draws.progress", { played: real.filter((match) => match.winner).length, total: real.length })}</p>
      </header>
      <div className={styles.rounds}>
        {rounds.map((round) => (
          <div key={round} className={styles.round}>
            <h3 className={styles.roundName}>{labels.round(round, rounds.length)}</h3>
            <ol className={styles.matches}>
              {matches.filter((match) => match.round === round).map((match) => <Match key={match.match} match={match} mine={mine} />)}
            </ol>
          </div>
        ))}
        <div className={styles.round}>
          <h3 className={styles.roundName}>{t("public.champion")}</h3>
          <div className={styles.matches}>
            <div className={styles.champion} data-decided={champion ? true : undefined}>
              <Trophy />
              <p className="min-w-0 truncate font-semibold">{champion ? champion.name : t("draws.tbd")}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Trophy() {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path data-fill d="M15 8h18v10a9 9 0 01-18 0z" />
      <path d="M15 11H8c0 7 3 10 8 10M33 11h7c0 7-3 10-8 10M24 27v8M17 40h14M19 40l1-5h8l1 5" />
    </svg>
  );
}

export function PublicDraws({ preview = false }: { preview?: boolean }) {
  const info = useSWR("carnival-public", getPublicCarnival, carnivalSWRConfig);
  const me = useSWR("carnival-me", getCarnivalMe, carnivalSWRConfig);
  const [event, setEvent] = useState("");
  const boardAnchor = useRef<HTMLDivElement>(null);
  const { t, content } = useEventsT();
  if (info.error) return <ErrorPanel error={info.error} retry={() => info.mutate()} />;
  if (!info.data) return <Busy />;
  // The public endpoint supplies published draws only. Never load organizer data here.
  const draws = info.data.draws ?? [];
  const entries = (me.data?.registrations ?? []).filter(activeEntry);
  const placed: Mine[] = entries
    .map((entry) => {
      const draw = draws.find((item) => textValue(item.event) === entry.event);
      return { entry, fixture: myFixture(draw ? drawMatches(draw) : [], new Set([entry.id])) };
    })
    .filter((item) => item.fixture.status !== "none")
    .sort((a, b) => ORDER[a.fixture.status] - ORDER[b.fixture.status]);
  const unplaced = entries.length - placed.length;
  // Opens on a draw the person is in, then on the first draw.
  const selected =
    draws.find((draw) => draw.event === event) ??
    draws.find((draw) => draw.event === placed[0]?.entry.event) ??
    draws[0];
  const selectedEvent = textValue(selected?.event);
  const [selectedSport] = selectedEvent.split("|");
  const sports = [...new Set(draws.map((draw) => textValue(draw.event).split("|")[0]))];
  const categories = draws.map((draw) => textValue(draw.event)).filter((name) => name.split("|")[0] === selectedSport);
  const mineHere = new Set(entries.filter((entry) => entry.event === selectedEvent).map((entry) => entry.id));
  const show = (name: string) => {
    setEvent(name);
    requestAnimationFrame(() => boardAnchor.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className="text-xl font-bold tracking-tight">{t("public.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("public.ist")}</p>
      </header>

      {preview && (
        <p className={styles.note}>
          <span>{t("public.preview")}</span>
          <Link href="/events/draws?tab=scores" className="font-medium underline underline-offset-4">{t("public.enterResults")}</Link>
        </p>
      )}

      {entries.length > 0 && (
        <section className="space-y-2" aria-labelledby="my-fixtures">
          <h2 id="my-fixtures" className="text-sm font-semibold">{t("public.yours")}</h2>
          {placed.length > 0 && (
            <ul className={styles.mineList}>
              {placed.map((item) => <MyMatch key={item.entry.id} {...item} onView={() => show(item.entry.event)} />)}
            </ul>
          )}
          {unplaced > 0 && (
            <p className="text-sm text-muted-foreground">
              {t("public.unplaced", { count: unplaced })}{" "}
              <Link href="/sports-fest/my-registrations" className="underline underline-offset-4">{t("public.myRegistrations")}</Link>
            </p>
          )}
        </section>
      )}

      {selected ? (
        <div ref={boardAnchor} className="scroll-mt-20 space-y-3">
          {sports.length > 1 && (
            <div className={styles.sports} role="group" aria-label={t("public.pickSport")}>
              {sports.map((sport) => (
                <button
                  key={sport}
                  type="button"
                  aria-pressed={sport === selectedSport}
                  className={styles.sport}
                  onClick={() => setEvent(textValue(draws.find((draw) => textValue(draw.event).split("|")[0] === sport)?.event))}
                >
                  <SportArt icon={info.data?.sports.find((item) => item.name === sport)?.icon} />
                  {content(sport)}
                </button>
              ))}
            </div>
          )}
          {categories.length > 1 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("common.category")}>
              {categories.map((name) => (
                <button key={name} type="button" aria-pressed={name === selectedEvent} className={cn(styles.sport, styles.category)} onClick={() => setEvent(name)}>
                  {content(name.split("|")[1] ?? name)}
                </button>
              ))}
            </div>
          )}
          <Board draw={selected} mine={mineHere} />
        </div>
      ) : (
        <Empty title={t("public.none")} description={t("public.noneHint")} />
      )}
    </div>
  );
}
