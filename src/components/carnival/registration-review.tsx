"use client";

import { Fragment, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Pencil,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  carnivalAction,
  errorMessage,
  refreshPayment,
  requestCarnival,
} from "@/lib/carnival/api";
import { ageOn, paymentOf, playerName, textValue } from "@/lib/carnival/model";
import { nextInQueue, reviewQueue } from "@/lib/carnival/flow";
import { reviewQueueHref, type registrationReviewOrigin } from "@/lib/carnival/registration-navigation";
import type { Athlete, JsonRecord } from "@/lib/carnival/types";
import { AthleteEditor } from "./athlete-editor";
import { useCarnivalAdmin } from "./admin-context";
import {
  DocumentReviewer,
  fileLabelKey,
  itemId,
  type ReviewItem,
} from "./document-reviewer";
import type { FileKind } from "./document-preview";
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

function reviewItems(
  athletes: Athlete[],
  ageOf: (athlete: Athlete) => number | null,
): ReviewItem[] {
  return athletes.flatMap((athlete, index) => {
    const items: ReviewItem[] = [];
    const add = (
      kind: FileKind,
      fileKey: string | undefined,
      status: string,
      reason?: string,
    ) => {
      items.push({
        id: itemId(athlete.athleteId || `roster-${index}`, kind),
        athlete,
        kind,
        fileKey,
        status: fileKey ? status : "missing",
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
    const age = ageOf(athlete);
    if (athlete.guardianConsentKey || (age !== null && age < 18))
      add(
        "guardian_consent",
        athlete.guardianConsentKey,
        athlete.guardianConsentReview?.status || "pending",
        athlete.guardianConsentReview?.reason,
      );
    return items;
  });
}

/** Set when entries are being checked one after another: where the run is limited to, and where it ends. */
export type CheckRun = { on: boolean; event: string; done: string };

export function RegistrationReview({
  id,
  origin,
  run = { on: false, event: "", done: "" },
}: {
  id: string;
  origin: ReturnType<typeof registrationReviewOrigin>;
  run?: CheckRun;
}) {
  const { workspace, publicData, refresh } = useCarnivalAdmin();
  const router = useRouter();
  const [action, setAction] = useState<ReviewAction | null>(null);
  const [editing, setEditing] = useState<Athlete | null>(null);
  const [checking, setChecking] = useState(false);
  const [approving, setApproving] = useState(false);
  const [viewing, setViewing] = useState("");
  const checklistHeading = useRef<HTMLHeadingElement>(null);
  const { t, status, date, money, eventLabel } = useEventsT();
  const entry = workspace.registrations.find((r) => r.id === id);
  // The entries still waiting for a decision, so the next one can open after this one is decided or skipped.
  const waitingIds = reviewQueue(workspace.registrations, run.event || undefined);
  const nextId = nextInQueue(waitingIds, id);
  const endHref = run.done.startsWith("/events") ? run.done : origin.href;
  const goNext = () => {
    if (!nextId) toast.success(t("fl.queue.finished"));
    router.push(nextId ? reviewQueueHref(nextId, { event: run.event, done: run.done }) : endHref);
  };
  // While checking entries one after another, approving needs no extra box: one click and the next entry opens.
  const approveNow = async () => {
    setApproving(true);
    try {
      await carnivalAction("reviewRegistration", { id, decision: "approve" });
      await refresh();
      toast.success(t("common.changeSaved"));
      goNext();
    } catch (error) {
      toast.error(errorMessage(error));
      setApproving(false);
    }
  };
  if (!entry)
    return (
      <div className="space-y-4">
        <Empty title={t("review.notFound")} description={t("review.notFoundHint")} />
      </div>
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
  const ageOf = (athlete: Athlete) =>
    ageOn(athlete.dob.slice(0, 10), referenceDate);
  const items = reviewItems(entry.athletes, ageOf);
  const viewable = items.filter(
    (item) => item.athlete.athleteId && (!inactive || item.fileKey),
  );
  const waiting = items.filter(
    (item) => !["accepted", "added"].includes(item.status),
  );
  const firstPending = waiting.find(
    (item) =>
      item.athlete.athleteId && item.fileKey && item.status !== "rejected",
  );
  const readyToApprove = waiting.length === 0;

  const documentRow = (item: ReviewItem, showAthlete = false) => {
    const { kind, fileKey } = item;
    const label = t(fileLabelKey[kind]);
    const name = playerName(item.athlete);
    const actionLabel = t(
      !fileKey
        ? "rv.addFile"
        : kind === "photo" || inactive || item.status === "accepted"
          ? "rv.view"
          : "rv.review",
    );
    return (
      <li
        key={item.id}
        className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5 text-sm"
      >
        <div className="min-w-0 flex-1 basis-32">
          <p className="break-words">
            <span className="font-medium">{label}</span>
            {showAthlete && (
              <span className="text-muted-foreground"> · {name}</span>
            )}
          </p>
          {item.reason && (
            <p className="break-words text-xs text-destructive">
              {item.reason}
            </p>
          )}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {fileKey && kind !== "photo" ? (
            <StateBadge value={item.status} />
          ) : (
            <span
              className={
                fileKey
                  ? "text-xs text-muted-foreground"
                  : "text-xs font-medium text-status-warn"
              }
            >
              {t(fileKey ? "rv.photoAdded" : "rv.missing")}
            </span>
          )}
          {item.athlete.athleteId && (fileKey || !inactive) && (
            <Button
              size="sm"
              variant="ghost"
              className="text-primary"
              aria-label={`${actionLabel}: ${label} · ${name}`}
              onClick={() => setViewing(item.id)}
            >
              {actionLabel}
            </Button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-4 pb-4">
      {run.on && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/5 px-4 py-3 text-sm">
          <p className="font-medium">{t("fl.queue.bar", { count: waitingIds.length })}</p>
          <div className="flex items-center gap-2">
            {nextId && (
              <Button size="sm" variant="outline" onClick={goNext}>
                {t("fl.queue.skip")}
              </Button>
            )}
            <Button size="sm" variant="ghost" asChild>
              <a href={endHref}>{t("fl.queue.stop")}</a>
            </Button>
          </div>
        </div>
      )}
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b pb-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {[
              entry.id,
              eventLabel(entry.event),
              entry.createdAt && date(entry.createdAt),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="text-muted-foreground">{t("review.review")}</span>
            <StateBadge value={entry.reviewStatus} />
          </span>
          <span className="inline-flex items-center gap-1.5">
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
            <span className="inline-flex items-center gap-1.5">
              <span className="text-muted-foreground">
                {t("rv.entryStatus")}
              </span>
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
      </header>
      <div className="grid min-w-0 items-start gap-x-8 gap-y-5 xl:grid-cols-[minmax(0,2fr)_minmax(15rem,1fr)]">
        <div className="min-w-0 space-y-4">
          {!inactive && entry.reviewStatus !== "approved" && (
            <section aria-labelledby="registration-checklist">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 pb-2">
                <div>
                  <h2
                    id="registration-checklist"
                    ref={checklistHeading}
                    tabIndex={-1}
                    className="font-semibold"
                  >
                    {t("rv.checklist")}
                  </h2>
                  <p role="status" className="text-sm text-muted-foreground">
                    {readyToApprove
                      ? t("rv.ready")
                      : t("rv.progress", {
                          done: items.length - waiting.length,
                          total: items.length,
                        })}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {firstPending && (
                    <Button
                      size="sm"
                      onClick={() => setViewing(firstPending.id)}
                    >
                      {t("rv.startReview")}
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant={readyToApprove ? "default" : "ghost"}
                    disabled={!readyToApprove || approving}
                    title={!readyToApprove ? t("rv.approveBlocked") : undefined}
                    onClick={() =>
                      run.on
                        ? void approveNow()
                        : setAction({
                            action: "reviewRegistration",
                            payload: { id, decision: "approve" },
                            title: t("review.approveTitle"),
                            description: t("review.approveDesc"),
                            label: t("review.approveLabel"),
                          })
                    }
                  >
                    <CheckCircle2 aria-hidden="true" className="size-4" />
                    {t("review.approveLabel")}
                  </Button>
                </div>
              </div>
              {waiting.length > 0 && (
                <ul
                  aria-labelledby="registration-checklist"
                  className="divide-y border-y"
                >
                  {waiting.map((item) => documentRow(item, true))}
                </ul>
              )}
            </section>
          )}
          <section aria-labelledby="registration-athletes">
            <h2 id="registration-athletes" className="pb-2 font-semibold">
              {t("athletes.title")}{" "}
              <span className="ml-1 text-sm font-normal text-muted-foreground">
                {entry.athletes.length}
              </span>
            </h2>
            <div className="divide-y border-y">
              {entry.athletes.map((athlete, index) => {
                const age = ageOf(athlete);
                return (
                  <details key={athlete.athleteId || index} className="group">
                    <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 py-1.5 text-sm [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 flex-1 break-words">
                        <span className="font-medium">
                          {playerName(athlete)}
                        </span>
                        {athlete.captain && (
                          <span className="text-muted-foreground">
                            {" "}
                            · {t("field.captain")}
                          </span>
                        )}
                        {athlete.substitute && (
                          <span className="text-muted-foreground">
                            {" "}
                            · {t("field.substitute")}
                          </span>
                        )}
                      </span>
                      {age !== null && (
                        <span className="text-muted-foreground">
                          {t("rv.age", { age })}
                        </span>
                      )}
                      <ChevronDown
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
                      />
                    </summary>
                    <div className="space-y-3 pb-3">
                      <div className="flex flex-wrap gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={inactive || !athlete.athleteId}
                          onClick={() => setEditing(athlete)}
                        >
                          <Pencil className="size-4" />
                          {t("review.edit")}
                        </Button>
                        <Button
                          variant="ghost"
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
                      <div className="grid gap-3 sm:grid-cols-2">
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
                                value: athlete.gender
                                  ? status(athlete.gender)
                                  : "",
                              },
                              {
                                label: t("field.mobile"),
                                value: athlete.mobile,
                              },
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
                          <div key={group.title} className="min-w-0">
                            <h3 className="mb-1 text-sm font-medium">
                              {group.title}
                            </h3>
                            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                              {group.fields.map((field) => (
                                <Fragment key={field.label}>
                                  <dt className="text-muted-foreground">
                                    {field.label}
                                  </dt>
                                  <dd
                                    className={
                                      field.value
                                        ? "break-words"
                                        : "text-muted-foreground"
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
                        <h3 className="text-sm font-medium">
                          {t("rv.documents")}
                        </h3>
                        <ul aria-label={t("rv.documents")} className="divide-y">
                          {items
                            .filter((item) => item.athlete === athlete)
                            .map((item) => documentRow(item))}
                        </ul>
                      </div>
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="min-w-0 space-y-3 xl:border-l xl:pl-5">
          <section>
            <h2 className="mb-2 font-semibold">{t("review.contact")}</h2>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
              <dt className="sr-only">{t("review.contact")}</dt>
              <dd className="col-span-2 break-words font-medium">
                {entry.contactName || t("common.notProvided")}
                {entry.contactRelationship && (
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    · {status(entry.contactRelationship)}
                  </span>
                )}
              </dd>
              <dt className="text-muted-foreground">{t("field.mobile")}</dt>
              <dd className="break-words">
                {entry.contactMobile || t("common.notProvided")}
              </dd>
              {entry.contactEmail && (
                <>
                  <dt className="text-muted-foreground">{t("rv.email")}</dt>
                  <dd className="break-all">{entry.contactEmail}</dd>
                </>
              )}
            </dl>
          </section>
          <section className="border-t pt-3">
            <h2 className="mb-2 font-semibold">{t("review.payment")}</h2>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted-foreground">{t("review.fee")}</dt>
              <dd className="font-medium">{money(entry.fee)}</dd>
              {(entry.fee > 0 || payment.reference) && (
                <>
                  <dt className="text-muted-foreground">
                    {t("review.paymentRef")}
                  </dt>
                  <dd className="break-all font-mono text-xs leading-5">
                    {payment.reference || t("common.notProvided")}
                  </dd>
                </>
              )}
              {payment.refundedAmount > 0 && (
                <>
                  <dt className="sr-only">{t("review.payment")}</dt>
                  <dd className="col-span-2">
                    {t("pay.refunded", {
                      amount: money(payment.refundedAmount),
                    })}
                  </dd>
                </>
              )}
            </dl>
            {entry.paymentInfo && entry.fee > 0 && (
              <Button
                className="mt-2"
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
          </section>
          {hasDraw && (
            <p className="text-sm text-muted-foreground">
              {t("review.drawLock")}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-1 border-t pt-2">
            <Button
              size="sm"
              variant="ghost"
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
              {t("review.withdrawLabel")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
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
              {t("review.rejectLabel")}
            </Button>
          </div>
        </aside>
      </div>

      {viewable.some((item) => item.id === viewing) && (
        <DocumentReviewer
          items={viewable}
          activeId={viewing}
          onActive={setViewing}
          onClose={() => setViewing("")}
          returnFocus={() => checklistHeading.current}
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
            if (run.on && action.action === "reviewRegistration") goNext();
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
