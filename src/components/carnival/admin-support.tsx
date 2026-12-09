"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
  errorMessage,
  getRegistrationPolicy,
  requestCarnival,
  uploadCarnivalFile,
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
  Field,
  NativeSelect,
  StateBadge,
} from "./shared";
import { useCarnivalAdmin } from "./admin-context";
import { useEventsT } from "./i18n";

export function AdminPolicy() {
  const policy = useSWR(
    "carnival-policy",
    getRegistrationPolicy,
    carnivalSWRConfig,
  );
  const [file, setFile] = useState<File | null>(null);
  const [version, setVersion] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [inputKey, setInputKey] = useState(0);
  const { t } = useEventsT();
  if (policy.error)
    return <ErrorPanel error={policy.error} retry={() => policy.mutate()} />;
  if (!policy.data) return <Busy />;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{t("policy.current")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="break-all font-mono text-sm">
            {policy.data.consentPolicyVersion}
          </p>
          {policy.data.policyDocument ? (
            <>
              <p className="text-sm text-muted-foreground">
                {policy.data.policyDocument.fileName} ·{" "}
                {Math.ceil(policy.data.policyDocument.size / 1024)} KB
              </p>
              <Button asChild variant="outline">
                <a
                  target="_blank"
                  rel="noopener noreferrer"
                  href="/api/carnival/v1/registration-policy/document"
                >
                  {t("policy.read")}
                </a>
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("policy.none")}
            </p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("policy.upload")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!file || busy) return;
              if (
                file.size > 8 * 1024 * 1024 ||
                file.type !== "application/pdf"
              ) {
                setError(t("policy.errFile"));
                return;
              }
              setBusy(true);
              setError("");
              try {
                await uploadCarnivalFile(
                  "registration-policy",
                  file,
                  { version: version.trim(), reason: reason.trim() },
                  "PUT",
                );
                await policy.mutate();
                setFile(null);
                setVersion("");
                setReason("");
                setInputKey(inputKey + 1);
                toast.success(t("policy.activated"));
              } catch (err) {
                setError(errorMessage(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label={t("policy.pdf")} required hint={t("policy.pdfHint")}>
              <Input
                key={inputKey}
                type="file"
                accept="application/pdf"
                required
                disabled={busy}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </Field>
            <Field label={t("policy.version")} required>
              <Input
                maxLength={100}
                required
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                disabled={busy}
                placeholder={t("policy.versionPlaceholder")}
              />
            </Field>
            <Field label={t("policy.reason")} required>
              <Textarea
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={1000}
                disabled={busy}
              />
            </Field>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button
              disabled={busy || !file || !reason.trim() || !version.trim()}
            >
              {busy ? t("common.uploading") : t("policy.activate")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export function AdminAudit() {
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const { t, status, date, eventLabel } = useEventsT();
  const data = useSWR(
    ["carnival-audit", search, action, page],
    () =>
      carnivalAction<{ auditLogs: JsonRecord[]; total: number; pages: number }>(
        "auditLogs",
        { page, limit: 25, search, ...(action ? { logAction: action } : {}) },
      ),
    carnivalSWRConfig,
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("audit.title")}</CardTitle>
        <p className="text-sm text-muted-foreground">{t("audit.hint")}</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            aria-label={t("audit.searchAria")}
            placeholder={t("audit.search")}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Input
            aria-label={t("audit.actionAria")}
            placeholder={t("audit.actionFilter")}
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
          />
        </div>
        {data.error ? (
          <ErrorPanel error={data.error} retry={() => data.mutate()} />
        ) : !data.data ? (
          <Busy />
        ) : !data.data.auditLogs.length ? (
          <Empty title={t("audit.empty")} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("col.action")}</TableHead>
                    <TableHead>{t("col.organizer")}</TableHead>
                    <TableHead>{t("col.entryCategory")}</TableHead>
                    <TableHead>{t("col.reason")}</TableHead>
                    <TableHead>{t("col.date")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.data.auditLogs.map((log, index) => {
                    const actor = record(log.actor ?? log.user);
                    const details = record(log.details);
                    return (
                      <TableRow key={textValue(log.id, log._id) || index}>
                        <TableCell>
                          {status(textValue(log.action, log.logAction))}
                        </TableCell>
                        <TableCell>
                          {textValue(
                            actor.name,
                            actor.email,
                            log.actorName,
                            log.actorId,
                          ) || t("audit.organizer")}
                        </TableCell>
                        <TableCell>
                          {textValue(log.registrationId, details.registrationId) ||
                            (textValue(log.targetType) === "category"
                              ? eventLabel(textValue(log.targetId))
                              : eventLabel(textValue(log.event, details.event)) || textValue(log.targetId)) ||
                            "—"}
                        </TableCell>
                        <TableCell>
                          {textValue(log.reason, details.reason) || "—"}
                        </TableCell>
                        <TableCell>
                          {date(textValue(log.createdAt, log.timestamp, log.at))}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span>
                {t("audit.total", { count: data.data.total })} ·{" "}
                {t("common.pageOf", {
                  page,
                  pages: Math.max(1, data.data.pages),
                })}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  {t("common.previous")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= data.data.pages}
                  onClick={() => setPage(page + 1)}
                >
                  {t("common.next")}
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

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
  const data = useSWR(
    ["carnival-athletes", search, sport, documentStatus, page],
    () => {
      const params = new URLSearchParams({
        search,
        sport,
        page: String(page),
        limit: "25",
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
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("athletes.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            aria-label={t("athletes.searchAria")}
            placeholder={t("athletes.search")}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <NativeSelect
            label={t("athletes.sportAria")}
            value={sport}
            onChange={(value) => {
              setSport(value);
              setPage(1);
            }}
          >
            <option value="">{t("common.allSports")}</option>
            {publicData.sports.map((s) => (
              <option key={s.name} value={s.name}>
                {content(s.name)}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            label={t("athletes.proofAria")}
            value={documentStatus}
            onChange={(value) => {
              setDocumentStatus(value);
              setPage(1);
            }}
          >
            <option value="">{t("athletes.allProof")}</option>
            {["pending", "accepted", "rejected"].map((value) => (
              <option key={value} value={value}>
                {status(value)}
              </option>
            ))}
          </NativeSelect>
        </div>
        {data.error ? (
          <ErrorPanel error={data.error} retry={() => data.mutate()} />
        ) : !data.data ? (
          <Busy />
        ) : !data.data.athletes.length ? (
          <Empty title={t("athletes.empty")} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("col.athlete")}</TableHead>
                    <TableHead>{t("col.category")}</TableHead>
                    <TableHead>{t("col.registration")}</TableHead>
                    <TableHead>{t("col.ageProof")}</TableHead>
                    <TableHead>{t("col.guardianConsent")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {objectList(data.data.athletes).map((raw, index) => {
                    const athlete = normalizeAthlete({
                      ...record(raw.athlete),
                      ...raw,
                    });
                    const id = textValue(raw.registrationId);
                    return (
                      <TableRow key={athlete.athleteId || index}>
                        <TableCell>
                          <p className="font-medium">{playerName(athlete)}</p>
                          <p className="text-xs text-muted-foreground">
                            {athlete.mobile}
                          </p>
                        </TableCell>
                        <TableCell>
                          {eventLabel(textValue(raw.event))}
                        </TableCell>
                        <TableCell>
                          {id ? (
                            <Link
                              className="underline underline-offset-4"
                              href={registrationReviewHref(id, originHref)}
                            >
                              {id}
                            </Link>
                          ) : (
                            t("common.notProvided")
                          )}
                        </TableCell>
                        <TableCell>
                          <StateBadge
                            value={athlete.ageProofReview?.status ?? "unknown"}
                          />
                        </TableCell>
                        <TableCell>
                          <StateBadge
                            value={
                              athlete.guardianConsentReview?.status ?? "unknown"
                            }
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span>
                {t("common.athletes", { count: data.data.total })} ·{" "}
                {t("common.pageOf", {
                  page,
                  pages: Math.max(1, data.data.pages),
                })}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  {t("common.previous")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= data.data.pages}
                  onClick={() => setPage(page + 1)}
                >
                  {t("common.next")}
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
