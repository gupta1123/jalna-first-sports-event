"use client";

import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { AppearanceControls } from "@/components/AppearanceControls";
import { useLanguage } from "@/components/LanguageProvider";
import { tr } from "@/lib/i18n";

export function Topbar() {
  const pathname = usePathname();
  const { lang, setLang } = useLanguage();
  return (
    <header className="flex flex-wrap items-center gap-3 border-b bg-background/80 px-4 py-3 backdrop-blur">
      <SidebarTrigger className="md:hidden" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{tr(lang, pathname.startsWith("/events") ? "sidebar.nav.organizerDesk" : "sidebar.nav.participantPortal")}</p>
        <p className="text-xs text-muted-foreground">Jalna First Sports Event</p>
      </div>
      <div className="flex items-center gap-1" aria-label="Language">
        {(["en", "hi", "mr"] as const).map((code) => (
          <Button key={code} size="sm" variant={lang === code ? "secondary" : "ghost"} onClick={() => setLang(code)} aria-label={tr(lang, `lang.${code}`)} aria-pressed={lang === code}>
            {code.toUpperCase()}
          </Button>
        ))}
      </div>
      <AppearanceControls lang={lang} />
    </header>
  );
}
