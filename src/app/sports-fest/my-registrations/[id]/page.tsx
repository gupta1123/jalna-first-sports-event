import { MyRegistrations } from "@/components/carnival/my-registrations";
export default async function RegistrationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <MyRegistrations id={id} />;
}
