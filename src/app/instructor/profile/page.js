import { requireInstructorPage } from "@/lib/auth";
import { InstructorProfileView } from "@/components/instructor/profile-view";

export const metadata = {
  title: "Profile | Instructor",
};

export default async function InstructorProfilePage() {
  const { profile } = await requireInstructorPage();
  return <InstructorProfileView initialProfile={profile} />;
}
