import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CheckCircle2, Lightbulb, Lock, XCircle } from "lucide-react";
import { requireStudentPage } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { getStudentResultDetail } from "@/services/student-service";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/states";
import { formatDateTime } from "@/utils/format";

export const metadata = {
  title: "Result Details | Student",
};

export default async function StudentResultDetailPage({ params }) {
  const { supabase, user } = await requireStudentPage();
  const { attemptId } = await params;

  const parsedId = uuidSchema.safeParse(attemptId);
  if (!parsedId.success) notFound();

  let data;
  try {
    data = await getStudentResultDetail(supabase, user.id, parsedId.data);
  } catch (err) {
    if (err instanceof AppError && err.status === 403) {
      redirect("/unauthorized?reason=forbidden");
    }
    if (err instanceof AppError && err.status === 400) {
      redirect(`/student/attempts/${parsedId.data}`);
    }
    if (err instanceof AppError && err.status === 404) notFound();
    throw err;
  }

  const { attempt, topicBreakdown, review } = data;
  const hasWeakTopics = topicBreakdown.some((t) => Number(t.percentage) < 50);

  return (
    <div className="space-y-6">
      <PageHeader
        title={attempt.assessment?.title || "Assessment Result"}
        description={`${attempt.assessment?.course?.course_code} — Attempt #${attempt.attempt_number}`}
        breadcrumbs={[
          { label: "Student", href: "/student/dashboard" },
          { label: "My Results", href: "/student/results" },
          { label: `Attempt #${attempt.attempt_number}` },
        ]}
        actions={
          hasWeakTopics ? (
            <Link
              href="/student/recommendations"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span>View Study Recommendations</span>
            </Link>
          ) : null
        }
      />

      {/* Score Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Marks Obtained</p>
            <p className="mt-1 text-3xl font-semibold text-slate-900 tabular-nums">
              {attempt.obtained_marks} / {attempt.total_marks}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Percentage</p>
            <p className="mt-1 text-3xl font-semibold text-slate-900 tabular-nums">
              {attempt.percentage}%
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Result</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge tone={attempt.is_passed ? "emerald" : "rose"}>
                {attempt.is_passed ? "Passed" : "Not Passed"}
              </Badge>
              {attempt.status === "timed_out" && (
                <Badge tone="amber">Timed Out</Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Pass mark: {attempt.assessment?.passing_percentage}%
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Submitted At</p>
            <p className="mt-1.5 text-sm font-medium text-slate-900 tabular-nums">
              {formatDateTime(attempt.submitted_at)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Topic-wise Breakdown */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Topic-wise Performance</CardTitle>
            <CardDescription>
              Topics scoring below 50% automatically generate learning recommendations.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {topicBreakdown.map((t) => {
            const pct = Number(t.percentage || 0);
            return (
              <div key={t.id}>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-900">{t.topic}</span>
                    <Badge
                      tone={
                        pct >= 75 ? "emerald" : pct < 50 ? "rose" : "amber"
                      }
                    >
                      {pct}%
                    </Badge>
                    {pct < 50 && (
                      <span className="text-xs text-rose-600">
                        Needs improvement
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {t.correct_count}/{t.questions_total} correct ·{" "}
                    {t.obtained_marks}/{t.total_marks} marks
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={
                      pct >= 75
                        ? "h-full rounded-full bg-emerald-500"
                        : pct < 50
                          ? "h-full rounded-full bg-rose-500"
                          : "h-full rounded-full bg-amber-500"
                    }
                    style={{ width: `${pct === 0 ? 0 : Math.max(4, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Answer Review (strictly gated by results_released_at) */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Question &amp; Answer Review</CardTitle>
            <CardDescription>
              {review.resultsReleased
                ? `Answer keys released on ${formatDateTime(review.resultsReleasedAt)}.`
                : "Correct answers and explanations remain hidden until your instructor releases results."}
            </CardDescription>
          </div>
          {!review.resultsReleased && (
            <Badge tone="neutral">
              <Lock className="h-3 w-3" />
              Keys Hidden
            </Badge>
          )}
        </CardHeader>
        <div className="divide-y divide-slate-100">
          {(review.questions || []).map((q) => (
            <div key={q.question_id} className="space-y-3 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-500">
                  <span className="font-semibold text-slate-900">
                    Q{q.question_order}
                  </span>
                  <span>•</span>
                  <span>{q.topic}</span>
                  <span>•</span>
                  <span className="tabular-nums">{q.marks} marks</span>
                </div>
                {review.resultsReleased && (
                  <Badge tone={q.is_correct ? "emerald" : "rose"}>
                    {q.is_correct ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> Correct
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3 w-3" /> Incorrect
                      </>
                    )}
                  </Badge>
                )}
              </div>

              <p className="text-sm font-medium text-slate-900">
                {q.question_text}
              </p>

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                {[
                  ["A", q.option_a],
                  ["B", q.option_b],
                  ["C", q.option_c],
                  ["D", q.option_d],
                ].map(([key, text]) => {
                  const isSelected = q.selected_option === key;
                  const isCorrectOpt =
                    review.resultsReleased && q.correct_option === key;

                  return (
                    <div
                      key={key}
                      className={
                        isCorrectOpt
                          ? "rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 font-medium text-emerald-800"
                          : isSelected
                            ? "rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 font-medium text-indigo-800"
                            : "rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-slate-600"
                      }
                    >
                      <span className="font-semibold">{key}.</span> {text}
                      {isSelected && (
                        <span className="ml-1.5 text-[10px] font-semibold uppercase">
                          (Your answer)
                        </span>
                      )}
                      {isCorrectOpt && (
                        <span className="ml-1.5 text-[10px] font-semibold uppercase">
                          (Correct)
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {review.resultsReleased && q.explanation && (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600">
                  <span className="font-semibold text-slate-700">
                    Explanation:
                  </span>{" "}
                  {q.explanation}
                </p>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
