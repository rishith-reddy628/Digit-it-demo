import Link from "next/link";
import { ArrowRight, Award } from "lucide-react";
import { requireStudentPage } from "@/lib/auth";
import { listStudentResults } from "@/services/student-service";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/states";
import { formatDateTime } from "@/utils/format";

export const metadata = {
  title: "My Results | Student",
};

export default async function StudentResultsPage() {
  const { supabase, user } = await requireStudentPage();
  const results = await listStudentResults(supabase, user.id);

  return (
    <div>
      <PageHeader
        title="My Results"
        description="Finalized assessment scores, pass/fail status, and topic breakdowns."
        breadcrumbs={[
          { label: "Student", href: "/student/dashboard" },
          { label: "My Results" },
        ]}
      />

      <Card>
        {results.length === 0 ? (
          <EmptyState
            icon={Award}
            title="No completed results yet"
            description="Submit a published assessment to see your graded result here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Assessment</th>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3">Attempt</th>
                  <th className="px-5 py-3">Score</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Submitted</th>
                  <th className="px-5 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {row.assessment?.title}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-indigo-700">
                      {row.assessment?.course?.course_code}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                      #{row.attempt_number}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-900 tabular-nums">
                      {row.obtained_marks}/{row.total_marks} ({row.percentage}%)
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={row.is_passed ? "emerald" : "rose"}>
                          {row.is_passed ? "Passed" : "Not Passed"}
                        </Badge>
                        {row.status === "timed_out" && (
                          <Badge tone="amber">Timed Out</Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums">
                      {formatDateTime(row.submitted_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        href={`/student/results/${row.id}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        <span>View</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
