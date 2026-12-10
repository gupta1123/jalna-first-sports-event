"use client";

import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  carnivalAction,
  errorMessage,
  privateFileUrl,
} from "@/lib/carnival/api";
import { ageOn, playerName, textValue } from "@/lib/carnival/model";
import type { Athlete } from "@/lib/carnival/types";
import { ReplaceAthleteFile } from "./athlete-editor";
import { FilePreview, type FileKind } from "./document-preview";
import { StateBadge } from "./shared";
import { useEventsT } from "./i18n";

/** One photo or document on an athlete's checklist. */
export type ReviewItem = {
  id: string;
  athlete: Athlete;
  kind: FileKind;
  fileKey?: string;
  status: string;
  reason?: string;
};

/** Ready-made reasons for turning a file down; the participant reads the one chosen. */
export function ReasonChips({ value, onPick }: { value: string; onPick: (reason: string) => void }) {
  const { t } = useEventsT();
  return (
    <div className="flex flex-wrap gap-1.5">
      {(["blurry", "wrong", "dob", "name"] as const).map((key) => {
        const text = t(`rv.reason.${key}`);
        return (
          <button
            key={key}
            type="button"
            aria-pressed={value === text}
            onClick={() => onPick(text)}
            className="rounded-full border px-2.5 py-1 text-left text-xs hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10"
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}

export const itemId = (athleteId: string, kind: FileKind) =>
  `${athleteId}:${kind}`;

export const fileLabelKey: Record<FileKind, string> = {
  photo: "review.photo",
  age_proof: "col.ageProof",
  guardian_consent: "col.guardianConsent",
};

export function DocumentReviewer({
  items,
  activeId,
  onActive,
  onClose,
  returnFocus,
  registrationId,
  inactive,
  referenceDate,
  minAge,
  maxAge,
  refresh,
}: {
  items: ReviewItem[];
  activeId: string;
  onActive: (id: string) => void;
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
  registrationId: string;
  inactive: boolean;
  referenceDate: string;
  minAge?: number | null;
  maxAge?: number | null;
  refresh: () => Promise<void>;
}) {
  const { t, date, status } = useEventsT();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const index = Math.max(
    0,
    items.findIndex((item) => item.id === activeId),
  );
  const item = items[index];
  if (!item) return null;
  const { athlete } = item;
  const isPhoto = item.kind === "photo";
  const label = t(fileLabelKey[item.kind]);
  const replaceKind = {
    age_proof: "age-proof",
    guardian_consent: "guardian-consent",
    photo: "photo",
  } as const;
  const age = ageOn(athlete.dob.slice(0, 10), referenceDate);
  const hasMin = typeof minAge === "number";
  const hasMax = typeof maxAge === "number";
  const range =
    hasMin && hasMax
      ? t("rv.rangeBetween", { min: minAge, max: maxAge - 1 })
      : hasMax
        ? t("rv.rangeUnder", { n: maxAge })
        : hasMin
          ? t("rv.rangeOver", { n: minAge })
          : "";
  const within =
    age !== null && (!hasMin || age >= minAge) && (!hasMax || age < maxAge);
  const ageLine =
    age === null
      ? ""
      : t(!range ? "rv.ageOnly" : within ? "rv.ageOk" : "rv.ageOut", {
          age,
          date: date(referenceDate),
          range,
        });

  const showItem = (id: string) => {
    setRejecting(false);
    setReason("");
    setError("");
    onActive(id);
    title.current?.focus();
  };
  const go = (next: number) => showItem(items[(next + items.length) % items.length].id);
  const decide = async (accepted: boolean) => {
    if (!item.fileKey || busy || (!accepted && !reason.trim())) return;
    setBusy(true);
    setError("");
    try {
      await carnivalAction("reviewDocument", {
        id: registrationId,
        athleteId: athlete.athleteId,
        documentType: item.kind,
        decision: accepted ? "accepted" : "rejected",
        ...(accepted ? {} : { reason: reason.trim() }),
      });
      await refresh();
      toast.success(t("common.changeSaved"));
      // Move on to whatever still needs a decision.
      const waiting = items.filter(
        (other) =>
          other.id !== item.id &&
          other.fileKey &&
          other.kind !== "photo" &&
          other.status !== "accepted" &&
          other.status !== "rejected",
      );
      const after =
        waiting.find((other) => items.indexOf(other) > index) ?? waiting[0];
      setRejecting(false);
      setReason("");
      if (after) showItem(after.id);
      else if (accepted) onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open onOpenChange={(open) => !open && !busy && onClose()}>
      <SheetContent
        className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-xl"
        onCloseAutoFocus={(event) => {
          const target = returnFocus();
          if (target) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <SheetHeader className="space-y-1 border-b pr-12">
          <p className="text-xs text-muted-foreground">
            {t("rv.panelOf", { n: index + 1, total: items.length })}
          </p>
          <SheetTitle ref={title} tabIndex={-1} className="flex flex-wrap items-center gap-2">
            {playerName(athlete)} · {label}
            {item.fileKey && !isPhoto && <StateBadge value={item.status} />}
          </SheetTitle>
          <SheetDescription className="sr-only">
            {label} · {playerName(athlete)}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-4 p-4">
          {item.fileKey ? (
            <>
              <FilePreview
                key={item.id + item.fileKey}
                kind={item.kind}
                fileKey={item.fileKey}
                label={`${label} · ${playerName(athlete)}`}
                fit="contain"
                className="h-[min(46dvh,25rem)] w-full"
              />
              <a
                href={privateFileUrl(item.kind, item.fileKey)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm underline underline-offset-4"
              >
                <ExternalLink className="size-3.5" />
                {t("rv.openFile")}
              </a>
            </>
          ) : (
            <p className="text-sm font-medium text-status-warn">{t("rv.missing")}</p>
          )}

          <dl className="grid gap-3 rounded-lg border p-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{t("field.dob")}</dt>
              <dd className="mt-0.5">{date(athlete.dob.slice(0, 10))}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("field.gender")}</dt>
              <dd className="mt-0.5">{status(athlete.gender)}</dd>
            </div>
            {ageLine && (
              <div className="sm:col-span-2">
                <dd
                  className={
                    range && !within
                      ? "font-medium text-destructive"
                      : undefined
                  }
                >
                  {ageLine}
                </dd>
              </div>
            )}
            {item.kind === "guardian_consent" && (
              <div className="sm:col-span-2">
                <dd>
                  {t("rv.guardianOf", {
                    name:
                      textValue(athlete.guardianName) ||
                      t("common.notProvided"),
                  })}
                  {textValue(athlete.guardianMobile)
                    ? ` · ${textValue(athlete.guardianMobile)}`
                    : ""}
                </dd>
              </div>
            )}
          </dl>

          {item.reason && (
            <p className="text-sm text-destructive">{item.reason}</p>
          )}

          {item.fileKey && (isPhoto ? (
            <p className="text-sm text-muted-foreground">{t("rv.photoNote")}</p>
          ) : (
            !inactive && (
              <div className="space-y-3">
                {rejecting ? (
                  <div className="space-y-2">
                    <label
                      htmlFor="reject-reason"
                      className="text-sm font-medium"
                    >
                      {t("rv.rejectReason")}
                    </label>
                    <ReasonChips value={reason} onPick={setReason} />
                    <Textarea
                      id="reject-reason"
                      autoFocus
                      value={reason}
                      maxLength={1000}
                      onChange={(event) => setReason(event.target.value)}
                    />
                    <div className="flex gap-2">
                      <Button
                        variant="destructive"
                        disabled={busy || !reason.trim()}
                        onClick={() => decide(false)}
                      >
                        <XCircle className="size-4" />
                        {t("rv.sendReject")}
                      </Button>
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => setRejecting(false)}
                      >
                        {t("common.cancel")}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Button
                      disabled={busy || item.status === "accepted"}
                      onClick={() => decide(true)}
                    >
                      <CheckCircle2 className="size-4" />
                      {t("review.accept")}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy || item.status === "rejected"}
                      onClick={() => setRejecting(true)}
                    >
                      {t("review.reject")}
                    </Button>
                  </div>
                )}
              </div>
            )
          ))}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          {!inactive && athlete.athleteId && !item.fileKey && (
            <ReplaceAthleteFile
              key={item.id}
              athlete={athlete}
              registrationId={registrationId}
              kind={replaceKind[item.kind]}
              admin
              onSaved={refresh}
            />
          )}
          {!inactive && athlete.athleteId && item.fileKey && (
            <details key={item.id} className="rounded-lg border p-3">
              <summary className="cursor-pointer text-sm">
                {t("rv.replace")}
              </summary>
              <div className="mt-3">
                <ReplaceAthleteFile
                  athlete={athlete}
                  registrationId={registrationId}
                  kind={replaceKind[item.kind]}
                  admin
                  onSaved={refresh}
                />
              </div>
            </details>
          )}
        </div>

        {items.length > 1 && (
          <div className="mt-auto flex items-center justify-between gap-2 border-t p-4">
            <Button variant="outline" disabled={busy} onClick={() => go(index - 1)}>
              <ArrowLeft className="size-4" />
              {t("rv.prev")}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => go(index + 1)}>
              {t("rv.nextDoc")}
              <ArrowRight className="size-4" />
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
