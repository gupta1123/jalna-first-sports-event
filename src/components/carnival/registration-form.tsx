"use client";

import { PrizeSummary } from "./prize-summary";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import { Check, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  carnivalAction,
  CarnivalError,
  carnivalSWRConfig,
  errorMessage,
  getCarnivalMe,
  getPublicCarnival,
  getRegistrationPolicy,
  privateFileUrl,
  requestCarnival,
  uploadCarnivalFile,
} from "@/lib/carnival/api";
import {
  ageOn,
  blankPlayer,
  categoryAvailable,
  categoryFeeText,
  feeIsPending,
  FEE_PENDING_TEXT,
  dateLabel,
  draftForCategory,
  GUARDIAN_RELATIONSHIPS,
  money,
  playerName,
  playerPayload,
  restorePlayer,
  validateDraft,
} from "@/lib/carnival/model";
import type {
  CategoryRule,
  PlayerDraft,
  RegistrationDraft,
} from "@/lib/carnival/types";
import { Busy, Empty, ErrorPanel, Field, NativeSelect } from "./shared";
import { registrationClosedCopy } from "@/lib/carnival/stage-copy";

function UploadField({
  label,
  resource,
  value,
  onUploaded,
  disabled,
}: {
  label: string;
  resource: "photos" | "age-proofs" | "guardian-consents";
  value: string;
  onUploaded: (key: string) => void;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="grid gap-2">
      <label className="text-sm font-medium">
        {label}
        <Input
          type="file"
          className="mt-2"
          disabled={busy || disabled}
          accept={
            resource === "photos"
              ? "image/jpeg,image/png,image/webp"
              : "application/pdf,image/jpeg,image/png"
          }
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            const allowed =
              resource === "photos"
                ? ["image/jpeg", "image/png", "image/webp"]
                : ["application/pdf", "image/jpeg", "image/png"];
            if (!allowed.includes(file.type) || file.size > 8 * 1024 * 1024) {
              setError("Choose a supported file no larger than 8 MB.");
              event.target.value = "";
              return;
            }
            setBusy(true);
            setError("");
            try {
              const result = await uploadCarnivalFile(resource, file);
              onUploaded(result.key);
            } catch (err) {
              setError(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {busy && (
        <p
          className="flex items-center gap-2 text-xs text-muted-foreground"
          role="status"
        >
          <Loader2 className="size-3 animate-spin" />
          Uploading…
        </p>
      )}
      {value && (
        <a
          className="flex items-center gap-2 text-sm underline underline-offset-4"
          target="_blank"
          rel="noopener noreferrer"
          href={privateFileUrl(
            resource === "photos"
              ? "photo"
              : resource === "age-proofs"
                ? "age_proof"
                : "guardian_consent",
            value,
          )}
        >
          <Check className="size-4" />
          Uploaded · View file
        </a>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function PlayerFields({
  player,
  category,
  index,
  update,
  remove,
  removable,
  disabled,
}: {
  player: PlayerDraft;
  category: CategoryRule;
  index: number;
  update: (changes: Partial<PlayerDraft>) => void;
  remove: () => void;
  removable: boolean;
  disabled: boolean;
}) {
  const age = ageOn(player.dob, category.ageReferenceDate ?? "");
  const minor = age !== null && age < 18;
  const set = (key: keyof PlayerDraft, value: string | boolean) =>
    update({ [key]: value });
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-lg">
            Athlete {index + 1}
            {player.first ? ` · ${playerName(player)}` : ""}
          </CardTitle>
          {removable && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              aria-label={`Remove athlete ${index + 1}`}
              onClick={remove}
            >
              <Trash2 className="size-4" />
              Remove
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="First name" required>
            <Input
              autoComplete="given-name"
              required
              value={player.first}
              onChange={(e) => set("first", e.target.value)}
              disabled={disabled}
            />
          </Field>
          <Field label="Last name" required>
            <Input
              autoComplete="family-name"
              required
              value={player.last}
              onChange={(e) => set("last", e.target.value)}
              disabled={disabled}
            />
          </Field>
          <Field label="Athlete mobile" required>
            <Input
              type="tel"
              inputMode="tel"
              required
              value={player.mobile}
              onChange={(e) => set("mobile", e.target.value)}
              disabled={disabled}
            />
          </Field>
          <Field
            label="Date of birth"
            required
            hint={
              category.maxAge
                ? `Must be under ${category.maxAge} on ${dateLabel(category.ageReferenceDate)}.`
                : `Age is measured on ${dateLabel(category.ageReferenceDate)}.`
            }
          >
            <Input
              type="date"
              required
              max={category.ageReferenceDate}
              value={player.dob}
              onChange={(e) => set("dob", e.target.value)}
              onInput={(e) => set("dob", e.currentTarget.value)}
              onBlur={(e) => set("dob", e.currentTarget.value)}
              disabled={disabled}
            />
          </Field>
          <Field label="Gender" required>
            <NativeSelect
              label={`Athlete ${index + 1} gender`}
              value={player.gender}
              onChange={(value) => set("gender", value)}
              disabled={disabled}
            >
              <option value="">Select gender</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </NativeSelect>
          </Field>
          <Field label="School / club" required={category.schoolRequired}>
            <Input
              required={category.schoolRequired}
              value={player.school}
              onChange={(e) => set("school", e.target.value)}
              disabled={disabled}
            />
          </Field>
          {(category.entryType === "team" || category.teamRequired) && (
            <Field label="Team affiliation" required={category.teamRequired}>
              <Input
                required={category.teamRequired}
                value={player.team}
                onChange={(e) => set("team", e.target.value)}
                disabled={disabled}
              />
            </Field>
          )}
        </div>
        {category.entryType === "team" && (
          <div className="flex flex-wrap gap-6 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-primary"
                checked={player.captain}
                onChange={(e) => set("captain", e.target.checked)}
                disabled={disabled}
              />
              Team captain
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-primary"
                checked={player.substitute}
                onChange={(e) => set("substitute", e.target.checked)}
                disabled={disabled}
              />
              Substitute
            </label>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <UploadField
            label="Athlete photo (JPEG, PNG, WebP)"
            resource="photos"
            value={player.photo}
            onUploaded={(key) => set("photo", key)}
            disabled={disabled}
          />
          <UploadField
            label="Age proof (PDF, JPEG, PNG)"
            resource="age-proofs"
            value={player.ageProofKey}
            onUploaded={(key) => set("ageProofKey", key)}
            disabled={disabled}
          />
        </div>
        {minor && (
          <fieldset
            className="space-y-4 rounded-lg border bg-muted/30 p-4"
            disabled={disabled}
          >
            <legend className="px-2 text-sm font-semibold">
              Guardian consent · Athlete is under 18
            </legend>
            <p className="text-sm text-muted-foreground">
              A separate guardian consent document is needed for this athlete,
              even when a captain or coach submits the team.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Guardian full name" required>
                <Input
                  value={player.guardianName}
                  onChange={(e) => set("guardianName", e.target.value)}
                />
              </Field>
              <Field label="Relationship to athlete" required>
                <NativeSelect
                  label={`Athlete ${index + 1} guardian relationship`}
                  value={player.guardianRelationship}
                  onChange={(value) => set("guardianRelationship", value)}
                  disabled={disabled}
                >
                  <option value="">Select relationship</option>
                  {GUARDIAN_RELATIONSHIPS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Guardian mobile" required>
                <Input
                  type="tel"
                  value={player.guardianMobile}
                  onChange={(e) => set("guardianMobile", e.target.value)}
                />
              </Field>
              <Field label="Emergency contact mobile" required>
                <Input
                  type="tel"
                  value={player.emergencyContact}
                  onChange={(e) => set("emergencyContact", e.target.value)}
                />
              </Field>
            </div>
            <UploadField
              label="Guardian consent document"
              resource="guardian-consents"
              value={player.guardianConsentKey}
              onUploaded={(key) => set("guardianConsentKey", key)}
              disabled={disabled}
            />
            <label className="flex items-start gap-3 text-sm leading-relaxed">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-primary mt-1"
                checked={player.guardianConsent}
                onChange={(e) => set("guardianConsent", e.target.checked)}
              />
              I confirm that this athlete’s parent or legal guardian has given
              consent, as recorded in the uploaded document.
            </label>
          </fieldset>
        )}
      </CardContent>
    </Card>
  );
}

export function CarnivalRegistrationForm({
  initialEvent = "",
}: {
  initialEvent?: string;
}) {
  const router = useRouter();
  const info = useSWR("carnival-public", getPublicCarnival, carnivalSWRConfig);
  const me = useSWR("carnival-me", getCarnivalMe, carnivalSWRConfig);
  const policy = useSWR(
    me.data ? "carnival-policy" : null,
    getRegistrationPolicy,
    carnivalSWRConfig,
  );
  const relationships = useSWR(
    me.data ? "carnival-relationships" : null,
    () =>
      requestCarnival<{
        contactRelationships: Array<{ value: string; label: string }>;
      }>("/contact-relationships"),
    carnivalSWRConfig,
  );
  const [draft, setDraft] = useState<RegistrationDraft>({
    event: initialEvent,
    name: "",
    contactRelationship: "",
    players: [],
    consent: false,
    consentVersion: "",
  });
  const [consent, setConsent] = useState(false);
  const [acceptedVersion, setAcceptedVersion] = useState("");
  const [step, setStep] = useState(1);
  const [loaded, setLoaded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const submitLock = useRef(false);
  const restoredFor = useRef("");
  const draftKey = me.data?.account.id
    ? `jalna-sports-draft:${me.data.account.id}`
    : "";
  const categories =
    info.data?.sports.flatMap((sport) => sport.categories) ?? [];
  const category = categories.find((item) => item.event === draft.event);
  useEffect(() => {
    if (!draftKey || !info.data) return;
    // Once per visit: a background refresh must not undo a category chosen since.
    const visit = `${draftKey}|${initialEvent}`;
    if (restoredFor.current === visit) return;
    restoredFor.current = visit;
    let restored: RegistrationDraft | undefined;
    let wasUncertain = false;
    try {
      const saved = JSON.parse(sessionStorage.getItem(draftKey) ?? "null");
      if (
        saved?.draft &&
        typeof saved.draft.event === "string" &&
        Array.isArray(saved.draft.players)
      ) {
        restored = saved.draft;
        wasUncertain = saved.uncertain === true;
        setUncertain(wasUncertain);
      }
    } catch {
      /* Storage may be disabled. The current form still works. */
    }
    // The category in the link the visitor followed wins over the one in a saved draft.
    const linked = info.data.sports
      .flatMap((sport) => sport.categories)
      .find((item) => item.event === initialEvent);
    if (restored) {
      const saved = {
        ...restored,
        players: restored.players.map(restorePlayer),
      };
      setDraft(
        linked &&
          categoryAvailable(linked) &&
          !wasUncertain &&
          saved.event !== linked.event
          ? draftForCategory(saved, linked)
          : saved,
      );
    } else if (linked) {
      setDraft((previous) => draftForCategory(previous, linked));
    }
    setLoaded(true);
  }, [draftKey, info.data, initialEvent]);
  useEffect(() => {
    if (loaded && draftKey) {
      try {
        sessionStorage.setItem(draftKey, JSON.stringify({ draft, uncertain }));
      } catch {
        /* Retain in-memory inputs if storage is full. */
      }
    }
  }, [draft, draftKey, loaded, uncertain]);
  const currentPolicyVersion = policy.data?.consentPolicyVersion ?? "";
  const acceptedCurrentPolicy =
    consent && acceptedVersion === currentPolicyVersion;
  if (info.error || me.error || policy.error || relationships.error)
    return (
      <ErrorPanel
        error={info.error ?? me.error ?? policy.error ?? relationships.error}
        loginPath={`/sports-fest/register${initialEvent ? `?event=${encodeURIComponent(initialEvent)}` : ""}`}
        retry={() => {
          info.mutate();
          me.mutate();
          policy.mutate();
          relationships.mutate();
        }}
      />
    );
  if (!info.data || !me.data || !policy.data || !relationships.data || !loaded)
    return <Busy label="Preparing your registration…" />;
  if (info.data.event.registration?.status !== "open") {
    const copy = registrationClosedCopy(info.data.event.stage);
    return (
      <Empty
        title={copy.title}
        description={`${copy.hint ? `${copy.hint} ` : ""}Registration dates: ${dateLabel(info.data.event.registration?.opensAt)}–${dateLabel(info.data.event.registration?.closesAt)} (IST).`}
      >
        <Button asChild variant="outline">
          <Link href="/sports-fest">View event details</Link>
        </Button>
      </Empty>
    );
  }
  const selectedSport = draft.event.split("|")[0];
  function chooseCategory(event: string) {
    const rule = categories.find((item) => item.event === event);
    setConsent(false);
    setAcceptedVersion("");
    setErrors([]);
    setDraft((previous) =>
      rule ? draftForCategory(previous, rule) : { ...previous, event },
    );
    // Keep the address in step, so reloading doesn't switch back to the linked category.
    window.history.replaceState(
      null,
      "",
      rule
        ? `/sports-fest/register?event=${encodeURIComponent(event)}`
        : "/sports-fest/register",
    );
  }
  async function submit() {
    if (!category || submitLock.current || uncertain) return;
    const payloadDraft = {
      ...draft,
      consent: acceptedCurrentPolicy,
      consentVersion: currentPolicyVersion,
    };
    const problems = validateDraft(payloadDraft, category);
    if (problems.length) {
      setErrors(problems);
      return;
    }
    submitLock.current = true;
    setSubmitting(true);
    setErrors([]);
    let submitted = false;
    // Persist ambiguity before sending: a lost response must not trigger another entry.
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({ draft, uncertain: true }),
      );
    } catch {
      /* In-memory lock still prevents repeated clicks. */
    }
    try {
      const result = await carnivalAction<{ id: string }>("register", {
        event: draft.event,
        name: draft.name.trim() || playerName(draft.players[0]),
        contactRelationship: draft.contactRelationship,
        consent: true,
        consentVersion: currentPolicyVersion,
        players: draft.players.map((player) => playerPayload(player, category)),
      });
      if (!result.id)
        throw new Error(
          "The service did not return a registration reference. Check My registrations before retrying.",
        );
      try {
        sessionStorage.removeItem(draftKey);
      } catch {
        /* Best effort. */
      }
      await me.mutate().catch(() => undefined);
      toast.success(`Registration ${result.id} submitted.`);
      submitted = true;
      router.replace(
        `/sports-fest/my-registrations/${encodeURIComponent(result.id)}`,
      );
    } catch (error) {
      const definiteRejection =
        error instanceof CarnivalError &&
        error.status >= 400 &&
        error.status < 500 &&
        ![408, 409, 429].includes(error.status);
      setUncertain(!definiteRejection);
      try {
        sessionStorage.setItem(
          draftKey,
          JSON.stringify({ draft, uncertain: !definiteRejection }),
        );
      } catch {
        /* Best effort. */
      }
      setErrors([
        errorMessage(error),
        ...(!definiteRejection
          ? [
              "The submission outcome is not confirmed. Check My registrations before creating another entry.",
            ]
          : []),
      ]);
      await me.mutate().catch(() => undefined);
    } finally {
      if (!submitted) {
        submitLock.current = false;
        setSubmitting(false);
      }
    }
  }
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-sm font-medium text-muted-foreground">
          Jalna Sports Fest 2027
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          Register your entry
        </h1>
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <Save className="size-4" />
          Your answers are saved in this browser tab until you submit.
        </p>
      </div>
      <ol aria-label="Registration steps" className="grid grid-cols-3 gap-2">
        {["Choose entry", "Athlete details", "Review & submit"].map(
          (label, index) => (
            <li
              key={label}
              aria-current={step === index + 1 ? "step" : undefined}
              className={`border-b-2 pb-3 text-sm ${step >= index + 1 ? "border-primary font-medium" : "border-muted text-muted-foreground"}`}
            >
              {index + 1}. {label}
            </li>
          ),
        )}
      </ol>
      {uncertain && (
        <Card>
          <CardContent className="space-y-3">
            <h2 className="font-semibold">Check your previous submission</h2>
            <p className="text-sm text-muted-foreground">
              A previous submission may already have reached the server. Review
              your registrations to avoid creating another entry.
            </p>
            <Button asChild>
              <Link href="/sports-fest/my-registrations">
                Check my registrations
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}
      {errors.length > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-4"
        >
          <p className="mb-2 font-medium">Please check the following:</p>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}
      {step === 1 && (
        <Card>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Sport" required>
                <NativeSelect
                  label="Select sport"
                  value={selectedSport}
                  onChange={(sport) => chooseCategory(`${sport}|`)}
                >
                  <option value="">Select a sport</option>
                  {info.data.sports.map((sport) => (
                    <option key={sport.name}>{sport.name}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Category" required>
                <NativeSelect
                  label="Select category"
                  value={category?.event ?? ""}
                  onChange={chooseCategory}
                  disabled={!selectedSport}
                >
                  <option value="">Select a category</option>
                  {categories
                    .filter(
                      (item) =>
                        item.event.split("|")[0] === selectedSport &&
                        categoryAvailable(item),
                    )
                    .map((item) => (
                      <option key={item.event} value={item.event}>
                        {item.name}
                      </option>
                    ))}
                </NativeSelect>
              </Field>
            </div>
            {selectedSport &&
              !categories.some(
                (item) =>
                  item.event.split("|")[0] === selectedSport &&
                  categoryAvailable(item),
              ) && (
                <p className="text-sm text-muted-foreground">
                  {categories.some(
                    (item) => item.event.split("|")[0] === selectedSport && feeIsPending(item),
                  )
                    ? `${FEE_PENDING_TEXT}. Registration opens once it is.`
                    : "No approved categories are open for this sport."}
                </p>
              )}
            {category && (
              <div className="space-y-2 rounded-lg bg-muted/50 p-4 text-sm">
                <p className="font-semibold">
                  {category.entryType === "pair"
                    ? "Doubles pair"
                    : category.entryType === "team"
                      ? "Team entry"
                      : "Individual entry"}{" "}
                  ·{" "}
                  {categoryFeeText(category)}
                </p>
                <PrizeSummary category={category} />
                <p>
                  {category.rosterMin}
                  {category.rosterMax !== category.rosterMin
                    ? `–${category.rosterMax}`
                    : ""}{" "}
                  athletes required
                  {category.maxAge
                    ? ` · Under ${category.maxAge} on ${dateLabel(category.ageReferenceDate)}`
                    : ""}
                  .
                </p>
                <p>
                  Photo and age proof are required for every athlete. Athletes
                  under 18 also need guardian consent.
                </p>
                {category.rulesText && (
                  <p className="whitespace-pre-line">{category.rulesText}</p>
                )}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={
                  category?.entryType === "team"
                    ? "Team name"
                    : category?.entryType === "pair"
                      ? "Pair name"
                      : "Entry name (optional)"
                }
                required={category?.entryType === "team" || category?.entryType === "pair"}
              >
                <Input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </Field>
              <Field label="Your relationship to the athletes" required>
                <NativeSelect
                  label="Contact relationship"
                  value={draft.contactRelationship}
                  onChange={(contactRelationship) =>
                    setDraft({ ...draft, contactRelationship })
                  }
                >
                  <option value="">Select relationship</option>
                  {relationships.data.contactRelationships.map(
                    (relationship) => (
                      <option
                        key={relationship.value}
                        value={relationship.value}
                      >
                        {relationship.label}
                      </option>
                    ),
                  )}
                </NativeSelect>
              </Field>
            </div>
            <div className="rounded-lg border p-4 text-sm">
              <p className="font-medium">Contact from your My Jalna account</p>
              <p className="mt-2">
                {me.data.account.name} ·{" "}
                {me.data.account.mobile || "Mobile not provided"}
              </p>
              {me.data.account.email && (
                <p className="mt-1 text-muted-foreground">
                  {me.data.account.email}
                </p>
              )}
              <p className="mt-2 text-muted-foreground">
                Registering someone else, or another sport? Submit a separate
                entry for each.
              </p>
            </div>
            <Button
              disabled={
                !category ||
                !draft.contactRelationship ||
                (category.entryType !== "individual" && !draft.name.trim()) ||
                uncertain
              }
              onClick={() => {
                setErrors([]);
                setStep(2);
              }}
            >
              Continue to athlete details
            </Button>
          </CardContent>
        </Card>
      )}
      {step === 2 && category && (
        <div className="space-y-5">
          {draft.players.map((player, index) => (
            <PlayerFields
              key={player.clientId}
              player={player}
              category={category}
              index={index}
              disabled={submitting || uncertain}
              removable={draft.players.length > category.rosterMin}
              remove={() =>
                setDraft({
                  ...draft,
                  players: draft.players.filter(
                    (item) => item.clientId !== player.clientId,
                  ),
                })
              }
              update={(next) =>
                setDraft((previous) => ({
                  ...previous,
                  players: previous.players.map((item) =>
                    item.clientId === player.clientId
                      ? { ...item, ...next }
                      : item,
                  ),
                }))
              }
            />
          ))}
          {draft.players.length < category.rosterMax && (
            <Button
              variant="outline"
              disabled={uncertain}
              onClick={() =>
                setDraft({
                  ...draft,
                  players: [...draft.players, blankPlayer()],
                })
              }
            >
              <Plus className="size-4" />
              Add athlete
            </Button>
          )}
          <div className="flex justify-between gap-3">
            <Button variant="outline" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button
              disabled={uncertain}
              onClick={() => {
                const problems = validateDraft(
                  { ...draft, consent: true, consentVersion: "validation" },
                  category,
                );
                setErrors(problems);
                if (!problems.length) setStep(3);
              }}
            >
              Review registration
            </Button>
          </div>
        </div>
      )}
      {step === 3 && category && (
        <Card>
          <CardContent className="space-y-6">
            <div className="flex flex-wrap justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">
                  {draft.name || playerName(draft.players[0])}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {draft.event.replace("|", " · ")}
                </p>
              </div>
              <p className="text-xl font-semibold">
                {feeIsPending(category) ? FEE_PENDING_TEXT : category.fee === 0 ? "Free entry" : money(category.fee as number)}
              </p>
            </div>
            <PrizeSummary category={category} />
            <div className="divide-y">
              {draft.players.map((player, index) => (
                <div
                  key={index}
                  className="flex flex-wrap justify-between gap-2 py-3 text-sm"
                >
                  <p className="font-medium">
                    {index + 1}. {playerName(player)}
                    {player.captain ? " · Captain" : ""}
                    {player.substitute ? " · Substitute" : ""}
                  </p>
                  <p className="text-muted-foreground">
                    {dateLabel(player.dob)} · {player.gender} · {player.mobile}
                  </p>
                </div>
              ))}
            </div>
            <div className="space-y-3 rounded-lg border p-4">
              <p className="text-sm font-medium">
                Registration rules and policy
              </p>
              <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
                {info.data.event.generalRules
                  ?.filter((rule) => !/mobile app only/i.test(rule))
                  .map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
              </ul>
              {policy.data.policyDocument ? (
                <a
                  className="block text-sm underline underline-offset-4"
                  href="/api/carnival/v1/registration-policy/document"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Read registration policy and fee/cancellation terms
                </a>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No separate policy PDF is available. The current rules above
                  and policy version are recorded with your entry.
                </p>
              )}
              <p className="break-all text-xs text-muted-foreground">
                Policy version: {currentPolicyVersion}
              </p>
              <label className="flex items-start gap-3 text-sm leading-relaxed">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-primary mt-1"
                  disabled={submitting}
                  checked={acceptedCurrentPolicy}
                  onChange={(e) => {
                    setConsent(e.target.checked);
                    setAcceptedVersion(currentPolicyVersion);
                  }}
                />
                I accept the current rules and available policy terms, confirm
                that the details are accurate, and confirm recorded guardian
                consent for each minor.
              </label>
            </div>
            <p className="text-sm text-muted-foreground">
              Your entry will be reviewed by an organizer.{" "}
              {(category.fee ?? 0) > 0
                ? "You can complete secure payment after submission; payment and approval are tracked separately."
                : "No payment is required for this category."}
            </p>
            <div className="flex flex-wrap justify-between gap-3">
              <Button
                variant="outline"
                disabled={submitting}
                onClick={() => setStep(2)}
              >
                Edit athlete details
              </Button>
              <Button
                disabled={!acceptedCurrentPolicy || submitting || uncertain}
                onClick={submit}
              >
                {submitting && <Loader2 className="size-4 animate-spin" />}
                {submitting ? "Submitting…" : "Submit registration"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
