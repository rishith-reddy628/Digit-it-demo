import { hasAdminSecretKey } from "@/lib/supabase/admin";
import { UserManager } from "@/components/admin/user-manager";

export const metadata = {
  title: "Students | Admin",
};

export default function StudentsPage() {
  return (
    <UserManager
      key="student"
      role="student"
      secretKeyConfigured={hasAdminSecretKey()}
    />
  );
}
