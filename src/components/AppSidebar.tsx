"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import Cookies from "js-cookie";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import useSWR, { useSWRConfig } from "swr";
import { BookOpen, CalendarDays, ChevronRight, ChevronsUpDown, ClipboardList, Clock, PenLine, Home, History, LayoutDashboard, LogIn, LogOut, Settings, ShieldCheck, SlidersHorizontal, Swords, Trophy, Users, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarHeader, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { carnivalSWRConfig, getAdminWorkspace, getCarnivalMe, getPublicCarnival } from "@/lib/carnival/api";
import { EventSidebarCard } from "@/components/carnival/admin-context";
import { stageOf } from "@/components/carnival/event-insights";
import { useEventsT } from "@/components/carnival/i18n";
import { signOut } from "@/lib/session";

export function AppSidebar(props: ComponentProps<typeof Sidebar>) {
  const pathname = usePathname();
  const tab = useSearchParams().get("tab") ?? "";
  const [signedIn, setSignedIn] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  // Close the account menu on an outside click or Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const esc = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menuOpen]);
  useEffect(() => setSignedIn(!!Cookies.get("ss_token")), [pathname]);
  const { data: me } = useSWR(signedIn ? "carnival-me" : null, getCarnivalMe, carnivalSWRConfig);
  // Same key as the organizer layout, so this reuses its request.
  const { data: workspace } = useSWR(me?.admin ? "carnival-admin" : null, getAdminWorkspace, carnivalSWRConfig);
  const { data: publicData } = useSWR(me?.admin ? "carnival-public" : null, getPublicCarnival, carnivalSWRConfig);
  const { mutate } = useSWRConfig();
  const refreshAll = async () => {
    await Promise.all(["carnival-me", "carnival-admin", "carnival-public"].map((key) => mutate(key)));
  };
  const needsReview = workspace?.registrations.filter((entry) => stageOf(entry) === "review").length;
  const { t } = useEventsT();
  type Item = { href: string; label: string; icon: LucideIcon; count?: number; exact?: boolean; tab?: string };
  const event: Item[] = [
    { href: "/sports-fest", label: "Overview", icon: Home, exact: true },
    { href: "/sports-fest/sports", label: "Sports & categories", icon: Trophy },
    { href: "/sports-fest/rules", label: "Rules", icon: BookOpen },
    { href: "/sports-fest/schedule", label: "Schedule", icon: CalendarDays },
    { href: "/sports-fest/draws", label: "Fixtures & results", icon: Swords },
  ];
  // The jobs run in the order they happen, and are numbered so the order is obvious.
  // Everything that is set once, or looked at rarely, is folded away under Setup.
  const organizer: Item[] = [
    { href: "/events", label: t("nav.overview"), icon: LayoutDashboard, exact: true },
    { href: "/events/registrations", label: `1. ${t("nav.registrations")}`, icon: ClipboardList, count: needsReview || undefined },
    { href: "/events/draws?tab=draws", label: `2. ${t("fl.tab.draws")}`, icon: Swords, tab: "draws" },
    { href: "/events/draws?tab=times", label: `3. ${t("fl.tab.times")}`, icon: Clock, tab: "times" },
    { href: "/events/draws?tab=scores", label: `4. ${t("fl.tab.scores")}`, icon: PenLine, tab: "scores" },
  ];
  const setup: Item[] = [
    { href: "/events/categories", label: t("nav.categories"), icon: SlidersHorizontal },
    { href: "/events/athletes", label: t("nav.athletes"), icon: Users },
    { href: "/events/policy", label: t("nav.policy"), icon: ShieldCheck },
    { href: "/events/audit", label: t("nav.activity"), icon: History },
    { href: "/events/settings", label: t("nav.settings"), icon: Settings },
  ];
  const inOrganizerWorkspace = me?.admin ?? (pathname === "/events" || pathname.startsWith("/events/"));
  const items = inOrganizerWorkspace ? organizer : event;
  const groups: { label?: string; items: Item[] }[] = inOrganizerWorkspace ? [{ items: organizer }] : [{ items: event }];
  const isActive = (item: Item) => {
    if (item.tab) return pathname === "/events/draws" && (tab || "draws") === item.tab;
    return pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`));
  };
  const setupOpen = setup.some((item) => isActive(item));

  return (
    <Sidebar {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href={items[0].href}>
                <Image src="/MyJalna.png" alt="Jalna First" width={32} height={32} className="rounded-lg object-contain" />
                <span className="grid text-left leading-tight">
                  <span className="font-semibold">Jalna First</span>
                  <span className="text-xs text-muted-foreground">Sports Event</span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label ?? "main"}>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton asChild isActive={isActive(item)} tooltip={item.label}>
                      <Link href={item.href}>
                        <item.icon className="size-4" />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                    {item.count !== undefined && <SidebarMenuBadge>{item.count}</SidebarMenuBadge>}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
        {inOrganizerWorkspace && (
          <SidebarGroup>
            <details open={setupOpen || undefined} className="group/setup">
              <summary className="flex h-8 cursor-pointer list-none items-center gap-2 rounded-md px-2 text-xs font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-3 transition-transform group-open/setup:rotate-90" />
                {t("nav.setup")}
              </summary>
              <SidebarGroupContent>
                <SidebarMenu>
                  {setup.map((item) => (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton asChild isActive={isActive(item)} tooltip={item.label}>
                        <Link href={item.href}>
                          <item.icon className="size-4" />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </details>
          </SidebarGroup>
        )}
        {inOrganizerWorkspace && publicData && (
          <div className="mt-auto p-2">
            <EventSidebarCard event={publicData.event} onRefresh={refreshAll} />
          </div>
        )}
      </SidebarContent>
      <SidebarFooter className="border-t p-2">
        {signedIn ? (
          <div ref={menuRef} className="relative">
            {menuOpen && (
              <div role="menu" className="absolute inset-x-0 bottom-full mb-1 rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
                <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent" onClick={() => void signOut()}>
                  <LogOut className="size-4" /> Sign out
                </button>
              </div>
            )}
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
              className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent group-data-[collapsible=icon]:hidden"
            >
              <span className="truncate">{me?.account?.name || me?.account?.email || "My Jalna account"}</span>
              <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
            </button>
          </div>
        ) : (
          <Button variant="outline" className="justify-start" asChild>
            <Link href={`/login?next=${encodeURIComponent(pathname)}`}>
              <LogIn className="size-4" /> Sign in
            </Link>
          </Button>
        )}
        <p className="px-2 text-[11px] text-muted-foreground group-data-[collapsible=icon]:hidden">Powered by Nyx Solutions</p>
      </SidebarFooter>
    </Sidebar>
  );
}
