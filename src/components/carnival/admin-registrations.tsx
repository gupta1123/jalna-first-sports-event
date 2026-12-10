"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Download,
  IndianRupee,
  ListFilter,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { makeCsv, playerName, paymentOf } from "@/lib/carnival/model";
import { reviewQueue } from "@/lib/carnival/flow";
import { organizerHref, queryPage, queryText, registrationReviewHref, reviewQueueHref, type PageQuery } from "@/lib/carnival/registration-navigation";
import type { CarnivalRegistration } from "@/lib/carnival/types";
import { cn } from "@/lib/utils";
import { useCarnivalAdmin } from "./admin-context";
import {
  matchesQuick,
  pendingDocuments,
  QUICK_FILTERS,
  relativeTime,
  sportIcon,
  sportTone,
  stageMeta,
  stageOf,
  useNow,
  type Quick,
} from "./event-insights";
import { downloadCsv, Empty, NativeSelect } from "./shared";
import { useEventsT } from "./i18n";
import { useFitRows } from "./use-fit-rows";

const entryTitle = (r: CarnivalRegistration) =>
  r.name || r.athletes.map(playerName).join(" & ") || r.id;
export function AdminRegistrations({ query }: { query: PageQuery }) {
  const initialQuick = QUICK_FILTERS.find((item) => item === queryText(query, "show")) ?? "";
  const { workspace, publicData } = useCarnivalAdmin();
  const router = useRouter();
  const now = useNow(60_000);
  const { t, status, money, date, locale, content, eventLabel } =
    useEventsT();
  const ago = (value: string) =>
    relativeTime(value, now, locale, t("time.justNow"));
  const [quick, setQuick] = useState<Quick | "">(initialQuick);
  const [search, setSearch] = useState(queryText(query, "search"));
  const [sport, setSport] = useState(queryText(query, "sport"));
  const [category, setCategory] = useState(queryText(query, "category"));
  const [review, setReview] = useState(queryText(query, "review"));
  const [payment, setPayment] = useState(queryText(query, "payment"));
  const [entryStatus, setEntryStatus] = useState(queryText(query, "entry"));
  const [eligibility, setEligibility] = useState(queryText(query, "eligibility"));
  const [showMore, setShowMore] = useState(false);
  const [page, setPage] = useState(queryPage(query));
  const drawCategory = queryText(query, "drawCategory");
  // As many entries as the screen holds: table rows on a wide screen, cards on a phone.
  const pageSize = useFitRows({ row: 61, other: 250, phoneRow: 104, phoneOther: 270 }) || 10;

  const registrations = workspace.registrations;
  const sports = publicData.sports;
  const categories = sports.flatMap((item) => item.categories);

  /* ---------------- Filtering ---------------- */
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return registrations
      .filter(
        (entry) =>
          matchesQuick(entry, quick) &&
          (!query ||
            [
              entry.id,
              entry.name,
              entry.contactName,
              entry.contactMobile,
              entry.contactEmail,
              ...entry.athletes.map(playerName),
            ]
              .join(" ")
              .toLowerCase()
              .includes(query)) &&
          (!sport || entry.event.split("|")[0] === sport) &&
          (!category || entry.event === category) &&
          (!review || entry.reviewStatus === review) &&
          (!payment || entry.paymentStatus === payment) &&
          (!entryStatus || entry.registrationStatus === entryStatus) &&
          (!eligibility || entry.eligibilityStatus === eligibility),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [
    registrations,
    quick,
    search,
    sport,
    category,
    review,
    payment,
    entryStatus,
    eligibility,
  ]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const originHref = organizerHref("registrations", {
    drawCategory,
    sport,
    category,
    show: quick,
    search,
    review,
    payment,
    entry: entryStatus,
    eligibility,
    page: currentPage > 1 ? String(currentPage) : "",
  });
  const entryHref = (id: string) => registrationReviewHref(id, originHref);

  const withReset =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value);
      setPage(1);
    };
  const advanced = [
    {
      key: "review",
      label: t("filter.review"),
      value: review,
      setter: setReview,
      values: registrations.map((r) => r.reviewStatus),
    },
    {
      key: "payment",
      label: t("filter.payment"),
      value: payment,
      setter: setPayment,
      values: registrations.map((r) => r.paymentStatus),
    },
    {
      key: "entry",
      label: t("filter.entry"),
      value: entryStatus,
      setter: setEntryStatus,
      values: registrations.map((r) => r.registrationStatus),
    },
    {
      key: "eligibility",
      label: t("filter.eligibility"),
      value: eligibility,
      setter: setEligibility,
      values: registrations.map((r) => r.eligibilityStatus),
    },
  ];
  const activeChips: Array<{ label: string; clear: () => void }> = [
    ...(quick
      ? [{ label: t(`overview.${quick}`), clear: () => withReset(setQuick)("") }]
      : []),
    ...(sport
      ? [
          {
            label: content(sport),
            clear: () => {
              setSport("");
              setCategory("");
              setPage(1);
            },
          },
        ]
      : []),
    ...(category
      ? [
          {
            label: content(category.split("|")[1] ?? category),
            clear: () => withReset(setCategory)(""),
          },
        ]
      : []),
    ...advanced
      .filter((f) => f.value)
      .map((f) => ({
        label: `${f.label}: ${status(f.value)}`,
        clear: () => withReset(f.setter)(""),
      })),
    ...(search.trim()
      ? [{ label: `“${search.trim()}”`, clear: () => withReset(setSearch)("") }]
      : []),
  ];
  const clearAll = () => {
    setQuick("");
    setSearch("");
    setSport("");
    setCategory("");
    advanced.forEach((f) => f.setter(""));
    setPage(1);
  };
  /* ---------------- Exports (respect current filters) ---------------- */
  function exportEntries(finance: boolean) {
    const rows: unknown[][] = finance
      ? [
          [
            "Registration ID",
            "Category",
            "Entry name",
            "Fee INR",
            "Payment status",
            "Review status",
            "Entry status",
            "Payment reference",
            "Test payment",
            "Refund needed",
          ],
          ...filtered.map((r) => [
            r.id,
            r.event,
            r.name,
            r.fee,
            r.paymentStatus,
            r.reviewStatus,
            r.registrationStatus,
            paymentOf(r).reference,
            paymentOf(r).test && r.paymentStatus === "paid" ? "Yes" : "",
            paymentOf(r).refundNeeded ? "Yes" : "",
          ]),
        ]
      : [
          [
            "Registration ID",
            "Sport",
            "Category",
            "Entry name",
            "Athlete",
            "Captain",
            "Substitute",
          ],
          ...filtered
            .filter((r) => stageOf(r) === "ready")
            .flatMap((r) =>
              r.athletes.map((p) => [
                r.id,
                ...r.event.split("|"),
                r.name,
                playerName(p),
                p.captain === true ? "Yes" : "No",
                p.substitute === true ? "Yes" : "No",
              ]),
            ),
        ];
    downloadCsv(
      makeCsv(rows),
      finance ? "events-finance.csv" : "events-draw-roster.csv",
    );
  }

  const waiting = reviewQueue(registrations);
  return (
    <div className="space-y-4">
      {/* ---------- Registrations: one toolbar line, then the table ---------- */}
      <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {waiting.length > 0 && (
              <Button asChild>
                <Link href={reviewQueueHref(waiting[0], { done: "/events/registrations" })}>
                  {t("fl.open.check")}
                  <span className="rounded-full bg-primary-foreground px-1.5 text-[11px] leading-5 text-primary">{waiting.length}</span>
                </Link>
              </Button>
            )}
            <div className="relative min-w-48 flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label={t("list.searchAria")}
                className="pl-9"
                placeholder={t("list.search")}
                value={search}
                onChange={(e) => withReset(setSearch)(e.target.value)}
              />
            </div>
            <div className="w-36">
              <NativeSelect
                label={t("list.filterBy", { label: t("filter.sport") })}
                value={sport}
                onChange={(value) => {
                  setSport(value);
                  setCategory("");
                  setPage(1);
                }}
              >
                <option value="">{t("common.allSports")}</option>
                {sports.map((s) => (
                  <option key={s.name} value={s.name}>
                    {content(s.name)}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="w-44">
              <NativeSelect
                label={t("list.filterBy", { label: t("filter.category") })}
                value={category}
                onChange={withReset(setCategory)}
              >
                <option value="">{t("list.allCategories")}</option>
                {categories
                  .filter((c) => !sport || c.event.split("|")[0] === sport)
                  .map((c) => (
                    <option key={c.event} value={c.event}>
                      {sport ? content(c.name) : eventLabel(c.event)}
                    </option>
                  ))}
              </NativeSelect>
            </div>
            <Button
              variant={showMore ? "secondary" : "outline"}
              aria-expanded={showMore}
              onClick={() => setShowMore((value) => !value)}
            >
              <ListFilter className="size-4" />
              {t("list.statuses")}
              {advanced.some((f) => f.value) && (
                <span className="rounded-full bg-primary px-1.5 text-[11px] leading-5 text-primary-foreground">
                  {advanced.filter((f) => f.value).length}
                </span>
              )}
            </Button>
            <Button size="icon" variant="outline" title={`${t("list.drawRoster")}. ${t("list.exportHint")}`} aria-label={t("list.drawRoster")} onClick={() => exportEntries(false)}>
              <Download className="size-4" />
            </Button>
            <Button size="icon" variant="outline" title={`${t("list.finance")}. ${t("list.exportHint")}`} aria-label={t("list.finance")} onClick={() => exportEntries(true)}>
              <IndianRupee className="size-4" />
            </Button>
            <span className="text-sm tabular-nums text-muted-foreground">
              {filtered.length === registrations.length ? registrations.length : `${filtered.length} / ${registrations.length}`}
            </span>
          </div>

          {showMore && (
            <div className="grid gap-2 rounded-xl border border-dashed bg-muted/30 p-3 sm:grid-cols-2 lg:grid-cols-4">
              {advanced.map((filter) => (
                <NativeSelect
                  key={filter.key}
                  label={t("list.filterBy", { label: filter.label })}
                  value={filter.value}
                  onChange={withReset(filter.setter)}
                >
                  <option value="">{t("list.any", { label: filter.label })}</option>
                  {[...new Set(filter.values)].sort().map((value) => (
                    <option key={value} value={value}>
                      {status(value)}
                    </option>
                  ))}
                </NativeSelect>
              ))}
            </div>
          )}

          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeChips.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={chip.clear}
                  className="inline-flex items-center gap-1 rounded-full border bg-muted/50 py-0.5 pl-2.5 pr-1.5 text-xs font-medium hover:bg-muted"
                  aria-label={t("list.removeFilter", { label: chip.label })}
                >
                  {chip.label}
                  <X className="size-3 text-muted-foreground" />
                </button>
              ))}
              <button
                type="button"
                onClick={clearAll}
                className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {t("list.clearAll")}
              </button>
            </div>
          )}

          {!filtered.length ? (
            <Empty
              title={registrations.length ? t("list.noMatches") : t("list.none")}
            >
              {activeChips.length > 0 && (
                <Button variant="outline" size="sm" onClick={clearAll}>
                  {t("list.clearFilters")}
                </Button>
              )}
            </Empty>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-hidden rounded-xl border md:block">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead>{t("col.entry")}</TableHead>
                      <TableHead>{t("col.category")}</TableHead>
                      <TableHead>{t("col.contact")}</TableHead>
                      <TableHead>{t("col.stage")}</TableHead>
                      <TableHead className="text-right">{t("col.fee")}</TableHead>
                      <TableHead className="text-right">{t("col.submitted")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageRows.map((r) => (
                      <TableRow
                        key={r.id}
                        className="group cursor-pointer"
                        onClick={(event) => {
                          if ((event.target as HTMLElement).closest("a")) return;
                          router.push(entryHref(r.id));
                        }}
                      >
                        <TableCell className="max-w-72">
                          <div className="flex items-center gap-3">
                            <SportBadge event={r.event} />
                            <div className="min-w-0">
                              <Link
                                className="block truncate font-medium underline-offset-4 group-hover:underline"
                                href={entryHref(r.id)}
                              >
                                {entryTitle(r)}
                              </Link>
                              <p className="truncate text-xs text-muted-foreground">
                                {r.id} ·{" "}
                                {t("common.athletes", { count: r.athletes.length })}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <p className="text-sm">
                            {content(r.event.split("|")[1] ?? r.event)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {content(r.event.split("|")[0])}
                          </p>
                        </TableCell>
                        <TableCell className="max-w-48">
                          <p className="truncate">
                            {r.contactName || t("common.notProvided")}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {r.contactMobile}
                          </p>
                        </TableCell>
                        <TableCell>
                          <StageCell entry={r} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          <p>{money(r.fee)}</p>
                          <p className="text-xs text-muted-foreground">
                            {status(r.paymentStatus)}
                          </p>
                          <PaymentFlags entry={r} />
                        </TableCell>
                        <TableCell
                          className="whitespace-nowrap text-right text-sm text-muted-foreground"
                          title={date(r.createdAt)}
                        >
                          {ago(r.createdAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile cards */}
              <ul className="grid gap-2 md:hidden">
                {pageRows.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={entryHref(r.id)}
                      className="flex items-start gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/50"
                    >
                      <SportBadge event={r.event} />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate font-medium">{entryTitle(r)}</p>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {ago(r.createdAt)}
                          </span>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {eventLabel(r.event)} ·{" "}
                          {t("common.athletes", { count: r.athletes.length })} ·{" "}
                          {money(r.fee)}
                        </p>
                        <StageCell entry={r} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>

              {totalPages > 1 && (
                <div className="flex items-center justify-end gap-2 text-sm">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={currentPage === 1}
                      onClick={() => setPage(currentPage - 1)}
                    >
                      {t("common.previous")}
                    </Button>
                    <span className="tabular-nums text-muted-foreground">
                      {currentPage} / {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={currentPage === totalPages}
                      onClick={() => setPage(currentPage + 1)}
                    >
                      {t("common.next")}
                    </Button>
                </div>
              )}
            </>
          )}
      </div>

    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

function SportBadge({ event }: { event: string }) {
  const { publicData } = useCarnivalAdmin();
  const { content } = useEventsT();
  const name = event.split("|")[0];
  const sport = publicData.sports.find((s) => s.name === name);
  const tone = sportTone(publicData.sports, name);
  const Icon = sportIcon(sport?.icon);
  return (
    <span
      className="grid size-9 shrink-0 place-items-center rounded-lg"
      style={{
        background: `color-mix(in oklch, ${tone} 15%, transparent)`,
        color: tone,
      }}
      title={content(name)}
    >
      <Icon className="size-4" />
    </span>
  );
}

/** "Test payment" and "Refund needed" under an entry's payment status. */
function PaymentFlags({ entry }: { entry: CarnivalRegistration }) {
  const { t } = useEventsT();
  const info = paymentOf(entry);
  return (
    <>
      {info.test && ["paid", "processing", "refunded"].includes(info.state) && (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          {t("pay.test")}
        </p>
      )}
      {info.refundNeeded && (
        <p className="text-xs font-medium text-destructive">
          {t("pay.refundNeeded")}
        </p>
      )}
    </>
  );
}

function StageCell({ entry }: { entry: CarnivalRegistration }) {
  const { t, status } = useEventsT();
  const stage = stageMeta(stageOf(entry));
  const docs = pendingDocuments(entry);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium",
          stage.text,
        )}
      >
        <span className={cn("size-1.5 rounded-full", stage.dot)} />
        {t(`stage.${stage.key}`)}
      </span>
      {stage.key === "review" && docs > 0 && (
        <span className="text-xs text-muted-foreground">
          {t("stat.docs", { count: docs })}
        </span>
      )}
      {stage.key === "closed" && (
        <span className="text-xs text-muted-foreground">
          {status(
            entry.reviewStatus === "rejected"
              ? "rejected"
              : entry.registrationStatus,
          )}
        </span>
      )}
    </div>
  );
}
