import { requireStudentPage } from "@/lib/auth";
import { StudentShell } from "@/components/layout/student-shell";
import { ToastProvider } from "@/components/ui/toast";

export const dynamic = "force-dynamic";

export default async function StudentLayout({ children }) {
  const { profile } = await requireStudentPage();

  return (
    <ToastProvider>
      <StudentShell profile={profile}>{children}</StudentShell>
    </ToastProvider>
  );
}
