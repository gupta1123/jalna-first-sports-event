"use client";

import type { ReactNode } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Topbar } from "@/components/Topbar";
import { CarnivalPublicShell } from "@/components/carnival/public-shell";

/** Sports-only workspace shared by signed-in participants and organizers. */
export function CarnivalDashboardFrame({ children, participant = false }: { children: ReactNode; participant?: boolean }) {
  return (
    <SidebarProvider>
      <div className="min-h-screen w-full flex">
        <AppSidebar />
        <div className="flex flex-1 min-h-screen min-w-0 flex-col">
          <Topbar />
          <main className="p-4 sm:p-6 flex-1">
            <div className="mx-auto max-w-6xl">
              {participant ? <CarnivalPublicShell embedded>{children}</CarnivalPublicShell> : children}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
