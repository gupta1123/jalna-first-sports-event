"use client";

import { Suspense, type ReactNode } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Topbar } from "@/components/Topbar";

/** Sports workspace with one sidebar, shared by visitors, participants and organizers. */
export function CarnivalDashboardFrame({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      <div className="min-h-screen w-full flex">
        {/* They read the address bar, so a statically built page needs a boundary around them. */}
        <Suspense fallback={null}>
          <AppSidebar />
        </Suspense>
        <div className="flex flex-1 min-h-screen min-w-0 flex-col">
          <Suspense fallback={null}>
            <Topbar />
          </Suspense>
          <main className="p-4 sm:p-6 flex-1">
            <div className="mx-auto max-w-6xl">
              {children}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
