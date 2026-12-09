"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, CalendarDays, Swords } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { errorMessage, saveTournamentSettings } from "@/lib/carnival/api";
import type { TournamentSettings } from "@/lib/carnival/types";
import { useCarnivalAdmin } from "./admin-context";
import { useEventsT } from "./i18n";
import { Empty, Field } from "./shared";

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <Card className="gap-0 py-0">
      <CardContent className="grid gap-4 p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="space-y-1">
          <h2 className="font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{hint}</p>
        </div>
        <div className="space-y-4">{children}</div>
      </CardContent>
    </Card>
  );
}

export function SettingsPublicPages() {
  const { t } = useEventsT();
  const pages = [
    { href: "/sports-fest/draws", label: "settings.publicFixtures", icon: Swords },
    { href: "/sports-fest/rules", label: "settings.publicRules", icon: BookOpen },
    { href: "/sports-fest/schedule", label: "settings.publicSchedule", icon: CalendarDays },
  ];
  return (
    <nav aria-labelledby="settings-public-pages" className="space-y-2">
      <h2 id="settings-public-pages" className="font-semibold">{t("settings.publicPages")}</h2>
      <ul className="grid gap-2 sm:grid-cols-3">
        {pages.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link href={{ pathname: href, query: { from: "settings" } }} className="flex min-h-10 items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
              <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              {t(label)}
              <ArrowRight aria-hidden="true" className="ml-auto size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Event-wide rules for how competitions run and what participants see. */
export function AdminSettings() {
  const { workspace, refresh } = useCarnivalAdmin();
  const { t } = useEventsT();
  const saved = workspace.tournament;
  const [edits, setEdits] = useState<Partial<TournamentSettings>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!saved) return <Empty title={t("settings.unavailable")} />;
  const form = { ...saved, ...edits };
  const dirty = (Object.keys(edits) as Array<keyof TournamentSettings>).some((key) => edits[key] !== saved[key]);
  const set = (patch: Partial<TournamentSettings>) => {
    setError("");
    setEdits((current) => ({ ...current, ...patch }));
  };

  async function save() {
    setBusy(true);
    setError("");
    try {
      await saveTournamentSettings(form);
      await refresh();
      setEdits({});
      toast.success(t("settings.saved"));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <Section title={t("settings.visibility")} hint={t("settings.visibilityHint")}>
        <label className="flex items-center justify-between gap-4">
          <span className="text-sm">
            <span className="block font-medium">{t("settings.showPrizes")}</span>
            <span className="block text-muted-foreground">{form.showPrizes ? t("catx.prizesShown") : t("catx.prizesHidden")}</span>
          </span>
          <Switch checked={form.showPrizes} disabled={busy} onCheckedChange={(showPrizes) => set({ showPrizes })} />
        </label>
      </Section>

      <Section title={t("settings.schedule")} hint={t("settings.scheduleHint")}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("settings.dayStart")}>
            <Input type="time" value={form.dayStart} disabled={busy} onChange={(e) => set({ dayStart: e.target.value })} />
          </Field>
          <Field label={t("settings.dayEnd")}>
            <Input type="time" value={form.dayEnd} disabled={busy} onChange={(e) => set({ dayEnd: e.target.value })} />
          </Field>
          <Field label={t("settings.break")}>
            <Input type="number" min={0} max={240} step={5} value={form.breakMinutes} disabled={busy} onChange={(e) => set({ breakMinutes: Number(e.target.value) })} />
          </Field>
        </div>
      </Section>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button disabled={!dirty || busy} onClick={() => void save()}>
          {busy ? t("common.saving") : t("catx.save")}
        </Button>
        {dirty && (
          <Button variant="ghost" disabled={busy} onClick={() => { setEdits({}); setError(""); }}>
            {t("catx.discard")}
          </Button>
        )}
      </div>
    </div>
  );
}
