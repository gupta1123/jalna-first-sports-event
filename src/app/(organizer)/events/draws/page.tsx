import { AdminDraws } from "@/components/carnival/draws";
import { queryText, type PageQuery } from "@/lib/carnival/registration-navigation";

export default async function DrawsPage({ searchParams }: { searchParams: Promise<PageQuery> }) {
  const category = queryText(await searchParams, "category");
  return <AdminDraws key={category} initialCategory={category} />;
}
