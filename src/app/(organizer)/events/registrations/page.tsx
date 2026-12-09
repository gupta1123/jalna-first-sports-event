import { AdminRegistrations } from "@/components/carnival/admin-registrations";
import type { PageQuery } from "@/lib/carnival/registration-navigation";

export default async function SportsFestRegistrationsPage({
  searchParams,
}: {
  searchParams: Promise<PageQuery>;
}) {
  const query = await searchParams;
  return <AdminRegistrations key={JSON.stringify(query)} query={query} />;
}
