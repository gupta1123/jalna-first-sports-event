import { AdminAthletes } from "@/components/carnival/admin-support";
import type { PageQuery } from "@/lib/carnival/registration-navigation";

export default async function AthletesPage({ searchParams }: { searchParams: Promise<PageQuery> }) {
  const query = await searchParams;
  return <AdminAthletes key={JSON.stringify(query)} query={query} />;
}
