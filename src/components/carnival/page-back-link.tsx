"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEventsT } from "./i18n";

export function PageBackLink({ href, label, className }: { href: string; label: string; className?: string }) {
  return (
    <Link
      href={href}
      className={cn("inline-flex min-h-8 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground", className)}
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      {label}
    </Link>
  );
}

export function SettingsBackLink() {
  const { t } = useEventsT();
  return <PageBackLink href="/events/settings" label={t("review.backTo", { page: t("nav.settings") })} className="mb-4" />;
}
