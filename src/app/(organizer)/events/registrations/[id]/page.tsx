import { RegistrationReview } from "@/components/carnival/registration-review";
export default async function RegistrationReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RegistrationReview id={id} />;
}
