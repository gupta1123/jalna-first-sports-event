import { AdminSettings, SettingsPublicPages } from "@/components/carnival/admin-settings";

export default function SportsFestSettingsPage() {
  return (
    <div className="space-y-5">
      <SettingsPublicPages />
      <AdminSettings />
    </div>
  );
}
