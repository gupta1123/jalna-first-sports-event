"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Pencil, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { CatalogCategory, CatalogSport, CategoryRule } from "@/lib/carnival/types";
import { cn } from "@/lib/utils";
import { NewCategoryForm, SportForm } from "./catalog-forms";
import { useCarnivalAdmin } from "./admin-context";
import { CategoryEditor } from "./category-editor";
import { categoryState, type CategoryState } from "./category-state";
import { StateTag } from "./category-tag";
import { stageOf, useNow } from "./event-insights";
import { useEventsT } from "./i18n";

type Selection =
  | { kind: "category"; sport: string; category: string }
  | { kind: "newCategory"; sport: string }
  | { kind: "newSport" }
  | { kind: "editSport"; sport: string };

const keyOf = (s: Selection) => [s.kind, "sport" in s ? s.sport : "", "category" in s ? s.category : ""].join("|");

export function AdminCategories() {
  const { publicData, workspace } = useCarnivalAdmin();
  const { t, content } = useEventsT();
  const router = useRouter();
  const now = useNow(60_000);
  // An older backend has no catalog: fall back to the public list, read-only for sports.
  const manage = Boolean(workspace.catalog);
  const catalog: CatalogSport[] =
    workspace.catalog ??
    publicData.sports.map((sport) => ({
      name: sport.name,
      icon: "",
      description: sport.description ?? "",
      archived: false,
      formats: [],
      prizes: [],
      mixedPrizes: null,
      matchDurations: [],
      categories: sport.categories.map((category) => ({
        name: category.name,
        archived: false,
        entryType: category.entryType as CatalogCategory["entryType"],
        rosterMin: category.rosterMin,
        rosterMax: category.rosterMax,
        genderRule: (category.genderRule ?? "any") as CatalogCategory["genderRule"],
        minAge: category.minAge ?? null,
        maxAge: category.maxAge ?? null,
        baseFee: category.fee ?? null,
        description: category.description ?? "",
        registrationOpensAt: category.registrationOpensAt ?? null,
        registrationClosesAt: category.registrationClosesAt ?? null,
      })),
    }));
  const first = catalog.flatMap((sport) => sport.categories.map((category) => ({ sport: sport.name, category: category.name })))[0];
  const [selection, setSelection] = useState<Selection>(first ? { kind: "category", ...first } : { kind: "newSport" });
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string[]>(first ? [first.sport] : []);
  const [dirty, setDirty] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  /** Where the organizer wanted to go while there were unsaved changes. */
  const [leaving, setLeaving] = useState<{ go: () => void } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const sportOf = (name: string) => catalog.find((sport) => sport.name === name);
  const publicOf = (event: string): CategoryRule | undefined =>
    publicData.sports.flatMap((s) => s.categories).find((c) => c.event === event);
  const stateOf = (sport: CatalogSport, def: CatalogCategory): CategoryState => {
    const event = `${sport.name}|${def.name}`;
    const rule = workspace.categoryRules.find((item) => item.event === event) ?? {};
    const open = publicOf(event);
    return categoryState({
      archived: Boolean(sport.archived || def.archived),
      enabled: rule.enabled !== false,
      approved: rule.approved === true || (rule.approved === undefined && open?.rulesApproved === true),
      closed: workspace.settings[event]?.closed === true,
      opensAt: def.registrationOpensAt,
      registrationOpen: open?.registrationOpen === true,
      now,
    });
  };

  const show = (next: Selection) => {
    setSelection(next);
    if ("sport" in next) setExpanded((list) => (list.includes(next.sport) ? list : [...list, next.sport]));
    // Start at the top of the new panel if the page was scrolled past it.
    requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (panel && panel.getBoundingClientRect().top < 56) panel.scrollIntoView({ block: "start" });
    });
  };
  const open = (next: Selection) => {
    if (keyOf(next) === keyOf(selection)) return;
    if (dirty) setLeaving({ go: () => show(next) });
    else show(next);
  };

  // Warn before unsaved changes are lost to a link elsewhere in the app, a reload or closing the tab.
  useEffect(() => {
    if (!dirty) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = (event.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || link.origin !== window.location.origin || link.pathname === window.location.pathname) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaving({ go: () => router.push(link.pathname + link.search + link.hash) });
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [dirty, router]);

  const needle = query.trim().toLowerCase();
  const matches = (text: string) => content(text).toLowerCase().includes(needle) || text.toLowerCase().includes(needle);
  const hasArchived = catalog.some((sport) => sport.archived || sport.categories.some((c) => c.archived));
  const selected = (sport: string, category?: string) =>
    "sport" in selection && selection.sport === sport && (category === undefined || ("category" in selection && selection.category === category));
  // Archived ones stay out of the way unless asked for, searched for or already open.
  const listed = catalog
    .filter((sport) => showArchived || needle || !sport.archived || selected(sport.name))
    .map((sport) => ({
      sport,
      categories: sport.categories.filter((c) => showArchived || needle || !c.archived || selected(sport.name, c.name)),
    }));
  const visible = listed
    .map(({ sport, categories }) => ({
      sport,
      categories: !needle || matches(sport.name) ? categories : categories.filter((c) => matches(c.name)),
    }))
    .filter((item) => !needle || matches(item.sport.name) || item.categories.length > 0);
  const count = listed.reduce((n, item) => n + item.categories.length, 0);

  let panel: ReactNode = null;
  if (selection.kind === "newSport" && manage) {
    panel = <SportForm key="new-sport" onDirtyChange={setDirty} onSaved={(name) => show({ kind: "newCategory", sport: name })} />;
  } else if (selection.kind === "editSport" && manage && sportOf(selection.sport)) {
    const sport = sportOf(selection.sport)!;
    panel = <SportForm key={`sport-${JSON.stringify({ ...sport, categories: undefined })}`} sport={sport} onDirtyChange={setDirty} onSaved={() => undefined} />;
  } else if (selection.kind === "newCategory" && manage && sportOf(selection.sport)) {
    panel = (
      <NewCategoryForm
        key={`new-${selection.sport}`}
        sport={selection.sport}
        defaults={sportOf(selection.sport)?.defaults}
        onDirtyChange={setDirty}
        onSaved={(name) => show({ kind: "category", sport: selection.sport, category: name })}
      />
    );
  } else if (selection.kind === "category") {
    const sport = sportOf(selection.sport);
    const def = sport?.categories.find((category) => category.name === selection.category);
    if (sport && def) {
      const event = `${sport.name}|${def.name}`;
      panel = (
        <CategoryEditor
          key={event}
          sport={sport.name}
          sportArchived={sport.archived}
          def={def}
          event={event}
          publicCategory={publicOf(event)}
          sportFormat={sport.defaults?.format ?? "knockout"}
          inheritedPrizes={(def.genderRule === "mixed" && sport.mixedPrizes) || sport.prizes}
          entryCount={workspace.registrations.filter((r) => r.event === event && stageOf(r) !== "closed").length}
          state={stateOf(sport, def)}
          canManage={manage}
          onDirtyChange={setDirty}
        />
      );
    }
  }

  return (
    <div className="space-y-4">
      {!manage && <p className="text-sm text-muted-foreground">{t("catalog.oldBackend")}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="rounded-xl border lg:sticky lg:top-16 lg:flex lg:max-h-[calc(100dvh-5rem)] lg:flex-col">
          <div className="space-y-2 border-b p-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" type="search" aria-label={t("catx.search")} placeholder={t("catx.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <p>{t("cats.count", { count })}</p>
              {hasArchived && (
                <label className="flex cursor-pointer items-center gap-1.5">
                  {t("catx.showArchived")}
                  <Switch checked={showArchived} onCheckedChange={setShowArchived} />
                </label>
              )}
            </div>
          </div>
          <nav aria-label={t("catalog.title")} className="max-h-96 overflow-y-auto p-2 lg:max-h-none lg:min-h-0 lg:flex-1">
            {visible.length === 0 && <p className="p-2 text-sm text-muted-foreground">{t("catx.noMatch")}</p>}
            {visible.map(({ sport, categories }) => {
              const isOpen = Boolean(needle) || expanded.includes(sport.name);
              const waiting = sport.categories.filter((c) => stateOf(sport, c) === "approval").length;
              return (
                <div key={sport.name}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpanded((list) => (list.includes(sport.name) ? list.filter((n) => n !== sport.name) : [...list, sport.name]))}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <ChevronRight className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-90")} />
                    <span className={cn("min-w-0 flex-1 truncate", sport.archived && "text-muted-foreground")}>{content(sport.name)}</span>
                    {sport.archived ? (
                      <StateTag state="archived" small />
                    ) : waiting > 0 && !isOpen ? (
                      <StateTag state="approval" small />
                    ) : (
                      <span className="text-xs font-normal tabular-nums text-muted-foreground">{categories.length}</span>
                    )}
                  </button>
                  {isOpen && (
                    <div className="pb-1 pl-4">
                      <ul>
                        {categories.map((category) => {
                          const active = selection.kind === "category" && selection.sport === sport.name && selection.category === category.name;
                          return (
                            <li key={category.name}>
                              <button
                                type="button"
                                onClick={() => open({ kind: "category", sport: sport.name, category: category.name })}
                                aria-current={active ? "true" : undefined}
                                className={cn(
                                  "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50",
                                  active && "bg-muted font-medium",
                                )}
                              >
                                <span className="min-w-0 truncate">{content(category.name)}</span>
                                <StateTag state={stateOf(sport, category)} small />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                      {manage && (
                        <div className="flex gap-1">
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-muted-foreground" onClick={() => open({ kind: "newCategory", sport: sport.name })}>
                            <Plus className="size-3.5" />
                            {t("catalog.addCategory")}
                          </Button>
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-muted-foreground" onClick={() => open({ kind: "editSport", sport: sport.name })}>
                            <Pencil className="size-3.5" />
                            {t("catalog.editSport")}
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
          {manage && (
            <div className="border-t p-2">
              <Button size="sm" variant="outline" className="w-full" onClick={() => open({ kind: "newSport" })}>
                <Plus className="size-4" />
                {t("catalog.addSport")}
              </Button>
            </div>
          )}
        </aside>
        <div ref={panelRef} className="min-w-0 scroll-mt-16">{panel}</div>
      </div>

      <Dialog open={Boolean(leaving)} onOpenChange={(value) => !value && setLeaving(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("catx.leaveTitle")}</DialogTitle>
            <DialogDescription>{t("catx.leaveText")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLeaving(null)}>{t("catx.stay")}</Button>
            <Button
              variant="destructive"
              onClick={() => {
                const next = leaving;
                setLeaving(null);
                setDirty(false);
                next?.go();
              }}
            >
              {t("catx.leave")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
