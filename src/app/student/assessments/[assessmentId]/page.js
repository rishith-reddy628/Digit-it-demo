import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, ArrowRight, Clock, ShieldCheck } from "lucide-react";
import { requireStudentPage } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { getAssessmentInstructions } from "@/services/student-service";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/states";
import { StartAssessmentButton } from "@/components/student/start-assessment-button";
import { formatDateTime } from "@/utils/format";

export const metadata = {
  title: "Assessment Instructions | Student",
};

export default async function AssessmentInstructionsPage({ params }) {
  const { supabase, user } = await requireStudentPage();
  const { assessmentId } = await params;

  const parsedId = uuidSchema.safeParse(assessmentId);
  if (!parsedId.success) notFound();

  let data;
  try {
    data = await getAssessmentInstructions(supabase, user.id, parsedId.data);
  } catch (err) {
    if (err instanceof AppError && err.status === 403) {
      redirect("/unauthorized?reason=forbidden");
    }
    if (err instanceof AppError && err.status === 404) notFound();
    throw err;
  }

  const {
    assessment,
    attempts,
    activeAttempt,
    remainingAttempts,
    canStart,
    isUpcoming,
    isClosed,
  } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title={assessment.title}
        description={assessment.description || `${assessment.course?.course_code} — ${assessment.course?.title}`}
        breadcrumbs={[
          { label: "Student", href: "/student/dashboard" },
          { label: "Assessments", href: "/student/assessments" },
          { label: assessment.title },
        ]}
      />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Assessment Instructions</CardTitle>
            <CardDescription>
              {assessment.course?.course_code} — {assessment.course?.title}
            </CardDescription>
          </div>
          <Badge tone={activeAttempt ? "amber" : canStart ? "emerald" : "neutral"}>
            {activeAttempt
              ? "In progress"
              : isUpcoming
                ? "Upcoming"
                : isClosed
                  ? "Closed"
                  : remainingAttempts === 0
                    ? "No attempts left"
                    : "Ready"}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-6">
          <dl className="grid grid-cols-2 gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <dt className="text-xs text-slate-500">Questions</dt>
              <dd className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                {assessment.question_count}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Total Marks</dt>
              <dd className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                {assessment.total_marks}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Duration</dt>
              <dd className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                {assessment.duration_minutes} min
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Pass %</dt>
              <dd className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                {assessment.passing_percentage}%
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Max Attempts</dt>
              <dd className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                {assessment.max_attempts}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Remaining</dt>
              <dd className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                {remainingAttempts}
              </dd>
            </div>
          </dl>

          <ul className="space-y-2.5 text-sm text-slate-600">
            <li className="flex items-start gap-2.5">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              <span>
                The timer starts on the server the moment you begin and continues
                even if you refresh, navigate away, or close the browser.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              <span>
                Every answer is saved directly to the database. When time runs
                out, your attempt is automatically finalized with saved answers.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Once submitted, an attempt cannot be edited. Correct answers and
                explanations remain hidden until released by your instructor.
              </span>
            </li>
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <Link
              href="/student/assessments"
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              ← Back to assessments
            </Link>
            <StartAssessmentButton
              assessmentId={assessment.id}
              hasActiveAttempt={Boolean(activeAttempt)}
              disabled={!canStart}
            />
          </div>
        </CardContent>
      </Card>

      {attempts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Your Previous Attempts</CardTitle>
          </CardHeader>
          <ul className="divide-y divide-slate-100">
            {attempts.map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900">
                    Attempt #{a.attempt_number}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    Started {formatDateTime(a.started_at)}
                    {a.submitted_at
                      ? ` · Submitted ${formatDateTime(a.submitted_at)}`
                      : ""}
                  </p>
                </div>
                {a.status === "in_progress" ? (
                  <Link
                    href={`/student/attempts/${a.id}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                  >
                    <span>Resume</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                ) : (
                  <div className="flex items-center gap-3">
                    <Badge tone={a.is_passed ? "emerald" : "rose"}>
                      {a.percentage}% ({a.obtained_marks}/{a.total_marks})
                    </Badge>
                    <Link
                      href={`/student/results/${a.id}`}
                      className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                    >
                      View result →
                    </Link>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
