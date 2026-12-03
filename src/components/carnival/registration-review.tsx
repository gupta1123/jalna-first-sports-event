"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, CircleAlert, Pencil, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  carnivalAction,
  errorMessage,
  refreshPayment,
  requestCarnival,
} from "@/lib/carnival/api";
import { ageOn, paymentOf, playerName, textValue } from "@/lib/carnival/model";
import type { Athlete, JsonRecord } from "@/lib/carnival/types";
import { AthleteEditor } from "./athlete-editor";
import { EVENTS_ROOT, useCarnivalAdmin } from "./admin-context";
import { DocumentReviewer, itemId, type ReviewItem } from "./document-reviewer";
import { FilePreview, type FileKind } from "./document-preview";
import { stageOf } from "./event-insights";
import { ConfirmAction, Empty, StateBadge } from "./shared";
import { useEventsT } from "./i18n";

type ReviewAction = {
  action: string;
  payload: JsonRecord;
  title: string;
  description: string;
  label: string;
  reason?: boolean;
  destructive?: boolean;
  removeAthlete?: string;
};

/** Every file of one entry that can be looked at, in reading order. */
function reviewItems(athletes: Athlete[]): ReviewItem[] {
  const items: ReviewItem[] = [];
  for (const athlete of athletes) {
    if (!athlete.athleteId) continue;
    const add = (
      kind: FileKind,
      fileKey: string | undefined,
      status: string,
      reason?: string,
    ) => {
      if (fileKey)
        items.push({
          id: itemId(athlete.athleteId, kind),
          athlete,
          kind,
          fileKey,
          status,
          reason,
        });
    };
    add("photo", athlete.photo, "added");
    add(
      "age_proof",
      athlete.ageProofKey,
      athlete.ageProofReview?.status || "pending",
      athlete.ageProofReview?.reason,
    );
    add(
      "guardian_consent",
      athlete.guardianConsentKey,
      athlete.guardianConsentReview?.status || "pending",
      athlete.guardianConsentReview?.reason,
    );
  }
  return items;
}

