"use client";

import { Fragment, useRef, useState } from "react";
import {
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Ellipsis,
  FileText,
  Image as ImageIcon,
  MessageCircle,
  Pencil,
  Phone,
  XCircle,
} from "lucide-react";
import * as Popover from "@radix-ui/react-popover";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  carnivalAction,
  errorMessage,
  refreshPayment,
  requestCarnival,
} from "@/lib/carnival/api";
import { ageOn, paymentOf, playerName, textValue } from "@/lib/carnival/model";
import { nextInQueue, reviewQueue } from "@/lib/carnival/flow";
import { registrationReviewHref, reviewQueueHref, type registrationReviewOrigin } from "@/lib/carnival/registration-navigation";
import type { Athlete, JsonRecord } from "@/lib/carnival/types";
import { cn } from "@/lib/utils";
import { AthleteEditor } from "./athlete-editor";
import { useCarnivalAdmin } from "./admin-context";
import {
  DocumentReviewer,
  fileLabelKey,
  itemId,
  ReasonChips,
  type ReviewItem,
} from "./document-reviewer";
import { FilePreview, type FileKind } from "./document-preview";
import { useNow } from "./event-insights";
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

/** A file still waiting for a decision, shown large enough to judge and decided without opening anything. */
function PendingDocument({ item, label, born, registrationId, onOpen, refresh }: {
  item: ReviewItem;
  label: string;
  born: string;
  registrationId: string;
  onOpen: () => void;
  refresh: () => Promise<void>;
}) {
  const { t } = useEventsT();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const decide = async (accepted: boolean) => {
    if (busy || (!accepted && !reason.trim())) return;
    setBusy(true);
    try {
      await carnivalAction("reviewDocument", {
        id: registrationId,
        athleteId: item.athlete.athleteId,
        documentType: item.kind,
        decision: accepted ? "accepted" : "rejected",
        ...(accepted ? {} : { reason: reason.trim() }),
      });
      await refresh();
      toast.success(t("common.changeSaved"));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="space-y-2 rounded-xl border p-3">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onOpen} aria-label={`${t("rv.view")}: ${label}`} className="shrink-0 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <FilePreview kind={item.kind} fileKey={item.fileKey} label={label} fit="contain" className="h-16 w-20" />
        </button>
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="break-words text-sm font-medium">{label}</p>
            <p className="text-xs text-muted-foreground">{born}</p>
          </div>
          {!rejecting && (
            <div className="flex gap-2">
              <Button size="sm" disabled={busy} onClick={() => void decide(true)}>
                <CheckCircle2 aria-hidden="true" className="size-4" />
                {t("review.accept")}
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setRejecting(true)}>
                {t("review.reject")}
              </Button>
            </div>
          )}
        </div>
      </div>
      {rejecting && (
        <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void decide(false); }}>
          <ReasonChips value={reason} onPick={setReason} />
          <Input autoFocus aria-label={t("rv.rejectReason")} placeholder={t("rv.rejectReason")} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} />
          <div className="flex gap-2">
            <Button size="sm" type="submit" variant="destructive" disabled={busy || !reason.trim()}>
              <XCircle aria-hidden="true" className="size-4" />
              {t("rv.sendReject")}
            </Button>
            <Button size="sm" type="button" variant="ghost" disabled={busy} onClick={() => setRejecting(false)}>
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}

/** Set when entries are being checked one after another: where the run is limited to, and where it ends. */
export type CheckRun = { on: boolean; event: string; done: string };

