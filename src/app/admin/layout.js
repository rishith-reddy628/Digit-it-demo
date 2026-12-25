import { requireAdminPage } from "@/lib/auth";
import { AdminShell } from "@/components/layout/admin-shell";
import { ToastProvider } from "@/components/ui/toast";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }) {
  const { profile } = await requireAdminPage();

  return (
    <ToastProvider>
      <AdminShell profile={profile}>{children}</AdminShell>
    </ToastProvider>
  );
}
