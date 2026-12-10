"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import * as Popover from "@radix-ui/react-popover";
import { toast } from "sonner";
import { ArrowRight, ChevronDown, Download, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { carnivalAction, carnivalSWRConfig, errorMessage } from "@/lib/carnival/api";
import { record, textValue } from "@/lib/carnival/model";
import { organizerHref, registrationReviewHref } from "@/lib/carnival/registration-navigation";
import type { JsonRecord } from "@/lib/carnival/types";
import { useCarnivalAdmin } from "./admin-context";
import { useEventsT } from "./i18n";
import { useFitRows } from "./use-fit-rows";
import { Busy, Empty, ErrorPanel, NativeSelect } from "./shared";
import styles from "./activity-log.module.css";

/** Actions the filter offers before any are loaded; ones seen in the log are added to these. */
const ACTIONS = [
  "registration_submitted", "category_rules_changed", "category_settings_changed", "sport_changed",
  "tournament_settings_changed", "draw_generated", "draw_redrawn", "draw_scheduled", "draw_published",
  "draw_hidden", "draw_cleared", "result_recorded", "result_changed", "result_removed", "policy_updated",
];

const COLUMNS = ["who", "subject", "reason"] as const;
type Column = (typeof COLUMNS)[number];
/** 0 means as many as fit the screen. */
const SIZES = [0, 25, 50, 100];

interface View {
  hidden: Column[];
  size: number;
  byDay: boolean;
  compact: boolean;
}

const DEFAULT_VIEW: View = { hidden: [], size: 0, byDay: true, compact: false };
const VIEW_KEY = "carnival.activity.view.v2";

type Page = { auditLogs: JsonRecord[]; total: number; pages: number };

const fetchLogs = (page: number, limit: number, search: string, action: string) =>
  carnivalAction<Page>("auditLogs", { page, limit, search, ...(action ? { logAction: action } : {}) });

/** The person's choices stay in this browser. */
function useView() {
  const [view, setView] = useState(DEFAULT_VIEW);
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(VIEW_KEY) ?? "{}");
      setView({
        hidden: COLUMNS.filter((column) => saved.hidden?.includes(column)),
        size: SIZES.includes(saved.size) ? saved.size : DEFAULT_VIEW.size,
        byDay: saved.byDay !== false,
        compact: saved.compact === true,
      });
    } catch {
      /* Storage is blocked or the value is damaged; the defaults stand. */
    }
  }, []);
  const change = (patch: Partial<View>) => {
    const next = { ...view, ...patch };
    setView(next);
    try {
      window.localStorage.setItem(VIEW_KEY, JSON.stringify(next));
    } catch {
      /* The choice still applies until the page is closed. */
    }
  };
  return [view, change] as const;
}

function useDebounced(value: string) {
  const [late, setLate] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setLate(value), 300);
    return () => clearTimeout(timer);
  }, [value]);
  return late;
}

/** Field names that only mean something to the system. */
const TECHNICAL = /(^|_)(id|ids|key|hash|token|version|actor|user)$|Id$|Ids$|At$|^(before|after|changes|reason|event|seed)$/;

const words = (key: string) => key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());

const plain = (value: unknown): string =>
  value === null || value === undefined || value === ""
    ? "—"
    : Array.isArray(value)
      ? value.every((item) => typeof item !== "object") ? value.join(", ") || "—" : ""
      : typeof value === "object" ? "" : String(value);

type Change = { name: string; from: string; to: string };

/** Old and new values, where the server sends them. Anything that is not a plain value is left out. */
function changesOf(log: JsonRecord): Change[] {
  const details = record(log.details);
  const before = record(details.before ?? log.before);
  const after = record(details.after ?? log.after);
  const listed = record(details.changes ?? log.changes);
  const pairs: [string, unknown, unknown][] = Object.keys(listed).length
    ? Object.entries(listed).map(([key, value]) => [key, record(value).from ?? record(value).before, record(value).to ?? record(value).after])
    : Object.keys(after).map((key) => [key, before[key], after[key]]);
  return pairs
    .filter(([key]) => !TECHNICAL.test(key))
    .map(([key, from, to]) => ({ name: words(key), from: plain(from), to: plain(to) }))
    .filter((change) => change.from !== change.to && change.to !== "");
}

/** A leading =, +, - or @ would be run as a formula by a spreadsheet. */
const cell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;

