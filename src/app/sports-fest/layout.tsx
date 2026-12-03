import type { Metadata } from "next";
import { CarnivalDashboardFrame } from "@/components/carnival/dashboard-frame";
export const metadata: Metadata = {
  title: "Jalna Sports Fest 2027",
  description:
    "Explore sports, register athletes and teams, and track your Jalna Sports Fest entry.",
};
export default function SportsFestLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Visitors and signed-in users share the sidebar; it shows sign-in or account options.
  return <CarnivalDashboardFrame>{children}</CarnivalDashboardFrame>;
}
