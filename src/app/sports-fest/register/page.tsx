import { CarnivalRegistrationForm } from "@/components/carnival/registration-form";
export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string }>;
}) {
  const { event } = await searchParams;
  return <CarnivalRegistrationForm initialEvent={event} />;
}
