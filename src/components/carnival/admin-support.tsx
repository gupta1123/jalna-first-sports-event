"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import useSWR from "swr";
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
import {
  carnivalAction,
  carnivalSWRConfig,
  requestCarnival,
} from "@/lib/carnival/api";
import {
  normalizeAthlete,
  objectList,
  playerName,
  record,
  textValue,
} from "@/lib/carnival/model";
import type { JsonRecord } from "@/lib/carnival/types";
import { organizerHref, queryPage, queryText, registrationReviewHref, type PageQuery } from "@/lib/carnival/registration-navigation";
import {
  Busy,
  Empty,
  ErrorPanel,
  NativeSelect,
  StateBadge,
} from "./shared";
import { useCarnivalAdmin } from "./admin-context";
import { useEventsT } from "./i18n";
import { useFitRows } from "./use-fit-rows";

export function AdminAthletes({ query }: { query: PageQuery }) {
  const { publicData } = useCarnivalAdmin();
  const [search, setSearch] = useState(queryText(query, "search"));
  const [sport, setSport] = useState(queryText(query, "sport"));
  const [documentStatus, setDocumentStatus] = useState(queryText(query, "ageProofStatus"));
  const [page, setPage] = useState(queryPage(query));
  const originHref = organizerHref("athletes", {
    search, sport, ageProofStatus: documentStatus, page: page > 1 ? String(page) : "",
  });
  const { t, status, content, eventLabel } = useEventsT();
  const router = useRouter();
  const pageSize = useFitRows({ row: 54, other: 250, phoneRow: 104, phoneOther: 330 });
  const data = useSWR(
    pageSize ? ["carnival-athletes", search, sport, documentStatus, page, pageSize] : null,
    () => {
      const params = new URLSearchParams({
        search,
        sport,
        page: String(page),
        limit: String(pageSize),
      });
      if (documentStatus) params.set("ageProofStatus", documentStatus);
      return requestCarnival<{
        athletes: JsonRecord[];
        total: number;
        pages: number;
      }>(`/athletes?${params}`);
    },
    carnivalSWRConfig,
  );
  // A taller screen holds more, so the page being viewed may no longer exist.
  const pages = data.data?.pages;
  useEffect(() => {
    if (pages && page > pages) setPage(pages);
  }, [pages, page]);
  const rows = objectList(data.data?.athletes ?? []).map((raw, index) => {
    const athlete = normalizeAthlete({ ...record(raw.athlete), ...raw });
    const id = textValue(raw.registrationId);
    return {
      key: athlete.athleteId || `${id}-${index}`,
      id,
      href: id ? registrationReviewHref(id, originHref) : "",
      name: playerName(athlete),
      mobile: athlete.mobile,
      category: textValue(raw.event),
      proof: athlete.ageProofReview?.status ?? "unknown",
      consent: athlete.guardianConsentReview?.status ?? "unknown",
    };
  });
  const filtering = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };
  /** Nothing to act on reads as plain text, so the badges that need a look stand out. */
  const review = (value: string) =>
    value === "not_required" ? <span className="text-xs text-muted-foreground">{status(value)}</span> : <StateBadge value={value} />;
  return (
    <div className="space-y-3">
      {/* One toolbar line, then the table, the same shape as Entries. */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label={t("athletes.searchAria")}
            className="pl-9"
            placeholder={t("athletes.search")}
            value={search}
            onChange={(e) => filtering(setSearch)(e.target.value)}
          />
        </div>
        <div className="w-36">
          <NativeSelect label={t("athletes.sportAria")} value={sport} onChange={filtering(setSport)}>
            <option value="">{t("common.allSports")}</option>
            {publicData.sports.map((s) => (
              <option key={s.name} value={s.name}>
                {content(s.name)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="w-52">
          <NativeSelect label={t("athletes.proofAria")} value={documentStatus} onChange={filtering(setDocumentStatus)}>
            <option value="">{t("athletes.allProof")}</option>
            {["pending", "accepted", "rejected"].map((value) => (
              <option key={value} value={value}>
                {status(value)}
              </option>
            ))}
          </NativeSelect>
        </div>
        {data.data && <span className="text-sm tabular-nums text-muted-foreground">{data.data.total}</span>}
      </div>

      {data.error ? (
        <ErrorPanel error={data.error} retry={() => data.mutate()} />
      ) : !data.data ? (
        <Busy />
      ) : !rows.length ? (
        <Empty title={t("athletes.empty")} />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border md:block">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead>{t("col.athlete")}</TableHead>
                  <TableHead>{t("col.category")}</TableHead>
                  <TableHead>{t("col.registration")}</TableHead>
                  <TableHead>{t("col.ageProof")}</TableHead>
                  <TableHead>{t("col.guardianConsent")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow
                    key={row.key}
                    className={row.href ? "cursor-pointer" : undefined}
                    onClick={(event) => {
                      if (!row.href || (event.target as HTMLElement).closest("a")) return;
                      router.push(row.href);
                    }}
                  >
                    <TableCell className="max-w-64">
                      <p className="truncate font-medium">{row.name}</p>
                      <p className="text-xs text-muted-foreground">{row.mobile}</p>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm">{content(row.category.split("|")[1] ?? row.category)}</p>
                      <p className="text-xs text-muted-foreground">{content(row.category.split("|")[0])}</p>
                    </TableCell>
                    <TableCell>
                      {row.href ? (
                        <Link className="underline-offset-4 hover:underline" href={row.href}>
                          {row.id}
                        </Link>
                      ) : (
                        t("common.notProvided")
                      )}
                    </TableCell>
                    <TableCell>{review(row.proof)}</TableCell>
                    <TableCell>{review(row.consent)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="grid gap-2 md:hidden">
            {rows.map((row) => (
              <li key={row.key}>
                <Link href={row.href || "#"} className="block space-y-1.5 rounded-xl border p-3 transition-colors hover:bg-muted/50">
                  <p className="truncate font-medium">{row.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {eventLabel(row.category)}, {row.mobile}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    {t("col.ageProof")} {review(row.proof)}
                    {row.consent !== "not_required" && (
                      <>
                        {t("col.guardianConsent")} {review(row.consent)}
                      </>
                    )}
                  </p>
                </Link>
              </li>
            ))}
          </ul>

          {data.data.pages > 1 && (
            <div className="flex items-center justify-end gap-2 text-sm">
              <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
                {t("common.previous")}
              </Button>
              <span className="tabular-nums text-muted-foreground">
                {page} / {data.data.pages}
              </span>
              <Button size="sm" variant="outline" disabled={page >= data.data.pages} onClick={() => setPage(page + 1)}>
                {t("common.next")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
