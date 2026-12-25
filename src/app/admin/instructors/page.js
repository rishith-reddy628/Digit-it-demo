import { hasAdminSecretKey } from "@/lib/supabase/admin";
import { UserManager } from "@/components/admin/user-manager";

export const metadata = {
  title: "Instructors | Admin",
};

export default function InstructorsPage() {
  return (
    <UserManager
      key="instructor"
      role="instructor"
      secretKeyConfigured={hasAdminSecretKey()}
    />
  );
}
