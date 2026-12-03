"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { CalendarDays, MapPin, Trophy, Users, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { carnivalSWRConfig, getPublicCarnival } from "@/lib/carnival/api";
import { categoryAvailable, categoryFeeText, dateLabel, feeIsPending } from "@/lib/carnival/model";
import { PrizeSummary } from "./prize-summary";
import { Busy, Empty, ErrorPanel, StateBadge } from "./shared";
import { PARTICIPANT_STAGE_LABEL } from "@/lib/carnival/stage-copy";

export function CarnivalLanding() {
  const info = useSWR("carnival-public", getPublicCarnival, carnivalSWRConfig);
  const [selectedSport, setSelectedSport] = useState("");
  if (info.error)
    return <ErrorPanel error={info.error} retry={() => info.mutate()} />;
  if (!info.data) return <Busy />;
  const { event, sports } = info.data;
  // Archived only hides content; nothing is deleted.
  if (event.stage === "archived")
    return (
      <Empty
        title="Jalna Sports Fest 2027 has ended"
        description="Thank you to everyone who took part. See you next season."
      />
    );
  const shown = sports.filter(
    (sport) => !selectedSport || sport.name === selectedSport,
  );
  const open = event.registration?.status === "open";
  const stage = event.stage;
  const afterRegistration = stage === "event_running" || stage === "event_over";
  const stageLabel = stage
    ? PARTICIPANT_STAGE_LABEL[stage]
    : (event.registration?.status ?? "Status unavailable");
  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <CardContent className="space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Trophy className="size-5" />
            </div>
            <div>
              <p className="text-sm font-medium">Jalna First Citizen Forum</p>
              <p className="text-xs text-muted-foreground">
                Sports Fest 2027 · Season 1.0
              </p>
            </div>
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              Let Jalna play.
            </h1>
            <p className="font-medium">{event.title}</p>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {event.overview}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
            <span className="flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-2">
              <CalendarDays className="size-4" />
              {dateLabel(event.dates?.start)}–{dateLabel(event.dates?.end)}
            </span>
            <span className="flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-2">
              <MapPin className="size-4" />
              {[event.venue?.name, event.venue?.city]
                .filter(Boolean)
                .join(", ")}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link
                href={
                  open
                    ? "/sports-fest/register"
                    : afterRegistration
                      ? "/sports-fest/draws"
                      : "#sports"
                }
              >
                {open
                  ? "Register for a sport"
                  : afterRegistration
                    ? "Fixtures & results"
                    : "Explore sports & rules"}
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/sports-fest/my-registrations">
                Track my registration
              </Link>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Registration: {dateLabel(event.registration?.opensAt)}–
            {dateLabel(event.registration?.closesAt)} · IST ·{" "}
            {stageLabel}
          </p>
        </CardContent>
      </Card>
      <section className="grid gap-4 lg:grid-cols-3">
        {[
          {
            icon: Trophy,
            title: `${sports.length} sports. Your next challenge.`,
            description:
              "Choose your category and see its current eligibility, roster requirements, and fee.",
          },
          {
            icon: Users,
            title: "Individual, pair, or team",
            description:
              "Register yourself, your child, or your team using your My Jalna account.",
          },
          {
            icon: ShieldCheck,
            title: "Know where your entry stands",
            description:
              "Track document review, organizer approval, and verified payment separately.",
          },
        ].map((item) => (
          <Card key={item.title}>
            <CardContent className="flex items-start gap-3">
              <span className="rounded-lg bg-muted p-3">
                <item.icon className="size-5" />
              </span>
              <div>
                <h2 className="font-semibold">{item.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
      </section>
      <section id="sports" className="scroll-mt-36 space-y-4">
        <div>
          <p className="text-sm font-medium text-muted-foreground">
            Find your game
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight">
            Sports & categories
          </h2>
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Filter sports">
          <Button
            variant={selectedSport === "" ? "default" : "outline"}
            size="sm"
            onClick={() => setSelectedSport("")}
          >
            All sports
          </Button>
          {sports.map((sport) => (
            <Button
              variant={selectedSport === sport.name ? "default" : "outline"}
              size="sm"
              key={sport.name}
              onClick={() => setSelectedSport(sport.name)}
            >
              {sport.name}
            </Button>
          ))}
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {shown.map((sport) => (
            <Card key={sport.name} className="overflow-hidden">
              <CardHeader>
                <h3 className="font-semibold">{sport.name}</h3>
                <CardDescription>{sport.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="divide-y">
                  {sport.categories
                    .filter((category) => category.enabled)
                    .map((category) => (
                      <div
                        key={category.event}
                        className="flex items-start justify-between gap-3 py-4 first:pt-0 last:pb-0"
                      >
                        <div className="space-y-2">
                          <p className="font-medium">{category.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {category.entryType === "team"
                              ? `${category.rosterMin}${category.rosterMax !== category.rosterMin ? `–${category.rosterMax}` : ""} athletes per team`
                              : category.entryType === "pair"
                                ? "Two athletes per pair"
                                : "Individual entry"}{" "}
                            ·{" "}
                            {categoryFeeText(category)}
                          </p>
                          <PrizeSummary category={category} />
                          {category.maxAge && (
                            <p className="text-xs text-muted-foreground">
                              Under {category.maxAge} on{" "}
                              {dateLabel(category.ageReferenceDate)}
                            </p>
                          )}
                          {category.rulesText && (
                            <p className="max-w-md whitespace-pre-line text-sm text-muted-foreground">
                              {category.rulesText}
                            </p>
                          )}
                          {typeof category.remaining === "number" && (
                            <p className="text-sm text-muted-foreground">
                              {category.remaining} places available
                            </p>
                          )}
                        </div>
                        {categoryAvailable(category) && open ? (
                          <Button size="sm" variant="outline" asChild>
                            <Link
                              href={`/sports-fest/register?event=${encodeURIComponent(category.event)}`}
                            >
                              Register
                            </Link>
                          </Button>
                        ) : feeIsPending(category) ? null : (
                          <StateBadge
                            value={
                              !category.rulesApproved
                                ? "rules_pending"
                                : "unavailable"
                            }
                          />
                        )}
                      </div>
                    ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        {!shown.length && <Empty title="Sports will be announced soon" />}
      </section>
      <section className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Before you register</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-3 pl-5 text-sm leading-relaxed text-muted-foreground">
              {event.generalRules
                ?.filter((rule) => !/mobile app only/i.test(rule))
                .map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
            </ul>
            <p className="mt-5 text-sm text-muted-foreground">
              Review the active consent policy during registration. Category
              rules and availability are checked again when you submit.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Three days of competition</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-5">
              {event.scheduleOutline?.map((day) => (
                <div key={day.date}>
                  <p className="text-sm font-medium">
                    {dateLabel(day.date)} · {day.title}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {day.summary}
                  </p>
                </div>
              ))}
            </div>
            <Button asChild variant="outline" className="mt-6">
              <Link href="/sports-fest/draws">
                View published fixtures & results
              </Link>
            </Button>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
