import { requireStudentPage } from "@/lib/auth";
import { StudentProfileView } from "@/components/student/profile-view";

export const metadata = {
  title: "Profile | Student",
};

export default async function StudentProfilePage() {
  const { profile } = await requireStudentPage();
  return <StudentProfileView initialProfile={profile} />;
}
