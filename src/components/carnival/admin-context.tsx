"use client";

import { createContext, Suspense, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  RefreshCw,
} from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  carnivalSWRConfig,
  getAdminWorkspace,
  getCarnivalMe,
  getPublicCarnival,
} from "@/lib/carnival/api";
import type { AdminWorkspace, PublicCarnival } from "@/lib/carnival/types";
import { organizerHref } from "@/lib/carnival/registration-navigation";
import { cn } from "@/lib/utils";
import { Busy, Empty, ErrorPanel } from "./shared";
import { Button } from "@/components/ui/button";
import { useEventsT } from "./i18n";
import { PageBackLink } from "./page-back-link";

export const EVENTS_ROOT = "/events";

type AdminContextValue = {
  workspace: AdminWorkspace;
  publicData: PublicCarnival;
  refresh: () => Promise<void>;
};
const AdminContext = createContext<AdminContextValue | null>(null);

export function CarnivalAdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const me = useSWR("carnival-me", getCarnivalMe, carnivalSWRConfig);
  const data = useSWR(
    me.data?.admin ? "carnival-admin" : null,
    getAdminWorkspace,
    carnivalSWRConfig,
  );
  const info = useSWR("carnival-public", getPublicCarnival, carnivalSWRConfig);
  const { t } = useEventsT();
  if (me.error)
    return (
      <ErrorPanel
        error={me.error}
        loginPath={EVENTS_ROOT}
        retry={() => void me.mutate()}
      />
    );
  if (!me.data) return <Busy label={t("layout.loading")} />;
  if (!me.data.admin)
    return (
      <Empty
        title={t("layout.noAccess")}
        description={t("layout.noAccessHint")}
      >
        <Button asChild variant="outline">
          <Link href="/sports-fest">{t("layout.viewPublic")}</Link>
        </Button>
      </Empty>
    );
  if (data.error || info.error)
    return (
      <ErrorPanel
        error={data.error || info.error}
        retry={() => {
          void data.mutate();
          void info.mutate();
        }}
      />
    );
  if (!data.data || !info.data) return <Busy label={t("layout.loading")} />;

  const refresh = async () => {
    await Promise.all([data.mutate(), info.mutate(), me.mutate()]);
  };
  return (
    <AdminContext.Provider
      value={{ workspace: data.data, publicData: info.data, refresh }}
    >
      <div className="space-y-6">
        {pathname === `${EVENTS_ROOT}/registrations` && (
          <Suspense fallback={null}>
            <RegistrationListBackLink />
          </Suspense>
        )}
        {children}
      </div>
    </AdminContext.Provider>
  );
}

function RegistrationListBackLink() {
  const category = useSearchParams().get("drawCategory");
  const { t } = useEventsT();
  if (!category) return null;
  return (
    <div>
      <PageBackLink
        href={organizerHref("draws", { category })}
        label={t("review.backTo", { page: t("nav.draws") })}
      />
    </div>
  );
}

export function useCarnivalAdmin() {
  const context = useContext(AdminContext);
  if (!context) throw new Error("Events admin context is missing.");
  return context;
}

/* ------------------------------------------------------------------ */
/* Refresh                                                            */
/* ------------------------------------------------------------------ */

export function RefreshWorkspaceButton({ onRefresh }: { onRefresh: () => Promise<void> }) {
  const { t } = useEventsT();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <Button
      size="icon"
      variant="ghost"
      className="size-8"
      aria-label={t("hero.refresh")}
      title={t("hero.refresh")}
      disabled={refreshing}
      onClick={async () => {
        setRefreshing(true);
        try {
          await onRefresh();
        } finally {
          setRefreshing(false);
        }
      }}
    >
      <RefreshCw aria-hidden="true" className={cn("size-4", refreshing && "animate-spin")} />
    </Button>
  );
}
