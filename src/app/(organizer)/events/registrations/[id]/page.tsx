import { RegistrationReview } from "@/components/carnival/registration-review";
import { queryText, registrationReviewOrigin, type PageQuery } from "@/lib/carnival/registration-navigation";

export default async function RegistrationReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<PageQuery>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const origin = registrationReviewOrigin(queryText(query, "back"));
  const run = { on: queryText(query, "queue") === "1", event: queryText(query, "event"), done: queryText(query, "done") };
  return <RegistrationReview key={id} id={id} origin={origin} run={run} />;
}