export function ActivityLog() {
  const { publicData } = useCarnivalAdmin();
  const { t, status, date, eventLabel, locale } = useEventsT();
  const [view, change] = useView();
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState("");
  const [seen, setSeen] = useState<string[]>([]);
  const [downloading, setDownloading] = useState(false);
  const query = useDebounced(search.trim());
  const fit = useFitRows({ row: view.compact ? 46 : 58, other: 290, phoneRow: 122, phoneOther: 360 });
  const size = view.size || fit;
  const data = useSWR(size ? ["carnival-audit", query, action, page, size] : null, () => fetchLogs(page, size, query, action), {
    ...carnivalSWRConfig,
    keepPreviousData: true,
  });
  const logs = data.data?.auditLogs;
  // A taller screen holds more, so the page being viewed may no longer exist.
  const pages = data.data?.pages;
  useEffect(() => {
    if (pages && page > pages) setPage(pages);
  }, [pages, page]);

  useEffect(() => {
    if (!logs) return;
    setSeen((known) => {
      const more = logs.map((log) => textValue(log.action, log.logAction)).filter((name) => name && !known.includes(name));
      return more.length ? [...known, ...new Set(more)] : known;
    });
  }, [logs]);

  const clock = new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
  const read = (log: JsonRecord) => {
    const actor = record(log.actor ?? log.user);
    const details = record(log.details);
    const registration = textValue(log.registrationId, details.registrationId);
    const target = textValue(log.targetId);
    const type = textValue(log.targetType);
    const category = type === "category" ? target : textValue(log.event, details.event);
    const subject =
      registration ||
      (target && target === publicData.event.id
        ? t("audit.wholeEvent")
        : type === "category"
          ? eventLabel(target)
          : eventLabel(textValue(log.event, details.event)) || target);
    const at = textValue(log.createdAt, log.timestamp, log.at);
    const code = textValue(log.action, log.logAction);
    // "Unknown" is the server's stand-in for a missing name; it tells the reader nothing.
    const who = textValue(actor.name, log.actorName, actor.email);
    // The page where the thing that changed can be seen.
    const link = registration
      ? { href: registrationReviewHref(registration, "/events/audit"), label: t("audit.openEntry") }
      : /draw|result/.test(code)
        ? { href: organizerHref("draws", category.includes("|") ? { category } : {}), label: t("audit.openDraw") }
        : /category|sport/.test(code)
          ? { href: "/events/categories", label: t("audit.openCategories") }
          : /policy/.test(code)
            ? { href: "/events/policy", label: t("audit.openPolicy") }
            : /tournament|event/.test(code)
              ? { href: "/events/settings", label: t("audit.openSettings") }
              : null;
    return {
      day: at ? date(at) : "",
      time: at && !Number.isNaN(Date.parse(at)) ? clock.format(Date.parse(at)) : "",
      action: status(code),
      who: who === "Unknown" ? "" : who,
      subject,
      registration,
      reason: textValue(log.reason, details.reason),
      link,
    };
  };

  const answer = (value: string) => (value === "true" ? t("audit.yes") : value === "false" ? t("audit.no") : value);
  const shown = COLUMNS.filter((column) => !view.hidden.includes(column));
  const heading: Record<Column, string> = { who: t("col.organizer"), subject: t("col.entryCategory"), reason: t("col.reason") };

  /** Every record that matches the filters, not only the ones on screen. */
  async function download() {
    setDownloading(true);
    try {
      const all: JsonRecord[] = [];
      for (let next = 1, pages = 1; next <= pages; next++) {
        const result = await fetchLogs(next, 100, query, action);
        all.push(...result.auditLogs);
        pages = result.pages;
      }
      const rows = [
        [t("col.date"), t("col.time"), t("col.action"), t("col.organizer"), t("col.entryCategory"), t("col.reason")],
        ...all.map(read).map((row) => [row.day, row.time, row.action, row.who, row.subject, row.reason]),
      ];
      // The mark at the start makes Excel read Hindi and Marathi correctly.
      const file = new Blob(["﻿" + rows.map((row) => row.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = "activity.csv";
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDownloading(false);
    }
  }

  const options = [...new Set([...ACTIONS, ...seen])];

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <Input
          className={styles.search}
          aria-label={t("audit.searchAria")}
          placeholder={t("audit.search")}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <div className={styles.filter}>
          <NativeSelect
            label={t("audit.actionAria")}
            value={action}
            onChange={(value) => {
              setAction(value);
              setPage(1);
            }}
          >
            <option value="">{t("audit.allActions")}</option>
            {options.map((value) => (
              <option key={value} value={value}>{status(value)}</option>
            ))}
          </NativeSelect>
        </div>
        <Popover.Root>
          <Popover.Trigger asChild>
            <Button variant="outline">
              <SlidersHorizontal aria-hidden="true" className="size-4" />
              {t("audit.customise")}
            </Button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content align="end" sideOffset={6} className={styles.menu}>
              <p className="text-xs font-semibold text-muted-foreground">{t("audit.columns")}</p>
              {COLUMNS.map((column) => (
                <label key={column} className={styles.option}>
                  {heading[column]}
                  <Switch
                    checked={!view.hidden.includes(column)}
                    onCheckedChange={(on) => change({ hidden: on ? view.hidden.filter((item) => item !== column) : [...view.hidden, column] })}
                  />
                </label>
              ))}
              <hr className="my-1" />
              <label className={styles.option}>
                {t("audit.groupDays")}
                <Switch checked={view.byDay} onCheckedChange={(byDay) => change({ byDay })} />
              </label>
              <label className={styles.option}>
                {t("audit.compact")}
                <Switch checked={view.compact} onCheckedChange={(compact) => change({ compact })} />
              </label>
              <hr className="my-1" />
              <div className={styles.option}>
                {t("audit.perPage")}
                <span className="flex gap-1">
                  {SIZES.map((size) => (
                    <Button
                      key={size}
                      size="sm"
                      variant={view.size === size ? "default" : "outline"}
                      aria-pressed={view.size === size}
                      onClick={() => {
                        change({ size });
                        setPage(1);
                      }}
                    >
                      {size || t("audit.auto")}
                    </Button>
                  ))}
                </span>
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
        <Button variant="outline" onClick={() => void download()} disabled={downloading || !logs?.length}>
          <Download aria-hidden="true" className="size-4" />
          {downloading ? t("common.loading") : t("audit.download")}
        </Button>
      </div>

      {data.error ? (
        <ErrorPanel error={data.error} retry={() => data.mutate()} />
      ) : !data.data || !logs ? (
        <Busy />
      ) : !logs.length ? (
        <Empty title={t("audit.empty")} />
      ) : (
        <>
          <div className={styles.sheet} data-compact={view.compact || undefined}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.timeCol}>{view.byDay ? t("col.time") : t("col.date")}</th>
                  <th className={styles.actionCol}>{t("col.action")}</th>
                  {shown.map((column) => (
                    <th key={column} className={styles[`${column}Col`]}>{heading[column]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {logs.map((log, index) => {
                  const row = read(log);
                  const key = textValue(log.id, log._id) || `${page}-${index}`;
                  const previous = index ? read(logs[index - 1]).day : "";
                  const expanded = open === key;
                  const changes = expanded ? changesOf(log) : [];
                  return (
                    <Fragment key={key}>
                      {view.byDay && row.day !== previous && (
                        <tr className={styles.day}>
                          <th colSpan={shown.length + 2} scope="colgroup">{row.day || "—"}</th>
                        </tr>
                      )}
                      <tr className={styles.row} data-open={expanded || undefined}>
                        <td className={styles.time}>
                          {!view.byDay && <span className="block text-foreground">{row.day}</span>}
                          {row.time}
                        </td>
                        <td className={styles.action}>
                          <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? "" : key)}>
                            {row.action}
                            <ChevronDown aria-hidden="true" className="size-3.5" />
                          </button>
                        </td>
                        {shown.map((column) => (
                          <td key={column} className={styles[column]} data-empty={!row[column] || undefined}>
                            {column === "subject" && row.registration ? (
                              <Link className="underline underline-offset-4" href={registrationReviewHref(row.registration, "/events/audit")}>
                                {row.subject}
                              </Link>
                            ) : (
                              row[column] || "—"
                            )}
                          </td>
                        ))}
                      </tr>
                      {expanded && (
                        <tr className={styles.details}>
                          <td className={styles.gutter} />
                          <td colSpan={shown.length + 1}>
                            <div className={styles.panel}>
                              <div className="min-w-0 space-y-2">
                                {/* Only what the row does not already say. */}
                                {view.hidden.includes("who") && row.who && <p>{t("audit.by", { who: row.who })}</p>}
                                {view.hidden.includes("reason") && row.reason && <p className="text-muted-foreground">{row.reason}</p>}
                                {changes.length > 0 && (
                                  <ul className={styles.changes}>
                                    {changes.map((item) => (
                                      <li key={item.name}>
                                        <span className="text-muted-foreground">{item.name}</span>
                                        {item.from !== "—" && (
                                          <>
                                            <s className="text-muted-foreground">{answer(item.from)}</s>
                                            <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                                          </>
                                        )}
                                        <strong className="font-semibold">{answer(item.to)}</strong>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                              {row.link && (
                                <Button asChild size="sm" variant="outline" className="shrink-0">
                                  <Link href={row.link.href}>{row.link.label}</Link>
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">
              {t("audit.total", { count: data.data.total })}, {t("common.pageOf", { page, pages: Math.max(1, data.data.pages) })}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
                {t("common.previous")}
              </Button>
              <Button size="sm" variant="outline" disabled={page >= data.data.pages} onClick={() => setPage(page + 1)}>
                {t("common.next")}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
