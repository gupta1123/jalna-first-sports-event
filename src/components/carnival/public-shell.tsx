"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Cookies from "js-cookie";
import useSWR from "swr";
import { Button } from "@/components/ui/button";
import { AppearanceControls } from "@/components/AppearanceControls";
import { useLanguage } from "@/components/LanguageProvider";
import { carnivalSWRConfig, getCarnivalMe } from "@/lib/carnival/api";
import { signOut } from "@/lib/session";

export function CarnivalPublicShell({
  children,
  embedded = false,
}: {
  children: ReactNode;
  embedded?: boolean;
}) {
  const pathname = usePathname();
  const { lang, setLang } = useLanguage();
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => setSignedIn(!!Cookies.get("ss_token")), [pathname]);
  const me = useSWR(
    signedIn ? "carnival-me" : null,
    getCarnivalMe,
    carnivalSWRConfig,
  );
  if (embedded) {
    const tabs = [
      { href: "/sports-fest", label: "Explore sports", active: pathname === "/sports-fest" },
      { href: "/sports-fest/draws", label: "Fixtures & results", active: pathname === "/sports-fest/draws" },
      { href: "/sports-fest/my-registrations", label: "My registrations", active: pathname.startsWith("/sports-fest/my-registrations") },
    ];
    return (
      <div className="space-y-6">
        <nav aria-label="Sports Fest" className="flex flex-wrap items-center gap-1 border-b pb-3">
          {tabs.map((tab) => (
            <Button key={tab.href} variant={tab.active ? "secondary" : "ghost"} size="sm" asChild>
              <Link href={tab.href} aria-current={tab.active ? "page" : undefined}>
                {tab.label}
              </Link>
            </Button>
          ))}
        </nav>
        {children}
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            className="flex items-center gap-3 font-semibold"
            href="/sports-fest"
          >
            <span className="flex size-8 items-center justify-center overflow-hidden rounded-lg">
              <Image
                src="/MyJalna.png"
                width={32}
                height={32}
                alt="My Jalna"
                className="object-contain"
              />
            </span>
            <span>
              Jalna First
              <span className="block text-xs font-normal text-muted-foreground">
                Sports Event · Season 1.0
              </span>
            </span>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1" aria-label="Language">
              {(["en", "hi", "mr"] as const).map((code) => (
                <Button key={code} size="sm" variant={lang === code ? "secondary" : "ghost"} onClick={() => setLang(code)} aria-pressed={lang === code}>
                  {code.toUpperCase()}
                </Button>
              ))}
            </div>
            <AppearanceControls lang={lang} />
          </div>
          <nav
            aria-label="Sports Fest"
            className="flex w-full flex-wrap items-center gap-1 border-t pt-3"
          >
            <Button
              variant={pathname === "/sports-fest" ? "secondary" : "ghost"}
              size="sm"
              asChild
            >
              <Link
                href="/sports-fest"
                aria-current={pathname === "/sports-fest" ? "page" : undefined}
              >
                Explore sports
              </Link>
            </Button>
            <Button
              variant={
                pathname === "/sports-fest/draws" ? "secondary" : "ghost"
              }
              size="sm"
              asChild
            >
              <Link href="/sports-fest/draws">Fixtures & results</Link>
            </Button>
            <Button
              variant={
                pathname.startsWith("/sports-fest/my-registrations")
                  ? "secondary"
                  : "ghost"
              }
              size="sm"
              asChild
            >
              <Link href="/sports-fest/my-registrations">My registrations</Link>
            </Button>
            {me.data?.admin && (
              <Button variant="outline" size="sm" asChild>
                <Link href="/events">Organizer desk</Link>
              </Button>
            )}
            {signedIn && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void signOut()}
              >
                Sign out
              </Button>
            )}
            {!signedIn && <Button size="sm" variant="outline" asChild><Link href="/login">Sign in</Link></Button>}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</main>
      <footer className="mt-6 border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-muted-foreground sm:px-6">
          <span>Jalna First Sports Event · Jalna First Citizen Forum</span>
          <Link href="/sports-fest" className="underline underline-offset-4">
            Explore sports
          </Link>
          <span>Powered by Nyx Solutions</span>
        </div>
      </footer>
    </div>
  );
}
