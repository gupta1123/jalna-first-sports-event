"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { carnivalAction, errorMessage, saveCategory } from "@/lib/carnival/api";
import { fromIstInput, toIstInput } from "@/lib/carnival/ist";
import type { CatalogCategory, CategoryRule, CompetitionFormat, EntryType, GenderRule, JsonRecord } from "@/lib/carnival/types";
import { cn } from "@/lib/utils";
import { EVENTS_ROOT, useCarnivalAdmin } from "./admin-context";
import { Checkbox, ENTRY_TYPES, FORMATS, GENDER_RULES } from "./catalog-forms";
import {
  changedFields,
  hasBadNumbers,
  prizeBoxes,
  prizeText,
  RISKY_FIELDS,
  sectionsToSave,
  TAB_FIELDS,
  withoutSections,
  type CategoryForm,
  type CategoryState,
  type Section,
  type Tab,
} from "./category-state";
import { StateTag } from "./category-tag";
import { DatePicker } from "./date-picker";
import { useEventsT } from "./i18n";
import { Field, NativeSelect } from "./shared";

const TAB_CLASS =
  "-mb-px h-auto flex-none rounded-none border-0 border-b-2 border-transparent px-0 pb-2 text-muted-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none dark:data-[state=active]:border-primary dark:data-[state=active]:bg-transparent";

const text = (value: unknown) => (value === null || value === undefined ? "" : String(value));

/** What is currently saved for this category, in the shape the inputs use. */
function savedForm(
  def: CatalogCategory,
  publicCategory: CategoryRule | undefined,
  settings: JsonRecord,
  rule: JsonRecord,
  inheritedPrizes: number[],
): CategoryForm {
  const limit = (key: string) => (typeof rule[key] === "number" ? String(rule[key]) : "");
  return {
    entryType: def.entryType,
    genderRule: def.genderRule,
    rosterMin: text(def.rosterMin),
    rosterMax: text(def.rosterMax),
    description: def.description ?? "",
    opens: toIstInput(def.registrationOpensAt),
    closes: toIstInput(def.registrationClosesAt),
    archived: def.archived === true,
    minAge: text(def.minAge),
    maxAge: text(def.maxAge),
    laterPhoto: def.evidenceLater?.photo === true,
    laterAgeProof: def.evidenceLater?.ageProof === true,
    laterConsent: def.evidenceLater?.guardianConsent === true,
    dueAt: toIstInput(def.evidenceDueAt),
    referenceDate: text(rule.ageReferenceDate ?? publicCategory?.ageReferenceDate),
    captainMin: limit("captainMin"),
    captainMax: limit("captainMax"),
    substituteMax: limit("substituteMax"),
    rulesText: text(rule.rulesText ?? publicCategory?.rulesText),
    approved: rule.approved === true || (rule.approved === undefined && publicCategory?.rulesApproved === true),
    // A stored null setting means "to be announced", so it must not fall back to another number.
    fee: text(settings.fee !== undefined ? settings.fee : publicCategory?.feePending ? null : publicCategory?.fee ?? def.baseFee),
    capacity: text(settings.capacity ?? publicCategory?.capacity),
    closed: settings.closed === true,
    format: def.format ?? "",
    prizes: prizeText(def.prizes ?? inheritedPrizes),
    schoolRequired: rule.schoolRequired === true,
    clubRequired: rule.clubTeamRequired === true,
  };
}

/**
 * One category. Edits are kept as a draft on top of what is saved, so refreshing or saving one part never
 * overwrites another. A single bar saves everything that changed.
 */
