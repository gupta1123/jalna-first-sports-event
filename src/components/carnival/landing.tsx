"use client";

import { Fragment, useState, type ReactNode } from "react";
import Link from "next/link";
import useSWR from "swr";
import { ArrowRight, CalendarDays, MapPin, Swords, Trophy, Users, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { carnivalSWRConfig, getPublicCarnival } from "@/lib/carnival/api";
import { awardNote, categoryAvailable, categoryFeeText, dateLabel, feeIsPending, money, prizeRows } from "@/lib/carnival/model";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PrizeSummary } from "./prize-summary";
import { Busy, Empty, ErrorPanel, StateBadge } from "./shared";
import type { CategoryRule, PublicCarnival } from "@/lib/carnival/types";
import { sportIcon } from "./event-insights";
import { PARTICIPANT_STAGE_LABEL } from "@/lib/carnival/stage-copy";

/** Loads the public event once (SWR-cached) and shows shared loading, error and archived states. */
function WithPublicEvent({
  children,
}: {
  children: (data: PublicCarnival) => ReactNode;
}) {
  const info = useSWR("carnival-public", getPublicCarnival, carnivalSWRConfig);
  if (info.error)
    return <ErrorPanel error={info.error} retry={() => info.mutate()} />;
  if (!info.data) return <Busy />;
  // Archived only hides content; nothing is deleted.
  if (info.data.event.stage === "archived")
    return (
      <Empty
        title="Jalna Sports Fest 2027 has ended"
        description="Thank you to everyone who took part. See you next season."
      />
    );
  return <>{children(info.data)}</>;
}

function PageHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description?: string }) {
  return (
    <div>
      <p className="text-sm font-medium text-muted-foreground">{eyebrow}</p>
      <h1 className="mt-1 text-xl font-semibold tracking-tight">{title}</h1>
      {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
    </div>
  );
}

export function CarnivalLanding() {
  return <WithPublicEvent>{(data) => <Overview data={data} />}</WithPublicEvent>;
}

function Overview({ data }: { data: PublicCarnival }) {
  const { event, sports } = data;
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
                      : "/sports-fest/sports"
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
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full border px-2.5 py-0.5 text-xs font-medium">
              {stageLabel}
            </span>
            <span className="text-muted-foreground">
              Registration is from {dateLabel(event.registration?.opensAt)} to{" "}
              {dateLabel(event.registration?.closesAt)} (IST).
            </span>
          </p>
        </CardContent>
      </Card>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">How it works</h2>
        <div className="grid gap-4 lg:grid-cols-3">
        {[
          {
            icon: Trophy,
            title: "1. Pick a sport",
            description: `Choose from ${sports.length} sports. Each category shows who can play, team size and the fee.`,
          },
          {
            icon: Users,
            title: "2. Add the athletes",
            description:
              "Register yourself, your child or your team with your My Jalna account. Upload a photo and age proof for each athlete.",
          },
          {
            icon: ShieldCheck,
            title: "3. Pay and track",
            description:
              "Pay the fee online. Under My registrations you can see document checks, approval and payment.",
          },
        ].map((item) => (
          <Card key={item.title}>
            <CardContent className="flex items-start gap-3">
              <span className="rounded-lg bg-muted p-3">
                <item.icon className="size-5" />
              </span>
              <div>
                <h3 className="font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { href: "/sports-fest/sports", icon: Trophy, title: "Sports & categories", description: "Who can play, team size, fees and prizes." },
          { href: "/sports-fest/rules", icon: ShieldCheck, title: "Rules", description: "What to know before you register." },
          { href: "/sports-fest/schedule", icon: CalendarDays, title: "Schedule", description: "The competition days at a glance." },
          { href: "/sports-fest/draws", icon: Swords, title: "Fixtures & results", description: "Published draws and match results." },
        ].map((item) => (
          <Link key={item.href} href={item.href} className="group rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
            <Card className="h-full transition-colors group-hover:border-primary/40">
              <CardContent className="space-y-2">
                <item.icon className="size-5 text-primary" />
                <p className="flex items-center gap-1 font-semibold">
                  {item.title}
                  <ArrowRight className="size-4 opacity-0 transition-opacity group-hover:opacity-100" />
                </p>
                <p className="text-sm text-muted-foreground">{item.description}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>
    </div>
  );
}

export function SportsCatalog() {
  return <WithPublicEvent>{(data) => <Sports data={data} />}</WithPublicEvent>;
}

function Sports({ data }: { data: PublicCarnival }) {
  const { event, sports } = data;
  const [selectedSport, setSelectedSport] = useState("");
  const shown = sports.filter(
    (sport) => !selectedSport || sport.name === selectedSport,
  );
  const open = event.registration?.status === "open";
  return (
      <section className="space-y-4">
        <PageHeading
          eyebrow="Find your game"
          title="Sports & categories"
          description="Every category at a glance. Pick a sport to see its categories as cards."
        />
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
        {!selectedSport && shown.length > 0 && (
          <SportsTable sports={shown} open={open} onPickSport={setSelectedSport} />
        )}
        <div className="space-y-6">
          {selectedSport !== "" && shown.map((sport) => {
            const categories = sport.categories.filter((category) => category.enabled);
            const Icon = sportIcon(sport.icon);
            return (
              <Card key={sport.name} className="gap-0 overflow-hidden py-0">
                <CardHeader className="flex flex-row items-center gap-3 border-b bg-muted/30 py-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold">{sport.name}</h2>
                    {sport.description && (
                      <CardDescription>{sport.description}</CardDescription>
                    )}
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {categories.length} {categories.length === 1 ? "category" : "categories"}
                  </span>
                </CardHeader>
                <CardContent className="grid gap-4 py-4 sm:grid-cols-2 xl:grid-cols-3">
                  {categories.map((category) => (
                    <CategoryTile key={category.event} category={category} open={open} />
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
        {!shown.length && <Empty title="Sports will be announced soon" />}
      </section>
  );
}

const entryText = (category: CategoryRule) =>
  category.entryType === "team"
    ? `Team of ${category.rosterMin}${category.rosterMax !== category.rosterMin ? `–${category.rosterMax}` : ""}`
    : category.entryType === "pair"
      ? "Pair (2 athletes)"
      : "Individual";

const feeText = (category: CategoryRule) =>
  feeIsPending(category) ? "To be announced" : categoryFeeText(category);

const registerHref = (category: CategoryRule) =>
  `/sports-fest/register?event=${encodeURIComponent(category.event)}`;

function CategoryStatus({ category, canRegister }: { category: CategoryRule; canRegister: boolean }) {
  if (canRegister)
    return (
      <span className="shrink-0 rounded-full border border-status-ok/30 bg-status-ok/10 px-2 py-0.5 text-xs text-status-ok">
        Open
      </span>
    );
  if (feeIsPending(category))
    return (
      <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
        Opens soon
      </span>
    );
  return <StateBadge value={!category.rulesApproved ? "rules_pending" : "unavailable"} />;
}

/** Every category of every sport in one table, grouped by sport. */
function SportsTable({
  sports,
  open,
  onPickSport,
}: {
  sports: PublicCarnival["sports"];
  open: boolean;
  onPickSport: (name: string) => void;
}) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <Table>
        <TableHeader className="bg-muted/40">
          <TableRow>
            <TableHead className="pl-4">Category</TableHead>
            <TableHead>Entry</TableHead>
            <TableHead>Fee</TableHead>
            <TableHead>Age</TableHead>
            <TableHead>Prizes</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Action</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sports.map((sport) => {
            const categories = sport.categories.filter((category) => category.enabled);
            const Icon = sportIcon(sport.icon);
            return (
              <Fragment key={sport.name}>
                <TableRow className="bg-muted/20 hover:bg-muted/20">
                  <TableCell colSpan={7} className="pl-4">
                    <button
                      type="button"
                      onClick={() => onPickSport(sport.name)}
                      className="flex items-center gap-2 rounded-md text-left font-semibold outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      title={`Show only ${sport.name}`}
                    >
                      <Icon className="size-4 text-primary" />
                      {sport.name}
                      <span className="text-xs font-normal text-muted-foreground">
                        · {categories.length} {categories.length === 1 ? "category" : "categories"}
                      </span>
                    </button>
                  </TableCell>
                </TableRow>
                {categories.map((category) => {
                  const canRegister = categoryAvailable(category) && open;
                  const prizes = prizeRows(category);
                  return (
                    <TableRow key={category.event}>
                      <TableCell className="pl-4 align-top whitespace-normal">
                        <p className="font-medium">{category.name}</p>
                        {typeof category.remaining === "number" && (
                          <p className="text-xs text-muted-foreground">
                            {category.remaining} places available
                          </p>
                        )}
                        {category.rulesText && (
                          <details className="mt-1 max-w-xs text-xs text-muted-foreground">
                            <summary className="cursor-pointer select-none">Rules</summary>
                            <p className="mt-1 whitespace-pre-line">{category.rulesText}</p>
                          </details>
                        )}
                      </TableCell>
                      <TableCell className="align-top">{entryText(category)}</TableCell>
                      <TableCell className="align-top">{feeText(category)}</TableCell>
                      <TableCell className="align-top">
                        {category.maxAge ? (
                          <>
                            Under {category.maxAge}
                            <span className="block text-xs text-muted-foreground">
                              on {dateLabel(category.ageReferenceDate)}
                            </span>
                          </>
                        ) : (
                          <span className="text-muted-foreground">Any age</span>
                        )}
                      </TableCell>
                      <TableCell className="align-top">
                        {prizes.length ? (
                          <>
                            {prizes.map((row) => (
                              <span key={row.place} className="block">
                                <span className="text-muted-foreground">{row.place}</span>{" "}
                                <span className="font-medium">{money(row.amount)}</span>
                              </span>
                            ))}
                            <span className="block text-xs text-muted-foreground">
                              {awardNote(category.entryType)}
                            </span>
                          </>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="align-top">
                        <CategoryStatus category={category} canRegister={canRegister} />
                      </TableCell>
                      <TableCell className="pr-4 text-right align-top">
                        {canRegister && (
                          <Button size="sm" asChild>
                            <Link href={registerHref(category)}>Register</Link>
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

/** One category: name and status on top, labelled facts, and the action at the bottom. */
function CategoryTile({ category, open }: { category: CategoryRule; open: boolean }) {
  const entry = entryText(category);
  const fee = feeText(category);
  const canRegister = categoryAvailable(category) && open;
  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-background/40 p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-medium leading-tight">{category.name}</h3>
        <CategoryStatus category={category} canRegister={canRegister} />
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-muted-foreground">Entry</dt>
        <dd>{entry}</dd>
        <dt className="text-muted-foreground">Fee</dt>
        <dd>{fee}</dd>
        {category.maxAge && (
          <>
            <dt className="text-muted-foreground">Age</dt>
            <dd>
              Under {category.maxAge} on {dateLabel(category.ageReferenceDate)}
            </dd>
          </>
        )}
        {typeof category.remaining === "number" && (
          <>
            <dt className="text-muted-foreground">Places</dt>
            <dd>{category.remaining} available</dd>
          </>
        )}
      </dl>
      <PrizeSummary category={category} />
      {category.rulesText && (
        <p className="whitespace-pre-line text-sm text-muted-foreground">{category.rulesText}</p>
      )}
      {canRegister && (
        <Button size="sm" className="mt-auto w-full" asChild>
          <Link href={registerHref(category)}>
            Register
          </Link>
        </Button>
      )}
    </div>
  );
}

export function EventRules() {
  return (
    <WithPublicEvent>
      {({ event }) => (
        <div className="space-y-6">
          <PageHeading
            eyebrow="Before you register"
            title="Rules"
            description="Each category also has its own rules, listed under Sports & categories."
          />
        <Card>
          <CardHeader>
            <CardTitle>General rules</CardTitle>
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
        </div>
      )}
    </WithPublicEvent>
  );
}

export function EventSchedule() {
  return (
    <WithPublicEvent>
      {({ event }) => (
        <div className="space-y-6">
          <PageHeading
            eyebrow={`${dateLabel(event.dates?.start)} – ${dateLabel(event.dates?.end)}`}
            title="Schedule"
            description={[event.venue?.name, event.venue?.city].filter(Boolean).join(", ")}
          />
        <Card>
          <CardHeader>
            <CardTitle>Competition days</CardTitle>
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
          {!event.scheduleOutline?.length && <Empty title="The schedule will be announced soon" />}
        </div>
      )}
    </WithPublicEvent>
  );
}
