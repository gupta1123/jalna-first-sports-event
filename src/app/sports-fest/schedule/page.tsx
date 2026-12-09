import { EventSchedule } from "@/components/carnival/landing";
import { SettingsBackLink } from "@/components/carnival/page-back-link";

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const { from } = await searchParams;
  const fromSettings = from === "settings";
  return (
    <>
      {fromSettings && <SettingsBackLink />}
      <EventSchedule fromSettings={fromSettings} />
    </>
  );
}