export function CategoryEditor({
  sport,
  sportArchived,
  def,
  event,
  publicCategory,
  sportFormat,
  inheritedPrizes,
  entryCount,
  state,
  canManage,
  onDirtyChange,
}: {
  sport: string;
  sportArchived: boolean;
  def: CatalogCategory;
  event: string;
  publicCategory: CategoryRule | undefined;
  /** The competition format a category gets when it doesn't choose one. */
  sportFormat: CompetitionFormat;
  /** Prizes a category shows until it sets its own. */
  inheritedPrizes: number[];
  entryCount: number;
  state: CategoryState;
  /** False against an older backend, which cannot edit the category itself. */
  canManage: boolean;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { workspace, refresh } = useCarnivalAdmin();
  const { t, status, content } = useEventsT();
  const settings = workspace.settings[event] ?? {};
  const rule: JsonRecord = workspace.categoryRules.find((item) => item.event === event) ?? {};
  const saved = savedForm(def, publicCategory, settings, rule, inheritedPrizes);

  const [edits, setEdits] = useState<Partial<CategoryForm>>({});
  const [tab, setTab] = useState<Tab>(canManage ? "details" : "fee");
  const [reason, setReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** The organizer switched on dates of this category's own but hasn't chosen one yet. */
  const [wantsDates, setWantsDates] = useState(false);

  const form: CategoryForm = { ...saved, ...edits };
  const changed = changedFields(saved, edits);
  const sections = sectionsToSave(changed);
  const dirty = changed.length > 0;
  const needsReason = sections.includes("settings") || sections.includes("rules");
  const risky = RISKY_FIELDS.filter((field) => changed.includes(field));
  const needsAck = risky.length > 0 && entryCount > 0;
  const blocked = needsReason && !reason.trim() ? t("catx.needReason") : needsAck && !acknowledged ? t("catx.needAck") : "";

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const set = (patch: Partial<CategoryForm>) => {
    setError("");
    setEdits((current) => ({ ...current, ...patch }));
  };
  const chooseType = (value: string) => {
    const fixed = value === "individual" ? "1" : value === "pair" ? "2" : null;
    set({ entryType: value, ...(fixed ? { rosterMin: fixed, rosterMax: fixed } : {}) });
  };
  const discard = () => {
    setEdits({});
    setReason("");
    setAcknowledged(false);
    setError("");
    setWantsDates(false);
  };

  async function save() {
    if (!dirty || blocked || busy) return;
    if (hasBadNumbers(form)) {
      setError(t("catalog.errNumbers"));
      return;
    }
    const anyLater = form.laterPhoto || form.laterAgeProof || form.laterConsent;
    const numberOrNull = (value: string) => (value === "" ? null : Number(value));
    const actions: Record<Section, () => Promise<unknown>> = {
      details: () =>
        saveCategory(
          sport,
          {
            name: def.name,
            entryType: form.entryType as EntryType,
            genderRule: form.genderRule as GenderRule,
            rosterMin: Number(form.rosterMin),
            rosterMax: Number(form.rosterMax),
            minAge: numberOrNull(form.minAge),
            maxAge: numberOrNull(form.maxAge),
            description: form.description.trim(),
            registrationOpensAt: fromIstInput(form.opens) || null,
            registrationClosesAt: fromIstInput(form.closes) || null,
            archived: form.archived,
            format: (form.format || null) as CompetitionFormat | null,
            // Sent only when edited, so an untouched category keeps inheriting.
            ...(changed.includes("prizes") ? { prizes: prizeBoxes(form.prizes).map(Number) } : {}),
            evidence: {
              later: { photo: form.laterPhoto, ageProof: form.laterAgeProof, guardianConsent: form.laterConsent },
              dueAt: anyLater ? fromIstInput(form.dueAt) || null : null,
            },
          },
          { reason: reason.trim(), acknowledgeExisting: needsAck && acknowledged },
        ),
      settings: () => {
        // The backend replaces the whole settings object, so carry over anything not edited here.
        const rest: JsonRecord = { ...settings };
        delete rest.capacity;
        return carnivalAction("settings", {
          key: event,
          reason: reason.trim(),
          value: {
            ...rest,
            fee: form.fee.trim() === "" ? null : Number(form.fee),
            closed: form.closed,
            ...(form.capacity !== "" ? { capacity: Number(form.capacity) } : {}),
          },
        });
      },
      rules: () =>
        carnivalAction("categoryRules", {
          event,
          reason: reason.trim(),
          rules: {
            ageReferenceDate: form.referenceDate,
            rulesText: form.rulesText,
            approved: form.approved,
            schoolRequired: form.schoolRequired,
            clubTeamRequired: form.clubRequired,
            // An empty box means "no limit" and removes it.
            captainMin: numberOrNull(form.captainMin),
            captainMax: numberOrNull(form.captainMax),
            substituteMax: numberOrNull(form.substituteMax),
          },
        }),
    };

    setBusy(true);
    setError("");
    const done: Section[] = [];
    let failure = "";
    try {
      for (const section of sections) {
        await actions[section]();
        done.push(section);
      }
    } catch (err) {
      failure = errorMessage(err);
    }
    try {
      if (done.length) await refresh();
      // Only what was actually saved leaves the draft; anything that failed stays in the boxes.
      setEdits((current) => withoutSections(current, done));
      if (!failure) {
        setReason("");
        setAcknowledged(false);
        toast.success(t("catx.saved"));
      }
    } catch (err) {
      failure = errorMessage(err);
    } finally {
      setError(failure && done.length ? t("catx.partial", { error: failure }) : failure);
      setBusy(false);
    }
  }

  const availability = form.archived ? "archived" : form.closed ? "closed" : "open";
  const chooseAvailability = (value: "open" | "closed" | "archived") =>
    set(value === "archived" ? { archived: true, closed: saved.closed } : { archived: false, closed: value === "closed" });
  const team = form.entryType === "team";
  const showRoles = team || Boolean(form.captainMin || form.captainMax || form.substituteMax);
  const anyLater = form.laterPhoto || form.laterAgeProof || form.laterConsent;
  const ownDates = wantsDates || Boolean(form.opens || form.closes);
  const toggleOwnDates = (on: boolean) => {
    setWantsDates(on);
    set(on ? { opens: saved.opens, closes: saved.closes } : { opens: "", closes: "" });
  };
  const prizes = prizeBoxes(form.prizes);
  const setPrizes = (next: string[]) => set({ prizes: prizeText(next) });
  const number = (field: "rosterMin" | "rosterMax" | "minAge" | "maxAge" | "captainMin" | "captainMax" | "substituteMax" | "capacity", label: string, placeholder?: string) => (
    <Field label={label}>
      <Input type="number" min={0} step={1} placeholder={placeholder} value={form[field]} onChange={(e) => set({ [field]: e.target.value })} />
    </Field>
  );

  return (
    <div className="max-w-3xl space-y-4">
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold tracking-tight">
                {content(sport)} · {content(def.name)}
              </h2>
              {/* Open, closed and archived already show on the switch beside this. */}
              {!["open", "closed", "archived"].includes(state) && <StateTag state={state} />}
            </div>
            <p className="text-sm text-muted-foreground">
              {t(`catalog.type.${saved.entryType}`)} · {t("catx.entries", { count: entryCount })}
            </p>
          </div>
          <div className="space-y-1">
            <p id="availability" className="text-xs text-muted-foreground">{t("catx.registration")}</p>
            <div role="radiogroup" aria-labelledby="availability" className="inline-flex rounded-lg border p-0.5">
              {(["open", "closed", ...(canManage ? (["archived"] as const) : [])] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={availability === option}
                  disabled={busy}
                  onClick={() => chooseAvailability(option)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-sm outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    availability === option ? "bg-primary font-medium text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t(`catx.availability.${option}`)}
                </button>
              ))}
            </div>
            {form.archived && <p className="max-w-60 text-xs text-muted-foreground">{t("catalog.archiveCategoryHint")}</p>}
          </div>
        </div>
        {sportArchived && <p className="text-sm text-muted-foreground">{t("catx.sportArchived")}</p>}
        {!form.approved && !form.archived && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-status-warn/40 bg-status-warn/10 px-3 py-2 text-sm">
            <span>{t("catx.approvalNeeded")}</span>
            <Button size="sm" variant="outline" onClick={() => { set({ approved: true }); setTab("rules"); }}>
              {t("catx.approve")}
            </Button>
          </div>
        )}
      </div>

          <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
            <TabsList className="h-auto w-full justify-start gap-6 rounded-none border-b bg-transparent p-0">
              {(["details", "rules", "fee"] as Tab[]).map((key) => (
                <TabsTrigger key={key} value={key} disabled={!canManage && key === "details"} className={TAB_CLASS}>
                  {t(`catx.tab.${key}`)}
                  {TAB_FIELDS[key].some((field) => changed.includes(field)) && (
                    <span className="ml-1.5 size-1.5 rounded-full bg-status-warn" aria-label={t("catx.edited")} />
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
            <fieldset disabled={busy} className="pt-4">
              <TabsContent value="details" className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t("catalog.entryType")}>
                    <NativeSelect label={t("catalog.entryType")} value={form.entryType} onChange={chooseType}>
                      {ENTRY_TYPES.map((type) => (
                        <option key={type} value={type}>{t(`catalog.type.${type}`)}</option>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field label={t("cats.gender")}>
                    <NativeSelect label={t("cats.gender")} value={form.genderRule} onChange={(value) => set({ genderRule: value })}>
                      {GENDER_RULES.map((value) => (
                        <option key={value} value={value}>{status(value)}</option>
                      ))}
                    </NativeSelect>
                  </Field>
                  {canManage && (
                    <div className="sm:col-span-2">
                    <Field label={t("catx.format")} hint={(form.format || sportFormat) === "manual" ? t("catx.formatManualHint") : t("catx.formatKnockoutHint")}>
                      <NativeSelect label={t("catx.format")} value={form.format} onChange={(value) => set({ format: value })}>
                        <option value="">{t("catx.formatSame", { format: t(`catx.formats.${sportFormat}`) })}</option>
                        {FORMATS.map((value) => (
                          <option key={value} value={value}>{t(`catx.formats.${value}`)}</option>
                        ))}
                      </NativeSelect>
                    </Field>
                    </div>
                  )}
                  {team && (
                    <div role="group" aria-labelledby="players" className="grid gap-2 text-sm font-medium">
                      <span id="players">{t("catx.players")}</span>
                      <div className="flex items-center gap-2">
                        <Input type="number" min={0} step={1} className="w-20" aria-label={t("cats.minAthletes")} value={form.rosterMin} onChange={(e) => set({ rosterMin: e.target.value })} />
                        <span className="font-normal text-muted-foreground">{t("catx.playersTo")}</span>
                        <Input type="number" min={0} step={1} className="w-20" aria-label={t("cats.maxAthletes")} value={form.rosterMax} onChange={(e) => set({ rosterMax: e.target.value })} />
                      </div>
                    </div>
                  )}
                </div>
                <Field label={t("catalog.categoryDescription")}>
                  <Textarea className="max-h-28 focus:max-h-80" value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={500} />
                </Field>
                <div className="space-y-3 border-t pt-4">
                  <label className="flex w-fit cursor-pointer items-center gap-3 text-sm font-medium">
                    <Switch checked={ownDates} onCheckedChange={toggleOwnDates} />
                    {t("catx.ownDates")}
                  </label>
                  {ownDates && (
                    <>
                      <div className="grid gap-4 sm:grid-cols-2">
                        {(["opens", "closes"] as const).map((field) => (
                          <div key={field} className="grid gap-2 text-sm font-medium">
                            <span id={`own-${field}`}>{t(`catalog.${field}`)}</span>
                            <DatePicker withTime labelledBy={`own-${field}`} value={form[field]} onChange={(value) => set({ [field]: value })} className="font-normal" />
                          </div>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">{t("catalog.windowHint")}</p>
                    </>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="rules" className="space-y-6">
                {canManage && (
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold">{t("catx.ages")}</h3>
                    <div className="grid gap-4 sm:grid-cols-3">
                      {number("minAge", t("catalog.minAge"), t("cats.unchanged"))}
                      {number("maxAge", t("catalog.maxAge"), t("cats.unchanged"))}
                      <Field label={t("cats.refDate")}>
                        <Input type="date" value={form.referenceDate} onChange={(e) => set({ referenceDate: e.target.value })} />
                      </Field>
                    </div>
                  </section>
                )}
                {showRoles && (
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold">{t("catx.roles")}</h3>
                    <div className="grid gap-4 sm:grid-cols-3">
                      {number("captainMin", t("cats.captainMin"), t("cats.unchanged"))}
                      {number("captainMax", t("cats.captainMax"), t("cats.unchanged"))}
                      {number("substituteMax", t("cats.substituteMax"), t("cats.unchanged"))}
                    </div>
                  </section>
                )}
                {canManage && (
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold">{t("catalog.evidence.title")}</h3>
                    <p className="text-xs text-muted-foreground">{t("catalog.evidence.hint")}</p>
                    <Checkbox checked={form.laterPhoto} onChange={(value) => set({ laterPhoto: value })} label={t("catalog.evidence.photo")} />
                    <Checkbox checked={form.laterAgeProof} onChange={(value) => set({ laterAgeProof: value })} label={t("catalog.evidence.ageProof")} />
                    <Checkbox checked={form.laterConsent} onChange={(value) => set({ laterConsent: value })} label={t("catalog.evidence.guardianConsent")} />
                    {anyLater && (
                      <Field label={t("catalog.evidence.due")} hint={t("catalog.evidence.dueHint")}>
                        <Input type="datetime-local" className="sm:max-w-xs" value={form.dueAt} onChange={(e) => set({ dueAt: e.target.value })} />
                      </Field>
                    )}
                  </section>
                )}
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">{t("catx.askFor")}</h3>
                  <Checkbox checked={form.schoolRequired} onChange={(value) => set({ schoolRequired: value })} label={t("catx.askSchool")} />
                  <Checkbox checked={form.clubRequired} onChange={(value) => set({ clubRequired: value })} label={t("catx.askClub")} />
                </section>
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">
                    {t("cats.rulesText")}
                    {typeof rule.rulesVersion === "number" && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">{t("catalog.rulesVersion", { version: rule.rulesVersion })}</span>
                    )}
                  </h3>
                  <Textarea aria-label={t("cats.rulesText")} rows={6} value={form.rulesText} onChange={(e) => set({ rulesText: e.target.value })} />
                  <Checkbox checked={form.approved} onChange={(value) => set({ approved: value })} label={t("cats.approved")} />
                </section>
              </TabsContent>

              <TabsContent value="fee" className="grid items-start gap-4 sm:grid-cols-2">
                <Field label={t("cats.fee")}>
                  <Input type="number" min={0} step="0.01" value={form.fee} placeholder={t("cats.feePending")} onChange={(e) => set({ fee: e.target.value })} />
                  <p className="mt-1 text-xs text-muted-foreground">{t("cats.feeHint")}</p>
                </Field>
                {number("capacity", t("cats.capacity"), t("common.notSet"))}
                {canManage && (
                  <section className="space-y-2 sm:col-span-2">
                    <h3 className="text-sm font-semibold">{t("catx.prizes")}</h3>
                    <p className="text-xs text-muted-foreground">
                      {workspace.tournament?.showPrizes ? t("catx.prizesShown") : t("catx.prizesHidden")}{" "}
                      <Link href={`${EVENTS_ROOT}/settings`} className="underline underline-offset-4">{t("nav.settings")}</Link>
                    </p>
                    {prizes.map((amount, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <span className="w-16 shrink-0 text-sm text-muted-foreground">{t("catx.place", { n: index + 1 })}</span>
                        <Input
                          type="number"
                          min={0}
                          step={1}
                          className="max-w-48"
                          aria-label={t("catx.prizeAria", { n: index + 1 })}
                          value={amount}
                          onChange={(e) => setPrizes(prizes.map((item, i) => (i === index ? e.target.value : item)))}
                        />
                        <Button size="sm" variant="ghost" aria-label={t("catx.removePlace", { n: index + 1 })} onClick={() => setPrizes(prizes.filter((_, i) => i !== index))}>
                          <X className="size-4" />
                        </Button>
                      </div>
                    ))}
                    {prizes.length < 10 && (
                      <Button size="sm" variant="outline" onClick={() => setPrizes([...prizes, ""])}>
                        <Plus className="size-4" />
                        {t("catx.addPlace")}
                      </Button>
                    )}
                  </section>
                )}
              </TabsContent>
            </fieldset>
          </Tabs>

      {(dirty || error) && (
        <div role="region" aria-label={t("catx.saveRegion")} className="sticky bottom-3 z-10 space-y-3 rounded-xl border bg-card p-4 shadow-lg">
          {needsAck && (
            <div role="alert" className="space-y-2 rounded-md border border-status-warn/40 bg-status-warn/10 p-3 text-sm">
              <p>{t("catalog.entriesWarning", { count: entryCount, fields: risky.map((key) => t(`catalog.field.${key}`)).join(", ") })}</p>
              <Checkbox checked={acknowledged} onChange={setAcknowledged} label={t("catalog.acknowledge")} />
            </div>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm font-medium">{t("catx.unsaved", { count: changed.length })}</p>
            <Input
              className="min-w-48 flex-1"
              aria-label={needsReason ? t("catx.reasonRequired") : t("catalog.reasonOptional")}
              placeholder={needsReason ? t("catx.reasonRequired") : t("catalog.reasonOptional")}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void save(); }}
              disabled={busy}
            />
            <Button variant="ghost" disabled={busy} onClick={discard}>{t("catx.discard")}</Button>
            <Button disabled={busy || !dirty || Boolean(blocked)} onClick={() => void save()}>
              {busy ? t("common.saving") : t("catx.save")}
            </Button>
          </div>
          {dirty && blocked && <p className="text-xs text-muted-foreground">{blocked}</p>}
        </div>
      )}
    </div>
  );
}