/** Rows sit inside a frame so they read as belonging to the heading above it. */
const LIST = "divide-y overflow-hidden rounded-lg border bg-card";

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
  const now = useNow(60_000);
  const entry = workspace.registrations.find((r) => r.id === id);
  // The entries still waiting for a decision, so the next one can open after this one is decided or skipped.
  const waitingIds = reviewQueue(workspace.registrations, run.event || undefined);
  const nextId = nextInQueue(waitingIds, id);
  const endHref = run.done.startsWith("/events") ? run.done : origin.href;
  const goNext = () => {
    if (!run.on) {
      // Opened on its own: move to the next waiting entry, or stay here when there is none.
      if (nextId) router.push(registrationReviewHref(nextId, origin.href));
      return;
    }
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
  const readyToApprove = waiting.length === 0;
  const undecided = !inactive && entry.reviewStatus !== "approved";
  /** Files the organizer can accept or reject right now. */
  const pending = undecided
    ? waiting.filter((item) => item.athlete.athleteId && item.fileKey && item.kind !== "photo" && item.status !== "rejected")
    : [];
  const others = items.filter((item) => !pending.includes(item));
  const attention = undecided ? others.filter((item) => waiting.includes(item)) : [];
  const settled = others.filter((item) => !attention.includes(item));
  const solo = entry.athletes.length === 1 ? entry.athletes[0] : null;
  const toCheck = pending.length + attention.length;
  const rosterMin = rule?.rosterMin ?? 1;

  // Whether the athletes fit the category, so nobody has to work it out from a date of birth.
  const minAge = typeof rule?.minAge === "number" ? rule.minAge : null;
  const maxAge = typeof rule?.maxAge === "number" ? rule.maxAge : null;
  const range = minAge !== null && maxAge !== null
    ? t("rv.rangeBetween", { min: minAge, max: maxAge - 1 })
    : maxAge !== null ? t("rv.rangeUnder", { n: maxAge }) : minAge !== null ? t("rv.rangeOver", { n: minAge }) : "";
  const outsideAge = entry.athletes.filter((athlete) => {
    const age = ageOf(athlete);
    return age === null || (minAge !== null && age < minAge) || (maxAge !== null && age >= maxAge);
  });
  const genderRule = (rule?.genderRule ?? "").toLowerCase();
  const gendered = genderRule === "male" || genderRule === "female";
  const wrongGender = gendered ? entry.athletes.filter((athlete) => athlete.gender.toLowerCase() !== genderRule) : [];
  const names = (athletes: Athlete[]) => athletes.map(playerName).join(", ");
  // Only problems are flagged. A passing tick would read as if the documents had been verified.
  const problems: string[] = [];
  if (range && outsideAge.length > 0)
    problems.push(solo ? t("rv.ageBad", { age: ageOf(solo) ?? "?", range }) : t("rv.teamAgeBad", { count: outsideAge.length, names: names(outsideAge) }));
  if (wrongGender.length > 0)
    problems.push(solo ? t("rv.genderBad", { gender: status(genderRule) }) : t("rv.teamGenderBad", { count: wrongGender.length, names: names(wrongGender) }));
  const plain = (name: string) => name.toLowerCase().replace(/\s+/g, " ").trim();
  const guardian = solo ? plain(textValue(solo.guardianName)) : "";
  const contact = plain(entry.contactName ?? "");
  const namesDiffer = entry.contactRelationship === "parent_guardian" && Boolean(guardian && contact) && !guardian.includes(contact) && !contact.includes(guardian);

  const daysWaiting = entry.createdAt && now ? Math.max(0, Math.floor((now - Date.parse(entry.createdAt)) / 86_400_000)) : null;
  const free = !(entry.fee > 0 || payment.reference || payment.refundedAmount > 0 || payment.refundNeeded);

  const digits = (entry.contactMobile ?? "").replace(/\D/g, "");
  const needed = attention.filter((item) => item.kind !== "photo" || !item.fileKey).map((item) => t(fileLabelKey[item.kind]));
  const message = t("rv.waMessage", {
    name: entry.contactName || "",
    athlete: solo ? playerName(solo) : entry.name || names(entry.athletes),
    id: entry.id,
    category: eventLabel(entry.event),
  }) + (needed.length ? t("rv.waNeed", { list: [...new Set(needed)].join(", ") }) : "");
  const whatsapp = `https://wa.me/${digits.length === 10 ? "91" : ""}${digits}?text=${encodeURIComponent(message)}`;

  const approve = () =>
    run.on
      ? void approveNow()
      : setAction({
          action: "reviewRegistration",
          payload: { id, decision: "approve" },
          title: t("review.approveTitle"),
          description: t("review.approveDesc"),
          label: t("review.approveLabel"),
        });
  const reject = () =>
    setAction({
      action: "reviewRegistration",
      payload: { id, decision: "reject" },
      title: t("review.rejectTitle"),
      description: t("review.rejectDesc"),
      label: t("review.rejectLabel"),
      reason: true,
      destructive: true,
    });
  const withdraw = () =>
    setAction({
      action: "withdraw",
      payload: { id },
      title: t("review.withdrawTitle"),
      description: t("review.withdrawDesc"),
      label: t("review.withdrawLabel"),
      reason: true,
      destructive: true,
    });

  const documentRow = (item: ReviewItem, showAthlete = !solo) => {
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
        className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5 pl-3 pr-1.5 text-sm"
      >
        {kind === "photo" ? <ImageIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /> : <FileText aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
        <div className="min-w-0 flex-1 basis-32">
          <p className="break-words">
            <span>{label}</span>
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
      <header className="flex flex-wrap items-start gap-x-4 gap-y-2 border-b pb-3">
        {solo?.photo && (
          <button type="button" onClick={() => setViewing(items[0].id)} aria-label={`${t("rv.view")}: ${t("review.photo")}`} className="shrink-0 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
            <FilePreview kind="photo" fileKey={solo.photo} label={playerName(solo)} className="size-16" />
          </button>
        )}
        <div className="min-w-0 flex-1 basis-56 space-y-1">
          <p className="font-medium">
            {[eventLabel(entry.event), solo?.gender && status(solo.gender), solo && ageOf(solo) !== null && t("rv.age", { age: ageOf(solo)! })]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="text-xs text-muted-foreground">
            {[
              entry.id,
              entry.createdAt && date(entry.createdAt),
              undecided && daysWaiting !== null && (daysWaiting === 0 ? t("rv.today") : t("rv.waiting", { count: daysWaiting })),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {(problems.length > 0 || namesDiffer) && (
            <ul className="flex flex-wrap gap-1.5 pt-1">
              {problems.map((problem) => (
                <li key={problem} className="inline-flex items-center gap-1.5 rounded-full border border-status-warn/30 bg-status-warn/10 px-2.5 py-0.5 text-xs font-medium text-status-warn">
                  <AlertTriangle aria-hidden="true" className="size-3.5 shrink-0" />
                  {problem}
                </li>
              ))}
              {namesDiffer && (
                <li className="inline-flex items-center gap-1.5 rounded-full border border-status-warn/30 bg-status-warn/10 px-2.5 py-0.5 text-xs font-medium text-status-warn">
                  <AlertTriangle aria-hidden="true" className="size-3.5" />
                  {t("rv.namesDiffer")}
                </li>
              )}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <StateBadge value={entry.reviewStatus} />
          {!free && (
            <>
              <StateBadge
                value={entry.paymentStatus}
                label={`${entry.paymentStatus === "paid" ? status("paid") : `${t("review.payment")} ${status(entry.paymentStatus).toLowerCase()}`} · ${money(entry.fee)}`}
              />
              {payment.test && ["paid", "processing", "refunded"].includes(payment.state) && (
                <span className="text-amber-600 dark:text-amber-400">{t("pay.test")}</span>
              )}
            </>
          )}
          {inactive && (
            <span className="inline-flex items-center gap-1.5">
              <span className="text-muted-foreground">{t("rv.entryStatus")}</span>
              <StateBadge value={entry.reviewStatus === "rejected" ? "rejected" : entry.registrationStatus} />
            </span>
          )}
          {payment.refundNeeded && <span className="font-medium text-destructive">{t("pay.refundNeeded")}</span>}
        </div>
      </header>
      <div className="grid min-w-0 items-start gap-x-8 gap-y-5 xl:grid-cols-[minmax(0,2fr)_minmax(15rem,1fr)]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="registration-documents" className="space-y-2">
            <h2 id="registration-documents" ref={checklistHeading} tabIndex={-1} className="font-semibold">
              {t(toCheck ? "rv.toCheck" : "rv.documents")}{" "}
              <span className="ml-1 text-sm font-normal text-muted-foreground">{toCheck || items.length}</span>
            </h2>
            {pending.length > 0 && (
              <ul className="space-y-2">
                {pending.map((item) => (
                  <PendingDocument
                    key={item.id + item.fileKey}
                    item={item}
                    label={solo ? t(fileLabelKey[item.kind]) : `${t(fileLabelKey[item.kind])} · ${playerName(item.athlete)}`}
                    born={item.athlete.dob
                      ? [t("rv.born", { date: date(item.athlete.dob.slice(0, 10)) }), ageOf(item.athlete) !== null && t("rv.age", { age: ageOf(item.athlete)! })].filter(Boolean).join(" · ")
                      : t("rv.noDob")}
                    registrationId={id}
                    onOpen={() => setViewing(item.id)}
                    refresh={refresh}
                  />
                ))}
              </ul>
            )}
            {attention.length > 0 && <ul className={LIST}>{attention.map((item) => documentRow(item))}</ul>}
            {settled.length > 0 && (toCheck ? (
              <details className="group">
                <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1 text-sm text-muted-foreground [&::-webkit-details-marker]:hidden">
                  {t("rv.checked", { count: settled.length })}
                  <ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />
                </summary>
                <ul className={cn(LIST, "mt-1")}>{settled.map((item) => documentRow(item))}</ul>
              </details>
            ) : (
              <ul className={LIST}>{settled.map((item) => documentRow(item))}</ul>
            ))}
          </section>
          <section aria-labelledby="registration-athletes" className="space-y-2">
            <h2 id="registration-athletes" className="font-semibold">
              {t("athletes.title")}{" "}
              <span className="ml-1 text-sm font-normal text-muted-foreground">
                {entry.athletes.length}
              </span>
            </h2>
            <div className={LIST}>
              {entry.athletes.map((athlete, index) => {
                const age = ageOf(athlete);
                return (
                  <details key={athlete.athleteId || index} open={Boolean(solo)} className="group">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 py-1.5 pl-2 pr-3 text-sm [&::-webkit-details-marker]:hidden">
                      <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-[0.65rem] font-semibold text-primary">
                        {playerName(athlete).split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1 break-words">
                        <span>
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
                    <div className="space-y-3 border-t border-dashed py-3 pl-3 pr-3 sm:pl-11">
                      <div className="-ml-2.5 flex flex-wrap gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={inactive || !athlete.athleteId}
                          onClick={() => setEditing(athlete)}
                        >
                          <Pencil className="size-4" />
                          {t("review.edit")}
                        </Button>
                        {entry.athletes.length > rosterMin && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={inactive || !athlete.athleteId}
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
                        )}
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
                            <h3 className="mb-1 text-xs font-medium text-muted-foreground">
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
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
          {undecided && (
            <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-end gap-2 rounded-xl border bg-card p-3 shadow-lg">
              {pending.length === 0 && (
                <p role="status" className="mr-auto text-sm text-muted-foreground">
                  {readyToApprove ? t("rv.docsDone") : t("rv.docsLeft", { count: waiting.length })}
                </p>
              )}
              <Popover.Root>
                <Popover.Trigger asChild>
                  <Button size="sm" variant="ghost" aria-label={t("rv.more")}>
                    <Ellipsis className="size-4" />
                  </Button>
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Content align="end" sideOffset={6} className="z-50 max-w-64 space-y-1 rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-xl">
                    <Button size="sm" variant="ghost" className="w-full justify-start" disabled={hasDraw} onClick={withdraw}>
                      {t("review.withdrawLabel")}
                    </Button>
                    {hasDraw && <p className="px-3 pb-1 text-xs text-muted-foreground">{t("review.drawLock")}</p>}
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>
              {entry.reviewStatus === "pending_review" && (
                <Button size="sm" variant="outline" onClick={reject}>
                  {t("rv.rejectEntry")}
                </Button>
              )}
              {pending.length > 0 ? (
                <Button size="sm" onClick={() => setViewing(pending[0].id)}>
                  {t("rv.reviewDocs", { count: pending.length })}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Button>
              ) : (
                <Button size="sm" disabled={!readyToApprove || approving} title={!readyToApprove ? t("rv.approveBlocked") : undefined} onClick={approve}>
                  <CheckCircle2 aria-hidden="true" className="size-4" />
                  {t(nextId ? "rv.approveNext" : "review.approveLabel")}
                </Button>
              )}
            </div>
          )}
        </div>

        <aside className="min-w-0 space-y-3 xl:border-l xl:pl-5">
          <section>
            <h2 className="mb-2 font-semibold">{t("review.contact")}</h2>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
              <dt className="sr-only">{t("review.contact")}</dt>
              <dd className="col-span-2 break-words font-medium">
                {entry.contactName || t("common.notProvided")}
                {entry.contactRelationship && (
                  <span className="font-normal text-muted-foreground"> · {status(entry.contactRelationship)}</span>
                )}
              </dd>
              <dt className="text-muted-foreground">{t("field.mobile")}</dt>
              <dd className="break-words">{entry.contactMobile || t("common.notProvided")}</dd>
              {entry.contactEmail && (
                <>
                  <dt className="text-muted-foreground">{t("rv.email")}</dt>
                  <dd className="break-all">{entry.contactEmail}</dd>
                </>
              )}
            </dl>
            {digits.length >= 10 && (
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="outline" asChild>
                  <a href={`tel:${digits}`}>
                    <Phone aria-hidden="true" className="size-4" />
                    {t("rv.call")}
                  </a>
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <a href={whatsapp} target="_blank" rel="noopener noreferrer">
                    <MessageCircle aria-hidden="true" className="size-4" />
                    {t("rv.whatsapp")}
                  </a>
                </Button>
              </div>
            )}
          </section>
          {!free && (
            <section className="border-t pt-3">
              <h2 className="mb-2 font-semibold">{t("review.payment")}</h2>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                <dt className="text-muted-foreground">{t("review.fee")}</dt>
                <dd className="font-medium">{money(entry.fee)}</dd>
                {payment.reference && (
                  <>
                    <dt className="text-muted-foreground">{t("review.paymentRef")}</dt>
                    <dd className="break-all font-mono text-xs leading-5">{payment.reference}</dd>
                  </>
                )}
                {payment.refundedAmount > 0 && (
                  <>
                    <dt className="sr-only">{t("review.payment")}</dt>
                    <dd className="col-span-2">{t("pay.refunded", { amount: money(payment.refundedAmount) })}</dd>
                  </>
                )}
              </dl>
              {entry.paymentInfo && entry.fee > 0 && (payment.refundNeeded || ["due", "processing", "failed"].includes(payment.state)) && (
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
          )}
          {/* While the entry is waiting, this sits in the action bar's menu. */}
          {!undecided && !inactive && (
            <div className="border-t pt-2">
              {hasDraw ? (
                <p className="text-sm text-muted-foreground">{t("review.drawLock")}</p>
              ) : (
                <Button size="sm" variant="ghost" onClick={withdraw}>{t("review.withdrawLabel")}</Button>
              )}
            </div>
          )}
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
          suggestions={action.payload.decision === "reject" ? (["age", "gender", "docs", "duplicate"] as const).map((key) => t(`rv.entryReason.${key}`)) : undefined}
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
            if (action.action === "reviewRegistration") goNext();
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
