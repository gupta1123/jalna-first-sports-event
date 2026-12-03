"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, saveCategory, saveSport } from "@/lib/carnival/api";
import type { CatalogSport, CompetitionFormat, EntryType, GenderRule, SportDefaults } from "@/lib/carnival/types";
import { cn } from "@/lib/utils";
import { useCarnivalAdmin } from "./admin-context";
import { sportIcon } from "./event-insights";
import { Field, NativeSelect } from "./shared";
import { useEventsT } from "./i18n";

export const ENTRY_TYPES: EntryType[] = ["individual", "pair", "team"];
export const GENDER_RULES: GenderRule[] = ["any", "male", "female", "mixed"];
export const FORMATS: CompetitionFormat[] = ["knockout", "manual"];
/** Icons both the web and the phone know. */
const SPORT_ICON_KEYS = ["trophy", "cricket", "football", "basketball", "tennis", "tt", "badminton", "volleyball", "kabaddi", "kho", "chess", "archery"];

/** Reports whether a create/edit form differs from how it started, so leaving it can be confirmed. */
function useDirty(values: unknown[], onDirtyChange: (dirty: boolean) => void) {
  const snapshot = JSON.stringify(values);
  const [initial] = useState(snapshot);
  useEffect(() => {
    onDirtyChange(snapshot !== initial);
  }, [snapshot, initial, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
}

export function Checkbox({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

/** Create a sport, or edit one: what it is, and the starting values its new categories get. */
export function SportForm({
  sport,
  onSaved,
  onDirtyChange,
}: {
  sport?: CatalogSport;
  onSaved: (name: string, created: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { refresh } = useCarnivalAdmin();
  const { t } = useEventsT();
  // A sport saved before defaults existed starts from what its categories already look like.
  const first = sport?.categories[0];
  const start: SportDefaults = sport?.defaults ?? {
    entryType: first?.entryType ?? "individual",
    rosterMin: first?.rosterMin ?? 1,
    rosterMax: first?.rosterMax ?? 1,
    format: "knockout",
    playingAreas: 1,
  };
  const slots = sport?.matchDurations?.length === 4 ? sport.matchDurations : [30, 45, 60, 75];
  const [name, setName] = useState(sport?.name ?? "");
  const [description, setDescription] = useState(sport?.description ?? "");
  const [icon, setIcon] = useState(sport?.icon || "trophy");
  const [entryType, setEntryType] = useState<EntryType>(start.entryType);
  const [rosterMin, setRosterMin] = useState(String(start.rosterMin));
  const [rosterMax, setRosterMax] = useState(String(start.rosterMax));
  const [format, setFormat] = useState<CompetitionFormat>(start.format);
  const [areas, setAreas] = useState(String(start.playingAreas));
  const [matchMinutes, setMatchMinutes] = useState(String(slots[1]));
  const [finalMinutes, setFinalMinutes] = useState(String(slots[3]));
  const [archived, setArchived] = useState(sport?.archived === true);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useDirty([name, description, icon, entryType, rosterMin, rosterMax, format, areas, matchMinutes, finalMinutes, archived], onDirtyChange);

  const chooseType = (value: string) => {
    setEntryType(value as EntryType);
    const size = value === "individual" ? "1" : "2";
    if (value !== "team" || Number(rosterMax) < 2) { setRosterMin(size); setRosterMax(size); }
  };
  const whole = (value: string, min: number, max: number) => Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max;

  async function submit() {
    const team = entryType === "team";
    if (
      !whole(matchMinutes, 1, 600) || !whole(finalMinutes, 1, 600) || !whole(areas, 1, 16) ||
      (team && (!whole(rosterMin, 2, 100) || !whole(rosterMax, Number(rosterMin), 100)))
    ) {
      setError(t("catx.errSport"));
      return;
    }
    // Match lengths are only sent when edited, so an untouched sport keeps its longer semifinals.
    const timed = !sport || matchMinutes !== String(slots[1]) || finalMinutes !== String(slots[3]);
    setBusy(true);
    setError("");
    try {
      await saveSport(
        {
          name: name.trim(),
          description: description.trim(),
          icon,
          defaults: {
            entryType,
            rosterMin: team ? Number(rosterMin) : entryType === "pair" ? 2 : 1,
            rosterMax: team ? Number(rosterMax) : entryType === "pair" ? 2 : 1,
            format,
            playingAreas: Number(areas),
          },
          ...(timed ? { matchDurations: [Number(matchMinutes), Number(matchMinutes), Number(matchMinutes), Number(finalMinutes)] } : {}),
          ...(sport ? { archived } : {}),
        },
        reason.trim(),
      );
      await refresh();
      toast.success(t("catalog.sportSaved"));
      onDirtyChange(false);
      onSaved(name.trim(), !sport);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{sport ? `${t("catalog.editSport")}: ${sport.name}` : t("catalog.newSportTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void submit(); }}>
          <fieldset disabled={busy} className="space-y-6">
            <div className="space-y-4">
              <Field label={t("catalog.sportName")} hint={sport ? t("catalog.nameLocked") : undefined} required>
                <Input value={name} onChange={(e) => setName(e.target.value)} disabled={!!sport} maxLength={60} />
              </Field>
              <div className="space-y-2">
                <p id="sport-icon" className="text-sm font-medium">{t("catx.icon")}</p>
                <div role="radiogroup" aria-labelledby="sport-icon" className="flex flex-wrap gap-2">
                  {SPORT_ICON_KEYS.map((key) => {
                    const Icon = sportIcon(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={icon === key}
                        onClick={() => setIcon(key)}
                        className={cn(
                          "flex w-20 flex-col items-center gap-1 rounded-lg border px-1 py-2 text-xs outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                          icon === key ? "border-primary bg-primary/10 font-medium" : "text-muted-foreground hover:bg-muted/60",
                        )}
                      >
                        <Icon className="size-5" />
                        {t(`catx.icons.${key}`)}
                      </button>
                    );
                  })}
                </div>
              </div>
              <Field label={t("catalog.description")}>
                <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
              </Field>
            </div>

            <section className="space-y-3 border-t pt-5">
              <div>
                <h3 className="text-sm font-semibold">{t("catx.defaults")}</h3>
                <p className="text-xs text-muted-foreground">{t("catx.defaultsHint")}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("catalog.entryType")}>
                  <NativeSelect label={t("catalog.entryType")} value={entryType} onChange={chooseType}>
                    {ENTRY_TYPES.map((type) => (
                      <option key={type} value={type}>{t(`catalog.type.${type}`)}</option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label={t("catx.format")} hint={format === "manual" ? t("catx.formatManualHint") : t("catx.formatKnockoutHint")}>
                  <NativeSelect label={t("catx.format")} value={format} onChange={(value) => setFormat(value as CompetitionFormat)}>
                    {FORMATS.map((value) => (
                      <option key={value} value={value}>{t(`catx.formats.${value}`)}</option>
                    ))}
                  </NativeSelect>
                </Field>
                {entryType === "team" && (
                  <>
                    <Field label={t("cats.minAthletes")}>
                      <Input type="number" min={2} step={1} value={rosterMin} onChange={(e) => setRosterMin(e.target.value)} />
                    </Field>
                    <Field label={t("cats.maxAthletes")}>
                      <Input type="number" min={2} step={1} value={rosterMax} onChange={(e) => setRosterMax(e.target.value)} />
                    </Field>
                  </>
                )}
              </div>
            </section>

            <section className="space-y-3 border-t pt-5">
              <div>
                <h3 className="text-sm font-semibold">{t("catx.matches")}</h3>
                <p className="text-xs text-muted-foreground">{t("catx.matchesHint")}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={t("catx.matchMinutes")}>
                  <Input type="number" min={1} step={1} value={matchMinutes} onChange={(e) => setMatchMinutes(e.target.value)} />
                </Field>
                <Field label={t("catx.finalMinutes")}>
                  <Input type="number" min={1} step={1} value={finalMinutes} onChange={(e) => setFinalMinutes(e.target.value)} />
                </Field>
                <Field label={t("draws.courts")}>
                  <Input type="number" min={1} max={16} step={1} value={areas} onChange={(e) => setAreas(e.target.value)} />
                </Field>
              </div>
            </section>

            <section className="space-y-4 border-t pt-5">
              {sport && <Checkbox checked={archived} onChange={setArchived} label={t("catalog.archiveSport")} hint={t("catalog.archiveSportHint")} />}
              <Field label={t("catalog.reasonOptional")}>
                <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder={t("cats.reasonPlaceholder")} />
              </Field>
            </section>
          </fieldset>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy || !name.trim()}>
            {busy ? t("common.saving") : sport ? t("catalog.saveSport") : t("catalog.createSport")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/** Create a category. Everything else is edited on the category itself once it exists. */
export function NewCategoryForm({
  sport,
  defaults,
  onSaved,
  onDirtyChange,
}: {
  defaults?: SportDefaults;
  sport: string;
  onSaved: (name: string) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { refresh } = useCarnivalAdmin();
  const { t, status } = useEventsT();
  const [name, setName] = useState("");
  const [entryType, setEntryType] = useState<EntryType>(defaults?.entryType ?? "individual");
  const [rosterMin, setRosterMin] = useState(String(defaults?.rosterMin ?? 1));
  const [rosterMax, setRosterMax] = useState(String(defaults?.rosterMax ?? 1));
  const [genderRule, setGenderRule] = useState<GenderRule>("any");
  const [minAge, setMinAge] = useState("");
  const [maxAge, setMaxAge] = useState("");
  const [baseFee, setBaseFee] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useDirty([name, entryType, rosterMin, rosterMax, genderRule, minAge, maxAge, baseFee, description], onDirtyChange);

  const chooseType = (value: string) => {
    const type = value as EntryType;
    setEntryType(type);
    if (type === "individual") { setRosterMin("1"); setRosterMax("1"); }
    if (type === "pair") { setRosterMin("2"); setRosterMax("2"); }
    if (type === "team") { setRosterMin("2"); setRosterMax("2"); }
  };

  async function submit() {
    const ages = { minAge: minAge === "" ? null : Number(minAge), maxAge: maxAge === "" ? null : Number(maxAge) };
    const numbers = [Number(rosterMin), Number(rosterMax), Number(baseFee), ...Object.values(ages).filter((n): n is number => n !== null)];
    if (numbers.some((n) => !Number.isFinite(n) || n < 0)) {
      setError(t("catalog.errNumbers"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await saveCategory(sport, {
        name: name.trim(),
        entryType,
        rosterMin: Number(rosterMin),
        rosterMax: Number(rosterMax),
        genderRule,
        ...ages,
        baseFee: baseFee.trim() === "" ? null : Number(baseFee),
        description: description.trim(),
      });
      await refresh();
      toast.success(t("catalog.categorySaved"));
      onDirtyChange(false);
      onSaved(name.trim());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("catalog.newCategoryTitle", { sport })}</CardTitle>
        <p className="text-sm text-muted-foreground">{t("catalog.newCategoryNote")}</p>
      </CardHeader>
      <CardContent>
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void submit(); }}>
          <fieldset disabled={busy} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("catalog.categoryName")} required>
                <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
              </Field>
              <Field label={t("catalog.startingFee")}>
                <Input type="number" min={0} step="0.01" value={baseFee} placeholder={t("cats.feePending")} onChange={(e) => setBaseFee(e.target.value)} />
                <p className="mt-1 text-xs text-muted-foreground">{t("cats.feeHint")}</p>
              </Field>
              <Field label={t("catalog.entryType")}>
                <NativeSelect label={t("catalog.entryType")} value={entryType} onChange={chooseType}>
                  {ENTRY_TYPES.map((type) => (
                    <option key={type} value={type}>{t(`catalog.type.${type}`)}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label={t("cats.gender")}>
                <NativeSelect label={t("cats.gender")} value={genderRule} onChange={(v) => setGenderRule(v as GenderRule)}>
                  {GENDER_RULES.map((value) => (
                    <option key={value} value={value}>{status(value)}</option>
                  ))}
                </NativeSelect>
              </Field>
              {entryType === "team" && (
                <>
                  <Field label={t("cats.minAthletes")}>
                    <Input type="number" min={2} step={1} value={rosterMin} onChange={(e) => setRosterMin(e.target.value)} />
                  </Field>
                  <Field label={t("cats.maxAthletes")}>
                    <Input type="number" min={2} step={1} value={rosterMax} onChange={(e) => setRosterMax(e.target.value)} />
                  </Field>
                </>
              )}
              <Field label={t("catalog.minAge")} hint={t("catalog.minAgeHint")}>
                <Input type="number" min={0} step={1} value={minAge} onChange={(e) => setMinAge(e.target.value)} />
              </Field>
              <Field label={t("catalog.maxAge")} hint={t("cats.maxAgeHint")}>
                <Input type="number" min={1} step={1} value={maxAge} onChange={(e) => setMaxAge(e.target.value)} />
              </Field>
            </div>
            <Field label={t("catalog.categoryDescription")}>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
            </Field>
          </fieldset>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy || !name.trim()}>
            {busy ? t("common.saving") : t("catalog.createCategory")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