export function RegistrationReview({ id }: { id: string }) {
  const { workspace, publicData, refresh } = useCarnivalAdmin();
  const [action, setAction] = useState<ReviewAction | null>(null);
  const [editing, setEditing] = useState<Athlete | null>(null);
  const [checking, setChecking] = useState(false);
  const [viewing, setViewing] = useState("");
  const { t, status, date, money, eventLabel } = useEventsT();
  const entry = workspace.registrations.find((r) => r.id === id);
  if (!entry)
    return (
      <Empty
        title={t("review.notFound")}
        description={t("review.notFoundHint")}
      >
        <Button asChild variant="outline">
          <Link href="/events/registrations">{t("review.all")}</Link>
        </Button>
      </Empty>
    );
  const rule = publicData.sports
    .flatMap((s) => s.categories)
    .find((c) => c.event === entry.event);
  const referenceDate =
    rule?.ageReferenceDate ?? publicData.event.dates?.start ?? "";
  const inactive =
    entry.reviewStatus === "rejected" ||
    ["rejected", "withdrawn", "cancelled"].includes(entry.registrationStatus);
  const hasDraw = workspace.brackets.some((b) => b.event === entry.event);
  const payment = paymentOf(entry);
  const items = reviewItems(entry.athletes);
  const byId = new Map(items.map((item) => [item.id, item]));
  const ageOf = (athlete: Athlete) =>
    ageOn(athlete.dob.slice(0, 10), referenceDate);

  // What still stands between this entry and approval.
  const checks = entry.athletes.flatMap((athlete) => {
    const age = ageOf(athlete);
    const name = playerName(athlete);
    const out: { name: string; label: string; done: boolean }[] = [
      { name, label: t("review.photo"), done: Boolean(athlete.photo) },
      {
        name,
        label: t("col.ageProof"),
        done: athlete.ageProofReview?.status === "accepted",
      },
    ];
    if ((age !== null && age < 18) || athlete.guardianConsentKey)
      out.push({
        name,
        label: t("col.guardianConsent"),
        done: athlete.guardianConsentReview?.status === "accepted",
      });
    return out;
  });
  const waiting = checks.filter((check) => !check.done);
  const readyToApprove = waiting.length === 0;
  const queue = workspace.registrations
    .filter((r) => r.id !== id && stageOf(r) === "review")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const nextEntry =
    queue.find((r) => r.createdAt >= entry.createdAt) ?? queue[0];

  const tile = (athlete: Athlete, kind: FileKind) => {
    const key =
      kind === "photo"
        ? athlete.photo
        : kind === "age_proof"
          ? athlete.ageProofKey
          : athlete.guardianConsentKey;
    const item = byId.get(itemId(athlete.athleteId, kind));
    const label = t(
      kind === "photo"
        ? "review.photo"
        : kind === "age_proof"
          ? "col.ageProof"
          : "col.guardianConsent",
    );
    return (
      <div key={kind} className="flex h-full items-start gap-3 rounded-lg border bg-muted/20 p-3">
        <FilePreview
          kind={kind}
          fileKey={key}
          label={label}
          className="size-16 shrink-0"
        />
        <div className="flex min-h-16 min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">{label}</p>
            {item && kind !== "photo" ? (
              <StateBadge value={item.status} />
            ) : (
              <span className="text-xs text-muted-foreground">
                {key ? t("rv.photoAdded") : t("rv.missing")}
              </span>
            )}
          </div>
          {item?.reason && (
            <p className="text-sm text-destructive">{item.reason}</p>
          )}
          {item && (
            <Button
              className="mt-auto self-start"
              size="sm"
              variant={
                kind !== "photo" && item.status === "pending"
                  ? "default"
                  : "outline"
              }
              onClick={() => setViewing(item.id)}
            >
              {kind !== "photo" && !inactive ? t("rv.review") : t("rv.view")}
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 pb-4">
      <Link
        href="/events/registrations"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {t("review.all")}
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold tracking-tight">
            {entry.name || entry.athletes.map(playerName).join(" & ")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {[
              entry.id,
              eventLabel(entry.event),
              entry.createdAt && date(entry.createdAt),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5">
            <span className="text-muted-foreground">{t("review.review")}</span>
            <StateBadge value={entry.reviewStatus} />
          </span>
          <span className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5">
            <span className="text-muted-foreground">{t("review.payment")}</span>
            <StateBadge value={entry.paymentStatus} />
            {payment.test &&
              ["paid", "processing", "refunded"].includes(payment.state) && (
                <span className="text-xs text-amber-600 dark:text-amber-400">
                  {t("pay.test")}
                </span>
              )}
          </span>
          {inactive && (
            <span className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5">
              <span className="text-muted-foreground">{t("rv.entryStatus")}</span>
              <StateBadge
                value={
                  entry.reviewStatus === "rejected"
                    ? "rejected"
                    : entry.registrationStatus
                }
              />
            </span>
          )}
          {payment.refundNeeded && (
            <span className="font-medium text-destructive">
              {t("pay.refundNeeded")}
            </span>
          )}
        </div>
      </div>
      {hasDraw && (
        <p className="rounded-md border p-3 text-sm text-muted-foreground">
          {t("review.drawLock")}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="gap-3">
          <CardHeader>
            <CardTitle className="text-base">{t("review.contact")}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">{t("review.contact")}</dt>
              <dd className="font-medium">
                {entry.contactName || t("common.notProvided")}
                {entry.contactRelationship && (
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    · {status(entry.contactRelationship)}
                  </span>
                )}
              </dd>
              <dt className="text-muted-foreground">{t("field.mobile")}</dt>
              <dd>{entry.contactMobile || t("common.notProvided")}</dd>
              {entry.contactEmail && (
                <>
                  <dt className="text-muted-foreground">{t("rv.email")}</dt>
                  <dd className="break-all">{entry.contactEmail}</dd>
                </>
              )}
            </dl>
          </CardContent>
        </Card>
        <Card className="gap-3">
          <CardHeader>
            <CardTitle className="text-base">{t("review.payment")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">{t("review.fee")}</dt>
              <dd className="font-medium">{money(entry.fee)}</dd>
              {(entry.fee > 0 || payment.reference) && (
                <>
                  <dt className="text-muted-foreground">{t("review.paymentRef")}</dt>
                  <dd className="break-all font-mono text-xs leading-5">
                    {payment.reference || t("common.notProvided")}
                  </dd>
                </>
              )}
              {payment.refundedAmount > 0 && (
                <>
                  <dt className="sr-only">{t("review.payment")}</dt>
                  <dd className="col-span-2">
                    {t("pay.refunded", { amount: money(payment.refundedAmount) })}
                  </dd>
                </>
              )}
            </dl>
            {entry.paymentInfo && entry.fee > 0 && (
              <Button
                variant="outline"
                size="sm"
                disabled={checking}
                onClick={async () => {
                  setChecking(true);
                  try {
                    await refreshPayment(id);
                    await refresh();
                    toast.success(t("pay.checked"));
                  } catch (error) {
                    toast.error(errorMessage(error));
                  } finally {
                    setChecking(false);
                  }
                }}
              >
                {t("pay.check")}
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
      <div className="space-y-4">
        {entry.athletes.map((athlete, index) => {
          const age = ageOf(athlete);
          return (
            <Card key={athlete.athleteId || index}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>
                      {index + 1}. {playerName(athlete)}
                    </CardTitle>
                    {(athlete.captain === true ||
                      athlete.substitute === true) && (
                      <p className="mt-1 text-sm text-muted-foreground">
                        {[
                          athlete.captain === true ? t("field.captain") : "",
                          athlete.substitute === true
                            ? t("field.substitute")
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={inactive || !athlete.athleteId}
                      onClick={() => setEditing(athlete)}
                    >
                      <Pencil className="size-4" />
                      {t("review.edit")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={
                        inactive ||
                        !athlete.athleteId ||
                        entry.athletes.length <= (rule?.rosterMin ?? 1)
                      }
                      title={
                        entry.athletes.length <= (rule?.rosterMin ?? 1)
                          ? t("review.removeDesc")
                          : undefined
                      }
                      onClick={() =>
                        setAction({
                          action: "",
                          payload: {},
                          removeAthlete: athlete.athleteId,
                          title: t("review.removeTitle", {
                            name: playerName(athlete),
                          }),
                          description: t("review.removeDesc"),
                          label: t("review.removeLabel"),
                          destructive: true,
                          reason: true,
                        })
                      }
                    >
                      {t("review.remove")}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid gap-4 lg:grid-cols-2">
                  {[
                    {
                      title: t("rv.athlete"),
                      fields: [
                        {
                          label: t("field.dob"),
                          value: athlete.dob
                            ? `${date(athlete.dob.slice(0, 10))}${age !== null ? ` (${t("rv.age", { age })})` : ""}`
                            : "",
                        },
                        {
                          label: t("field.gender"),
                          value: athlete.gender ? status(athlete.gender) : "",
                        },
                        { label: t("field.mobile"), value: athlete.mobile },
                        {
                          label: t("field.school"),
                          value: textValue(athlete.school, athlete.club),
                        },
                      ],
                    },
                    {
                      title: t("rv.guardianEmergency"),
                      fields: [
                        {
                          label: t("field.guardian"),
                          value: textValue(athlete.guardianName),
                        },
                        {
                          label: t("field.guardianMobile"),
                          value: textValue(athlete.guardianMobile),
                        },
                        {
                          label: t("field.emergency"),
                          value: textValue(athlete.emergencyContact),
                        },
                        {
                          label: t("rv.declaration"),
                          value:
                            athlete.guardianConsent === true
                              ? t("review.consentRecorded")
                              : age !== null && age >= 18
                                ? t("review.consentAdult")
                                : t("review.consentCheck"),
                        },
                      ],
                    },
                  ].map((group) => (
                    <div key={group.title} className="rounded-lg border p-4">
                      <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {group.title}
                      </p>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                        {group.fields.map((field) => (
                          <Fragment key={field.label}>
                            <dt className="text-muted-foreground">{field.label}</dt>
                            <dd
                              className={
                                field.value ? "" : "text-muted-foreground"
                              }
                            >
                              {field.value || t("common.notProvided")}
                            </dd>
                          </Fragment>
                        ))}
                      </dl>
                    </div>
                  ))}
                </div>
                <div>
                  <p className="mb-2 text-sm font-medium">
                    {t("rv.documents")}
                  </p>
                  <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {tile(athlete, "photo")}
                    {tile(athlete, "age_proof")}
                    {(athlete.guardianConsentKey ||
                      (age !== null && age < 18)) &&
                      tile(athlete, "guardian_consent")}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Decision bar: what is left, and the actions, always in reach. */}
      <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-background/95 px-4 py-3 shadow-lg backdrop-blur">
        {!inactive && (
          <div className="flex min-w-0 items-start gap-2 text-sm">
            {entry.reviewStatus === "approved" || readyToApprove ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-status-ok" />
            ) : (
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-status-warn" />
            )}
            <div>
              <p className="font-medium">
                {entry.reviewStatus === "approved"
                  ? status("approved")
                  : readyToApprove
                    ? t("rv.ready")
                    : t("rv.progress", {
                        done: checks.length - waiting.length,
                        total: checks.length,
                      })}
              </p>
              {entry.reviewStatus !== "approved" && !readyToApprove && (
                <p className="text-muted-foreground">
                  {t("rv.stillToCheck", {
                    items: `${waiting
                      .slice(0, 3)
                      .map((check) =>
                        entry.athletes.length > 1
                          ? `${check.name}: ${check.label}`
                          : check.label,
                      )
                      .join(", ")}${waiting.length > 3 ? "…" : ""}`,
                  })}
                </p>
              )}
            </div>
          </div>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {nextEntry ? (
            <Button asChild variant="ghost">
              <Link href={`${EVENTS_ROOT}/registrations/${nextEntry.id}`}>
                {t("rv.next")}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          ) : (
            <span className="text-sm text-muted-foreground">
              {t("rv.noNext")}
            </span>
          )}
          <Button
            variant="outline"
            disabled={inactive || hasDraw}
            onClick={() =>
              setAction({
                action: "withdraw",
                payload: { id },
                title: t("review.withdrawTitle"),
                description: t("review.withdrawDesc"),
                label: t("review.withdrawLabel"),
                reason: true,
                destructive: true,
              })
            }
          >
            {t("review.withdraw")}
          </Button>
          <Button
            variant="outline"
            disabled={inactive || entry.reviewStatus !== "pending_review"}
            onClick={() =>
              setAction({
                action: "reviewRegistration",
                payload: { id, decision: "reject" },
                title: t("review.rejectTitle"),
                description: t("review.rejectDesc"),
                label: t("review.rejectLabel"),
                reason: true,
                destructive: true,
              })
            }
          >
            <XCircle className="size-4" />
            {t("review.reject")}
          </Button>
          <Button
            disabled={
              inactive || entry.reviewStatus === "approved" || !readyToApprove
            }
            title={!readyToApprove ? t("rv.approveBlocked") : undefined}
            onClick={() =>
              setAction({
                action: "reviewRegistration",
                payload: { id, decision: "approve" },
                title: t("review.approveTitle"),
                description: t("review.approveDesc"),
                label: t("review.approveLabel"),
              })
            }
          >
            <CheckCircle2 className="size-4" />
            {t("review.approve")}
          </Button>
        </div>
      </div>

      {viewing && byId.has(viewing) && (
        <DocumentReviewer
          items={items}
          activeId={viewing}
          onActive={setViewing}
          onClose={() => setViewing("")}
          registrationId={id}
          inactive={inactive}
          referenceDate={referenceDate}
          minAge={rule?.minAge}
          maxAge={rule?.maxAge}
          refresh={refresh}
        />
      )}
      {action && (
        <ConfirmAction
          key={`${action.action}-${JSON.stringify(action.payload)}`}
          open
          title={action.title}
          description={action.description}
          actionLabel={action.label}
          reasonRequired={action.reason}
          destructive={action.destructive}
          onClose={() => setAction(null)}
          onConfirm={async (reason) => {
            if (action.removeAthlete)
              await requestCarnival(
                `/athletes/${encodeURIComponent(action.removeAthlete)}`,
                {
                  method: "DELETE",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ reason }),
                },
              );
            else
              await carnivalAction(action.action, {
                ...action.payload,
                ...(reason ? { reason } : {}),
              });
            await refresh();
            toast.success(t("common.changeSaved"));
          }}
        />
      )}
      {editing && (
        <AthleteEditor
          key={editing.athleteId}
          athlete={editing}
          registrationId={id}
          admin
          onClose={() => setEditing(null)}
          onSaved={refresh}
        />
      )}
    </div>
  );
}
