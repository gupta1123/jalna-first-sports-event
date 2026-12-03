"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { Pencil, Printer, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  carnivalSWRConfig,
  getCarnivalMe,
  privateFileUrl,
} from "@/lib/carnival/api";
import { dateLabel, paymentOf, playerName } from "@/lib/carnival/model";
import type { Athlete, CarnivalRegistration } from "@/lib/carnival/types";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { AthleteEditor, ReplaceAthleteFile } from "./athlete-editor";
import { FilePreview, type FileKind } from "./document-preview";
import { PaymentPanel } from "./payment-panel";
import { Busy, Empty, ErrorPanel, StateBadge } from "./shared";

type Tone = "bad" | "warn" | "info" | "ok" | "muted";
const TONE_CLASS: Record<Tone, string> = {
  bad: "border-destructive/40 bg-destructive/5",
  warn: "border-amber-500/40 bg-amber-500/5",
  info: "border-border bg-muted/30",
  ok: "border-emerald-500/40 bg-emerald-500/5",
  muted: "border-border bg-muted/30",
};

/** The one thing a person should know or do about this entry, in plain words. */
function nextStep(
  entry: CarnivalRegistration,
  inactive: boolean,
  needsPayment: boolean,
): { tone: Tone; title: string; body: string } {
  if (inactive)
    return {
      tone: "muted",
      title: "This entry is no longer active",
      body: "Contact the organizers if you need help. A refund is not issued automatically.",
    };
  const rejected = entry.athletes.flatMap((athlete) =>
    (
      [
        ["age proof", athlete.ageProofReview],
        ["guardian consent", athlete.guardianConsentReview],
      ] as const
    )
      .filter(([, review]) => review?.status === "rejected")
      .map(([label]) =>
        entry.athletes.length > 1
          ? `${playerName(athlete)}'s ${label}`
          : `The ${label}`,
      ),
  );
  if (rejected.length)
    return {
      tone: "bad",
      title: `${rejected.join(" and ")} ${rejected.length > 1 ? "were" : "was"} rejected`,
      body: "Upload a clearer file below. The organizers will check it again.",
    };
  if (entry.reviewStatus !== "approved")
    return {
      tone: "info",
      title: "Under review",
      body: needsPayment
        ? "An organizer is checking your documents. You can pay the fee now. Payment and approval are separate."
        : "An organizer is checking your documents. The result will show here.",
    };
  if (needsPayment)
    return {
      tone: "warn",
      title: "Approved. Pay the fee to join the draw",
      body: "Your documents are accepted. The entry joins the draw once the fee is paid.",
    };
  return {
    tone: "ok",
    title: "You're in",
    body: "Your entry is approved. Check the fixtures for your reporting time.",
  };
}

type Replacing = { athlete: Athlete; kind: FileKind };
const FILE_LABEL: Record<FileKind, string> = {
  photo: "Photo",
  age_proof: "Age proof",
  guardian_consent: "Guardian consent",
};

