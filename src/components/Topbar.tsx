"use client";

import Link from "next/link";
import useSWR from "swr";
import { ArrowLeft } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { AppearanceControls } from "@/components/AppearanceControls";
import { useLanguage } from "@/components/LanguageProvider";
import { tr } from "@/lib/i18n";
import { useEventsT } from "@/components/carnival/i18n";
import { carnivalSWRConfig, getAdminWorkspace } from "@/lib/carnival/api";
import { playerName } from "@/lib/carnival/model";
import { registrationReviewOrigin } from "@/lib/carnival/registration-navigation";

export function Topbar() {
  const pathname = usePathname();
  const { lang, setLang } = useLanguage();
  const { t, eventLabel } = useEventsT();
  const params = useSearchParams();
  const tab = params.get("tab") ?? "draws";
  const entryId = /^\/events\/registrations\/([^/]+)\/?$/.exec(pathname)?.[1];
  // Same key the organizer pages load, so this reuses their data.
  const { data: workspace } = useSWR(entryId ? "carnival-admin" : null, getAdminWorkspace, carnivalSWRConfig);
  const entry = entryId ? workspace?.registrations.find((r) => r.id === decodeURIComponent(entryId)) : undefined;
  const category = pathname === "/events/draws" ? params.get("category") : null;
  // Detail pages show a back arrow and the name of the thing being looked at.
  const detail = entryId
    ? { href: registrationReviewOrigin(params.get("back") ?? "").href, title: entry ? entry.name || entry.athletes.map(playerName).join(" & ") || entry.id : t("nav.registrations") }
    : category
      ? { href: "/events/draws?tab=draws", title: eventLabel(category) }
      : null;
  // Organizer pages are named here, so no page needs a title of its own.
  const section = pathname.replace(/^\/events\/?/, "").split("/")[0];
  const organizerTitle = !pathname.startsWith("/events")
    ? ""
    : section === "" ? t("nav.overview")
    : section === "registrations" ? t("nav.registrations")
    : section === "draws" ? t(`fl.tab.${["draws", "times", "scores"].includes(tab) ? tab : "draws"}`)
    : section === "audit" ? t("nav.activity")
    : t(`nav.${section}`);
  return (
    <header className="flex flex-wrap items-center gap-1.5 border-b bg-background/80 px-3 py-2 sm:gap-3 sm:px-4 backdrop-blur">
      <SidebarTrigger className="md:hidden" />
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {detail && (
          <Button asChild variant="ghost" size="icon" className="shrink-0">
            <Link href={detail.href} aria-label={t("fl.back")} title={t("fl.back")}>
              <ArrowLeft className="size-5" />
            </Link>
          </Button>
        )}
        {detail ? (
          <h1 className="truncate text-lg font-semibold">{detail.title}</h1>
        ) : organizerTitle ? (
          <h1 className="truncate text-lg font-semibold">{organizerTitle}</h1>
        ) : (
          <>
            <p className="hidden truncate text-sm font-semibold sm:block">{tr(lang, "sidebar.nav.participantPortal")}</p>
            <p className="hidden truncate text-xs text-muted-foreground md:block">Jalna First Sports Event</p>
          </>
        )}
      </div>
      <div className="flex items-center sm:gap-1" aria-label="Language">
        {(["en", "hi", "mr"] as const).map((code) => (
          <Button key={code} size="sm" className="px-2 sm:px-3" variant={lang === code ? "secondary" : "ghost"} onClick={() => setLang(code)} aria-label={tr(lang, `lang.${code}`)} aria-pressed={lang === code}>
            {code.toUpperCase()}
          </Button>
        ))}
      </div>
      <AppearanceControls lang={lang} />
    </header>
  );
}
