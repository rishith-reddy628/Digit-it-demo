import Link from "next/link";
import { ArrowRight, Clock, FileCheck2, PlayCircle } from "lucide-react";
import { requireStudentPage } from "@/lib/auth";
import { listStudentAssessments } from "@/services/student-service";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/states";
import { formatDateTime } from "@/utils/format";

function AssessmentSection({ title, subtitle, items, badgeTone, badgeLabel, actionLabel }) {
  if (items.length === 0) return null;

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {items.map((item) => (
          <Card key={item.id} className="hover:border-indigo-200">
            <CardContent className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-xs font-semibold text-indigo-700">
                    {item.course?.course_code}
                  </span>
                  <h3 className="mt-0.5 text-base font-semibold text-slate-900">
                    {item.title}
                  </h3>
                </div>
                <Badge tone={badgeTone}>{badgeLabel}</Badge>
              </div>
              {item.description && (
                <p className="line-clamp-2 text-xs leading-5 text-slate-500">
                  {item.description}
                </p>
              )}
              <dl className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center text-xs">
                <div>
                  <dt className="text-slate-500">Duration</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                    {item.duration_minutes} min
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Marks</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                    {item.total_marks}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Attempts left</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                    {item.remainingAttempts} / {item.max_attempts}
                  </dd>
                </div>
              </dl>
              {(item.available_from || item.available_until) && (
                <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Clock className="h-3 w-3" />
                  <span>
                    {item.available_from
                      ? `Opens ${formatDateTime(item.available_from)}`
                      : "Open now"}
                    {item.available_until
                      ? ` · Closes ${formatDateTime(item.available_until)}`
                      : ""}
                  </span>
                </p>
              )}
              <div className="flex justify-end pt-1">
                {item.activeAttempt ? (
                  <Link
                    href={`/student/attempts/${item.activeAttempt.id}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-medium text-white hover:bg-amber-700"
                  >
                    <PlayCircle className="h-3.5 w-3.5" />
                    <span>Resume Attempt</span>
                  </Link>
                ) : item.remainingAttempts === 0 && item.latestFinalized ? (
                  <Link
                    href={`/student/results/${item.latestFinalized.id}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <span>View Result</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <Link
                    href={`/student/assessments/${item.id}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    <span>{actionLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}

export const metadata = {
  title: "Assessments | Student",
};

export default async function StudentAssessmentsPage() {
  const { supabase, user } = await requireStudentPage();
  const { available, upcoming, inProgress, completed } =
    await listStudentAssessments(supabase, user.id);

  const isEmpty =
    available.length === 0 &&
    upcoming.length === 0 &&
    inProgress.length === 0 &&
    completed.length === 0;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Assessments"
        description="Published assessments for your actively enrolled courses."
        breadcrumbs={[
          { label: "Student", href: "/student/dashboard" },
          { label: "Assessments" },
        ]}
      />

      {isEmpty ? (
        <Card>
          <EmptyState
            icon={FileCheck2}
            title="No assessments available yet"
            description="Once you are enrolled in an active course with a published assessment, it will appear here."
          />
        </Card>
      ) : (
        <>
          <AssessmentSection
            title="In Progress"
            subtitle="Resume your active timed attempt — your timer continues on the server."
            items={inProgress}
            badgeTone="amber"
            badgeLabel="In progress"
            actionLabel="Resume"
          />
          <AssessmentSection
            title="Available Now"
            subtitle="Eligible published assessments you can start."
            items={available}
            badgeTone="emerald"
            badgeLabel="Open"
            actionLabel="View Instructions"
          />
          <AssessmentSection
            title="Upcoming"
            subtitle="Scheduled assessments that have not opened yet."
            items={upcoming}
            badgeTone="indigo"
            badgeLabel="Upcoming"
            actionLabel="View Details"
          />
          <AssessmentSection
            title="Completed"
            subtitle="Assessments where all permitted attempts are completed."
            items={completed}
            badgeTone="neutral"
            badgeLabel="Completed"
            actionLabel="View Summary"
          />
        </>
      )}
    </div>
  );
}
