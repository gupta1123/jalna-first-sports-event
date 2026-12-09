import { PublicDraws } from "@/components/carnival/draws";
import { SettingsBackLink } from "@/components/carnival/page-back-link";

export default async function DrawsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const { from } = await searchParams;
  return (
    <>
      {from === "settings" && <SettingsBackLink />}
      <PublicDraws />
    </>
  );
}
