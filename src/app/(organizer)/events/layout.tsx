import { CarnivalAdminLayout } from "@/components/carnival/admin-context";
export default function SportsFestAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <CarnivalAdminLayout>{children}</CarnivalAdminLayout>;
}
