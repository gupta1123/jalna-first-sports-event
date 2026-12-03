import type { ReactNode } from "react";
import { CarnivalDashboardFrame } from "@/components/carnival/dashboard-frame";

export default function OrganizerLayout({ children }: { children: ReactNode }) {
  return <CarnivalDashboardFrame>{children}</CarnivalDashboardFrame>;
}
