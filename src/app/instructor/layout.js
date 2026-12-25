import { requireInstructorPage } from "@/lib/auth";
import { InstructorShell } from "@/components/layout/instructor-shell";
import { ToastProvider } from "@/components/ui/toast";

export const dynamic = "force-dynamic";

export default async function InstructorLayout({ children }) {
  const { profile } = await requireInstructorPage();

  return (
    <ToastProvider>
      <InstructorShell profile={profile}>{children}</InstructorShell>
    </ToastProvider>
  );
}
