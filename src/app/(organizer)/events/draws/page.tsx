import { AdminDraws } from "@/components/carnival/draws";
import { MatchesHub } from "@/components/carnival/matches-hub";
import { queryText, type PageQuery } from "@/lib/carnival/registration-navigation";

/** With a category: that one draw. Without: the Matches page for the whole event. */
export default async function DrawsPage({ searchParams }: { searchParams: Promise<PageQuery> }) {
  const query = await searchParams;
  const category = queryText(query, "category");
  if (category) return <AdminDraws key={category} initialCategory={category} />;
  return <MatchesHub key={JSON.stringify(query)} initialTab={queryText(query, "tab")} initialEvent={queryText(query, "event")} />;
}
