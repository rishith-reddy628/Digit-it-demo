import { requireStudentPage } from "@/lib/auth";
import { getStudentRecommendations } from "@/services/recommendation-service";
import { RecommendationsView } from "@/components/student/recommendations-view";

export const metadata = {
  title: "Recommendations | Student",
};

export default async function StudentRecommendationsPage() {
  const { supabase, user } = await requireStudentPage();
  const data = await getStudentRecommendations(supabase, user.id);

  return <RecommendationsView data={data} />;
}
