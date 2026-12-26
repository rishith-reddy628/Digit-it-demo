import { requireInstructorPage } from "@/lib/auth";
import { AnalyticsView } from "@/components/instructor/analytics-view";

export const metadata = {
  title: "Analytics | Instructor",
};

export default async function InstructorAnalyticsPage() {
  await requireInstructorPage();
  return <AnalyticsView />;
}
