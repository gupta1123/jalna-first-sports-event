"use client";

import { useEffect, useState, type ComponentProps } from "react";
import Cookies from "js-cookie";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import { BookOpen, CalendarDays, ClipboardList, Home, History, LayoutDashboard, LogIn, LogOut, Settings, ShieldCheck, SlidersHorizontal, Swords, Trophy, UserPlus, Users, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { carnivalSWRConfig, getAdminWorkspace, getCarnivalMe } from "@/lib/carnival/api";
import { stageOf } from "@/components/carnival/event-insights";
import { useEventsT } from "@/components/carnival/i18n";
import { signOut } from "@/lib/session";

export function AppSidebar(props: ComponentProps<typeof Sidebar>) {
  const pathname = usePathname();
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => setSignedIn(!!Cookies.get("ss_token")), [pathname]);
  const { data: me } = useSWR(signedIn ? "carnival-me" : null, getCarnivalMe, carnivalSWRConfig);
  // Same key as the organizer layout, so this reuses its request.
  const { data: workspace } = useSWR(me?.admin ? "carnival-admin" : null, getAdminWorkspace, carnivalSWRConfig);
  const needsReview = workspace?.registrations.filter((entry) => stageOf(entry) === "review").length;
  const { t } = useEventsT();
  type Item = { href: string; label: string; icon: LucideIcon; count?: number; exact?: boolean };
  const event: Item[] = [
    { href: "/sports-fest", label: "Overview", icon: Home, exact: true },
    { href: "/sports-fest/sports", label: "Sports & categories", icon: Trophy },
    { href: "/sports-fest/rules", label: "Rules", icon: BookOpen },
    { href: "/sports-fest/schedule", label: "Schedule", icon: CalendarDays },
    { href: "/sports-fest/draws", label: "Fixtures & results", icon: Swords },
  ];
  const participant: Item[] = [
    { href: "/sports-fest/register", label: "Register", icon: UserPlus },
    { href: "/sports-fest/my-registrations", label: "My registrations", icon: ClipboardList },
  ];
  const organizer: Item[] = [
    { href: "/events", label: t("nav.overview"), icon: LayoutDashboard, exact: true },
    { href: "/events/registrations", label: t("nav.registrations"), icon: ClipboardList, count: needsReview || undefined },
    { href: "/events/athletes", label: t("nav.athletes"), icon: Users },
    { href: "/events/categories", label: t("nav.categories"), icon: SlidersHorizontal },
    { href: "/events/draws", label: t("nav.draws"), icon: Swords },
    { href: "/events/policy", label: t("nav.policy"), icon: ShieldCheck },
    { href: "/events/audit", label: t("nav.activity"), icon: History },
    { href: "/events/settings", label: t("nav.settings"), icon: Settings },
  ];
  const groups = [
    { title: "Sports Fest", items: event },
    { title: "My entries", items: participant },
    ...(me?.admin ? [{ title: "Organizer desk", items: organizer }] : []),
  ];
  const isActive = (item: Item) => pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`));

  return (
    <Sidebar {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/sports-fest">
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
          <SidebarGroup key={group.title}>
            <SidebarGroupLabel>{group.title}</SidebarGroupLabel>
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
      </SidebarContent>
      <SidebarFooter className="border-t p-3">
        {me?.account && (
          <div className="truncate px-2 text-sm text-muted-foreground">{me.account.name || me.account.email || "My Jalna account"}</div>
        )}
        {signedIn ? (
          <Button variant="ghost" className="justify-start" onClick={() => void signOut()}>
            <LogOut className="size-4" /> Sign out
          </Button>
        ) : (
          <Button variant="outline" className="justify-start" asChild>
            <Link href={`/login?next=${encodeURIComponent(pathname)}`}>
              <LogIn className="size-4" /> Sign in
            </Link>
          </Button>
        )}
        <p className="px-2 text-xs text-muted-foreground">Powered by Nyx Solutions</p>
      </SidebarFooter>
    </Sidebar>
  );
}
