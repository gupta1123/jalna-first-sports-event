import { AdminOverview } from "@/components/carnival/admin-overview";
import { EventStageBar } from "@/components/carnival/event-stages-card";
export default function SportsFestAdminPage() {
  return (
    <div className="space-y-4">
      <EventStageBar />
      <AdminOverview />
    </div>
  );
}
