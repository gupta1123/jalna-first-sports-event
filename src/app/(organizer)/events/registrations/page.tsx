import { AdminRegistrations } from "@/components/carnival/admin-registrations";

export default async function SportsFestRegistrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string; sport?: string }>;
}) {
  const { show = "", sport = "" } = await searchParams;
  return <AdminRegistrations key={`${show}|${sport}`} show={show} initialSport={sport} />;
}
