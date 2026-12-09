import { EventRules } from "@/components/carnival/landing";
import { SettingsBackLink } from "@/components/carnival/page-back-link";

export default async function RulesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const { from } = await searchParams;
  return (
    <>
      {from === "settings" && <SettingsBackLink />}
      <EventRules />
    </>
  );
}