function DocumentTile({
  athlete,
  kind,
  fileKey,
  review,
  canChange,
  onReplace,
}: {
  athlete: Athlete;
  kind: FileKind;
  fileKey?: string;
  review?: { status?: string; reason?: string };
  canChange: boolean;
  onReplace: () => void;
}) {
  const label = FILE_LABEL[kind];
  const accepted = review?.status === "accepted";
  return (
    <div className="flex items-start gap-3 rounded-lg border p-3">
      <FilePreview
        kind={kind}
        fileKey={fileKey}
        label={`${label} · ${playerName(athlete)}`}
        className="size-20 shrink-0"
      />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">{label}</p>
          {kind === "photo" ? (
            <span className="text-xs text-muted-foreground">
              {fileKey ? "Added" : "Not added yet"}
            </span>
          ) : (
            <StateBadge value={review?.status || "pending"} />
          )}
        </div>
        {review?.reason && (
          <p className="text-sm text-destructive">{review.reason}</p>
        )}
        <div className="no-print flex flex-wrap items-center gap-3 text-sm">
          {fileKey && (
            <a
              className="underline underline-offset-4"
              href={privateFileUrl(kind, fileKey)}
              target="_blank"
              rel="noopener noreferrer"
            >
              View
            </a>
          )}
          {canChange && !accepted && athlete.athleteId && (
            <Button
              size="sm"
              variant={review?.status === "rejected" ? "default" : "outline"}
              onClick={onReplace}
            >
              {fileKey ? "Replace" : "Add"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function EntryDetail({
  entry,
  refresh,
}: {
  entry: CarnivalRegistration;
  refresh: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<Athlete | null>(null);
  const [replacing, setReplacing] = useState<Replacing | null>(null);
  const inactive =
    entry.reviewStatus === "rejected" ||
    ["rejected", "withdrawn", "cancelled", "expired"].includes(
      entry.registrationStatus,
    );
  const payment = paymentOf(entry);
  const needsPayment = !inactive && !["free", "paid"].includes(payment.state);
  const editable = !inactive;
  const step = nextStep(entry, inactive, needsPayment);
  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold">
                {entry.name ||
                  entry.athletes.map(playerName).join(" & ") ||
                  "Your registration"}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {entry.event.replace("|", " · ")} ·{" "}
                <span className="font-mono">{entry.id}</span>
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted-foreground">Review</span>
                <StateBadge value={entry.reviewStatus} />
                {entry.fee > 0 && (
                  <>
                    <span className="ml-2 text-muted-foreground">Payment</span>
                    <StateBadge value={entry.paymentStatus} />
                  </>
                )}
                {inactive && (
                  <StateBadge
                    value={
                      entry.reviewStatus === "rejected"
                        ? "rejected"
                        : entry.registrationStatus
                    }
                  />
                )}
              </div>
            </div>
            <Button
              variant="outline"
              className="no-print"
              onClick={() => window.print()}
            >
              <Printer className="size-4" />
              Print summary
            </Button>
          </div>
          <div className={`rounded-lg border p-4 ${TONE_CLASS[step.tone]}`}>
            <p className="font-medium">{step.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {step.body}
            </p>
          </div>
          <PaymentPanel entry={entry} refresh={refresh} />
        </CardContent>
      </Card>
      {entry.athletes.map((athlete, index) => (
        <Card key={athlete.athleteId || index}>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-lg">
                {index + 1}. {playerName(athlete)}
              </CardTitle>
              {editable && athlete.athleteId && (
                <Button
                  variant="outline"
                  className="no-print"
                  size="sm"
                  onClick={() => setEditing(athlete)}
                >
                  <Pencil className="size-4" />
                  Correct details
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {dateLabel(athlete.dob.slice(0, 10))} · {athlete.gender} ·{" "}
              {athlete.mobile}
              {athlete.captain === true ? " · Captain" : ""}
              {athlete.substitute === true ? " · Substitute" : ""}
            </p>
            <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <DocumentTile
                athlete={athlete}
                kind="photo"
                fileKey={athlete.photo}
                canChange={editable}
                onReplace={() => setReplacing({ athlete, kind: "photo" })}
              />
              <DocumentTile
                athlete={athlete}
                kind="age_proof"
                fileKey={athlete.ageProofKey}
                review={athlete.ageProofReview}
                canChange={editable}
                onReplace={() => setReplacing({ athlete, kind: "age_proof" })}
              />
              {athlete.guardianConsentKey && (
                <DocumentTile
                  athlete={athlete}
                  kind="guardian_consent"
                  fileKey={athlete.guardianConsentKey}
                  review={athlete.guardianConsentReview}
                  canChange={editable}
                  onReplace={() =>
                    setReplacing({ athlete, kind: "guardian_consent" })
                  }
                />
              )}
            </div>
          </CardContent>
        </Card>
      ))}
      {replacing && (
        <Sheet open onOpenChange={(open) => !open && setReplacing(null)}>
          <SheetContent className="w-full sm:max-w-md">
            <SheetHeader>
              <SheetTitle>
                {replacing.athlete[
                  replacing.kind === "photo"
                    ? "photo"
                    : replacing.kind === "age_proof"
                      ? "ageProofKey"
                      : "guardianConsentKey"
                ]
                  ? "Replace"
                  : "Add"}{" "}
                {FILE_LABEL[replacing.kind].toLowerCase()}
              </SheetTitle>
              <SheetDescription>
                {playerName(replacing.athlete)} ·{" "}
                {replacing.kind === "photo"
                  ? "A clear photo of the face. JPG, PNG or WebP."
                  : "A clear, readable copy. PDF, JPG or PNG, up to 8 MB."}{" "}
                The organizers will check the new file.
              </SheetDescription>
            </SheetHeader>
            <div className="p-4">
              <ReplaceAthleteFile
                athlete={replacing.athlete}
                registrationId={entry.id}
                kind={
                  replacing.kind === "photo"
                    ? "photo"
                    : replacing.kind === "age_proof"
                      ? "age-proof"
                      : "guardian-consent"
                }
                onSaved={async () => {
                  await refresh();
                  setReplacing(null);
                }}
              />
            </div>
          </SheetContent>
        </Sheet>
      )}
      {editing && (
        <AthleteEditor
          key={editing.athleteId}
          athlete={editing}
          registrationId={entry.id}
          admin={false}
          onSaved={refresh}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

export function MyRegistrations({ id }: { id?: string }) {
  const router = useRouter();
  const me = useSWR("carnival-me", getCarnivalMe, carnivalSWRConfig);
  if (me.error)
    return (
      <ErrorPanel
        error={me.error}
        loginPath={
          id
            ? `/sports-fest/my-registrations/${id}`
            : "/sports-fest/my-registrations"
        }
        retry={() => me.mutate()}
      />
    );
  if (!me.data) return <Busy />;
  const refresh = async () => {
    await me.mutate();
  };
  const entry = id
    ? me.data.registrations.find((registration) => registration.id === id)
    : undefined;
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        {id ? (
          <Link
            className="text-sm underline underline-offset-4"
            href="/sports-fest/my-registrations"
          >
            All my registrations
          </Link>
        ) : (
          <h1 className="text-2xl font-semibold tracking-tight">
            My registrations
          </h1>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={refresh}>
            <RefreshCw className="size-4" />
            Refresh status
          </Button>
          <Button
            onClick={() => {
              try {
                sessionStorage.removeItem(
                  `jalna-sports-draft:${me.data?.account.id}`,
                );
              } catch {
                /* New entry still works without storage. */
              }
              router.push("/sports-fest/register");
            }}
          >
            Start a new entry
          </Button>
        </div>
      </div>
      {id ? (
        entry ? (
          <EntryDetail entry={entry} refresh={refresh} />
        ) : (
          <Empty
            title="Registration not found"
            description="Only entries belonging to your signed-in My Jalna account are shown. Refresh if you just submitted."
          />
        )
      ) : !me.data.registrations.length ? (
        <Empty
          title="No registrations yet"
          description="Your individual, doubles, and team entries will appear here after submission."
        >
          <Button asChild>
            <Link href="/sports-fest/register">Register for a sport</Link>
          </Button>
        </Empty>
      ) : (
        <div className="grid gap-4">
          {me.data.registrations.map((registration) => (
            <Card key={registration.id}>
              <CardContent className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <h2 className="font-semibold">
                    <Link
                      className="underline-offset-4 hover:underline"
                      href={`/sports-fest/my-registrations/${encodeURIComponent(registration.id)}`}
                    >
                      {registration.name ||
                        registration.athletes.map(playerName).join(" & ") ||
                        registration.id}
                    </Link>
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {registration.event.replace("|", " · ")} ·{" "}
                    {registration.athletes.length} athlete(s)
                  </p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {registration.id}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <StateBadge value={registration.reviewStatus} />
                    <StateBadge value={registration.paymentStatus} />
                    <StateBadge value={registration.registrationStatus} />
                  </div>
                </div>
                <Button variant="outline" asChild>
                  <Link
                    href={`/sports-fest/my-registrations/${encodeURIComponent(registration.id)}`}
                  >
                    View entry
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
