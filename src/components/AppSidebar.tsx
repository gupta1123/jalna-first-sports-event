"use client";

import type { ComponentProps } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import { ClipboardList, History, LayoutDashboard, LogOut, Settings, ShieldCheck, SlidersHorizontal, Swords, Trophy, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { carnivalSWRConfig, getCarnivalMe } from "@/lib/carnival/api";
import { useEventsT } from "@/components/carnival/i18n";
import { signOut } from "@/lib/session";

export function AppSidebar(props: ComponentProps<typeof Sidebar>) {
  const pathname = usePathname();
  const { data: me } = useSWR("carnival-me", getCarnivalMe, carnivalSWRConfig);
  const { t } = useEventsT();
  const participant = [
    { href: "/sports-fest", label: "Explore sports", icon: Trophy },
    { href: "/sports-fest/draws", label: "Fixtures & results", icon: Swords },
    { href: "/sports-fest/my-registrations", label: "My registrations", icon: ClipboardList },
  ];
  const organizer = [
    { href: "/events", label: t("nav.overview"), icon: LayoutDashboard },
    { href: "/events/registrations", label: t("nav.registrations"), icon: ClipboardList },
    { href: "/events/athletes", label: t("nav.athletes"), icon: Users },
    { href: "/events/categories", label: t("nav.categories"), icon: SlidersHorizontal },
    { href: "/events/draws", label: t("nav.draws"), icon: Swords },
    { href: "/events/policy", label: t("nav.policy"), icon: ShieldCheck },
    { href: "/events/audit", label: t("nav.activity"), icon: History },
    { href: "/events/settings", label: t("nav.settings"), icon: Settings },
  ];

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
        {[{ title: "Participant portal", items: participant }, ...(me?.admin ? [{ title: "Organizer desk", items: organizer }] : [])].map((group) => (
          <SidebarGroup key={group.title}>
            <SidebarGroupLabel>{group.title}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton asChild isActive={pathname === item.href || (item.href !== "/sports-fest" && item.href !== "/events" && pathname.startsWith(`${item.href}/`))}>
                      <Link href={item.href}>
                        <item.icon className="size-4" />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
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
        <Button variant="ghost" className="justify-start" onClick={() => void signOut()}>
          <LogOut className="size-4" /> Sign out
        </Button>
        <p className="px-2 text-xs text-muted-foreground">Powered by Nyx Solutions</p>
      </SidebarFooter>
    </Sidebar>
  );
}
