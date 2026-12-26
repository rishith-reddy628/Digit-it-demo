"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Eye,
  FileCheck2,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/utils/format";

const CATEGORY_TONES = {
  strong: "emerald",
  good: "indigo",
  needs_improvement: "amber",
  weak: "rose",
  unattempted: "neutral",
};

const BAR_COLORS = {
  strong: "bg-emerald-500",
  good: "bg-indigo-500",
  needs_improvement: "bg-amber-500",
  weak: "bg-rose-500",
};

function MetricCard({ label, value, sublabel, icon: Icon, tone = "indigo" }) {
  const toneClass =
    tone === "rose"
      ? "bg-rose-50 text-rose-600"
      : tone === "emerald"
        ? "bg-emerald-50 text-emerald-600"
        : tone === "amber"
          ? "bg-amber-50 text-amber-600"
          : "bg-indigo-50 text-indigo-600";

  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {value}
          </p>
          {sublabel && (
            <p className="mt-1 truncate text-xs text-slate-500">{sublabel}</p>
          )}
        </div>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${toneClass}`}
        >
          <Icon className="h-4.5 w-4.5" aria-hidden="true" />
        </div>
      </CardContent>
    </Card>
  );
}

export function AnalyticsView() {
  const toast = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // Filters
  const [courseId, setCourseId] = useState("");
  const [assessmentId, setAssessmentId] = useState("");
  const [topic, setTopic] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [category, setCategory] = useState("all");

  // Student drill-down modal
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [studentDetail, setStudentDetail] = useState(null);
  const [studentLoading, setStudentLoading] = useState(false);

  const reload = useCallback(() => setReloadTick((t) => t + 1), []);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (courseId) params.set("courseId", courseId);
    if (assessmentId) params.set("assessmentId", assessmentId);
    if (topic.trim()) params.set("topic", topic.trim());
    if (fromDate) params.set("fromDate", fromDate);
    if (toDate) params.set("toDate", toDate);
    if (category && category !== "all") params.set("category", category);

    fetch(`/api/instructor/analytics?${params.toString()}`, {
      cache: "no-store",
    })
      .then((r) => r.json().then((json) => ({ ok: r.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok || !json?.ok) {
          throw new Error(json?.error || "Failed to load analytics.");
        }
        setData(json.data);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Unable to load analytics.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [assessmentId, category, courseId, fromDate, reloadTick, toDate, topic]);

  async function openStudentDetail(studentId) {
    setStudentModalOpen(true);
    setStudentDetail(null);
    setStudentLoading(true);
    try {
      const res = await fetch(
        `/api/instructor/students/${studentId}/analytics`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Unable to load student analytics.");
      }
      setStudentDetail(json.data);
    } catch (err) {
      toast.error(err.message || "Failed to load student details.");
      setStudentModalOpen(false);
    } finally {
      setStudentLoading(false);
    }
  }

  function resetFilters() {
    setCourseId("");
    setAssessmentId("");
    setTopic("");
    setFromDate("");
    setToDate("");
    setCategory("all");
  }

  const overview = data?.overview;
  const passFail = data?.passFailDistribution || { passed: 0, failed: 0 };
  const totalPassFail = passFail.passed + passFail.failed;
  const passWidth =
    totalPassFail > 0 ? Math.round((passFail.passed / totalPassFail) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Performance Analytics"
        description="Real-time deterministic class and student performance metrics scoped strictly to your assigned courses."
        breadcrumbs={[
          { label: "Instructor", href: "/instructor/dashboard" },
          { label: "Analytics" },
        ]}
      />

      {/* Filters */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <Select
            aria-label="Filter by course"
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value);
              setAssessmentId("");
            }}
          >
            <option value="">All assigned courses</option>
            {(data?.filterOptions?.courses || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.course_code} — {c.title}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by assessment"
            value={assessmentId}
            onChange={(e) => setAssessmentId(e.target.value)}
          >
            <option value="">All assessments</option>
            {(data?.filterOptions?.assessments || [])
              .filter((a) => !courseId || a.courseId === courseId)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
          </Select>

          <Select
            aria-label="Filter by topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          >
            <option value="">All topics</option>
            {(data?.filterOptions?.topics || []).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="all">All categories</option>
            <option value="strong">Strong (80–100%)</option>
            <option value="good">Good (60–79%)</option>
            <option value="needs_improvement">Needs Improvement (50–59%)</option>
            <option value="weak">Weak (&lt;50%)</option>
          </Select>

          <Input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />

          <div className="flex gap-2">
            <Input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
            <Button variant="secondary" size="sm" onClick={resetFilters}>
              Reset
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <Card>
          <LoadingState label="Computing analytics from database records..." />
        </Card>
      ) : error ? (
        <Card>
          <ErrorState message={error} onRetry={reload} />
        </Card>
      ) : (
        <>
          {/* KPI Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Enrolled Students"
              value={overview.enrolledStudents}
              sublabel={`${overview.totalAssessments} assessments`}
              icon={Users}
            />
            <MetricCard
              label="Completed Attempts"
              value={overview.completedAttempts}
              sublabel={`${overview.pendingAttempts} in progress`}
              icon={FileCheck2}
            />
            <MetricCard
              label="Average Score"
              value={
                overview.averageScore === null
                  ? "—"
                  : `${overview.averageScore}%`
              }
              sublabel={
                overview.highestScore === null
                  ? "No finalized attempts yet"
                  : `High ${overview.highestScore}% · Low ${overview.lowestScore}%`
              }
              icon={Award}
              tone="emerald"
            />
            <MetricCard
              label="Pass Rate"
              value={
                overview.passPercentage === null
                  ? "—"
                  : `${overview.passPercentage}%`
              }
              sublabel={`${overview.studentsNeedingAttention} student${overview.studentsNeedingAttention === 1 ? "" : "s"} needing attention`}
              icon={
                overview.studentsNeedingAttention > 0
                  ? AlertTriangle
                  : CheckCircle2
              }
              tone={overview.studentsNeedingAttention > 0 ? "rose" : "emerald"}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Pass / Fail Distribution */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Pass / Fail Distribution</CardTitle>
                  <CardDescription>
                    Across {totalPassFail} finalized attempt
                    {totalPassFail === 1 ? "" : "s"}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                {totalPassFail === 0 ? (
                  <EmptyState
                    icon={BarChart3}
                    title="No finalized attempts yet"
                    description="Pass/fail distribution appears once students submit assessments."
                  />
                ) : (
                  <div className="space-y-4">
                    <div className="flex h-4 w-full overflow-hidden rounded-full bg-rose-100">
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${passWidth}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full bg-emerald-500" />
                        <span className="text-slate-700">
                          Passed:{" "}
                          <strong className="tabular-nums">
                            {passFail.passed}
                          </strong>{" "}
                          ({passWidth}%)
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full bg-rose-400" />
                        <span className="text-slate-700">
                          Needs Review / Failed:{" "}
                          <strong className="tabular-nums">
                            {passFail.failed}
                          </strong>{" "}
                          ({100 - passWidth}%)
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Performance Trend */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Performance Trend Over Time</CardTitle>
                  <CardDescription>
                    Average percentage grouped by submission date
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                {data.trends.length === 0 ? (
                  <EmptyState
                    icon={TrendingUp}
                    title="No trend data yet"
                    description="Submit activity across dates will populate this trend."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {data.trends.map((point) => (
                      <div key={point.date} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-slate-600">
                            {point.date}
                          </span>
                          <span className="text-slate-700 tabular-nums">
                            <strong>{point.averageScore}%</strong> (
                            {point.attempts} attempt
                            {point.attempts === 1 ? "" : "s"})
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-indigo-500"
                            style={{ width: `${Math.max(3, point.averageScore)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Topic Difficulty Distribution */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Topic-Wise Performance & Weak Topics</CardTitle>
                <CardDescription>
                  80–100% Strong · 60–79% Good · 50–59% Needs Improvement · &lt;50% Weak
                </CardDescription>
              </div>
            </CardHeader>
            {data.topicDistribution.length === 0 ? (
              <EmptyState
                icon={BarChart3}
                title="No topic results yet"
                description="Topic accuracy is computed from actual student assessment responses."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Topic</th>
                      <th className="px-5 py-3">Attempted</th>
                      <th className="px-5 py-3">Correct / Incorrect</th>
                      <th className="px-5 py-3">Accuracy</th>
                      <th className="px-5 py-3">Weak Students (&lt;50%)</th>
                      <th className="px-5 py-3">Category</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.topicDistribution.map((t) => (
                      <tr key={t.topic} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {t.topic}
                        </td>
                        <td className="px-5 py-3 text-slate-600 tabular-nums">
                          {t.questionsAttempted} / {t.questionsTotal}
                        </td>
                        <td className="px-5 py-3 text-slate-600 tabular-nums">
                          <span className="text-emerald-700">{t.correctCount}</span>{" "}
                          /{" "}
                          <span className="text-rose-700">{t.incorrectCount}</span>
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${BAR_COLORS[t.category] || "bg-slate-400"}`}
                                style={{
                                  width: `${t.accuracyPercentage === 0 ? 0 : Math.max(4, t.accuracyPercentage)}%`,
                                }}
                              />
                            </div>
                            <span className="font-medium text-slate-800 tabular-nums">
                              {t.accuracyPercentage}%
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3 text-slate-700 tabular-nums">
                          {t.weakStudentsCount}
                        </td>
                        <td className="px-5 py-3">
                          <Badge tone={CATEGORY_TONES[t.category] || "neutral"}>
                            {t.categoryLabel}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Course Overview */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Course Overview</CardTitle>
                  <CardDescription>
                    Enrollment and average score per assigned course
                  </CardDescription>
                </div>
              </CardHeader>
              {data.courseOverview.length === 0 ? (
                <EmptyState
                  icon={BarChart3}
                  title="No assigned courses"
                  description="Assigned courses will appear here."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Course</th>
                        <th className="px-5 py-3">Students</th>
                        <th className="px-5 py-3">Attempts</th>
                        <th className="px-5 py-3">Avg</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.courseOverview.map((c) => (
                        <tr key={c.id}>
                          <td className="px-5 py-3">
                            <p className="font-medium text-slate-900">
                              {c.title}
                            </p>
                            <p className="font-mono text-xs text-indigo-700">
                              {c.courseCode}
                            </p>
                          </td>
                          <td className="px-5 py-3 text-slate-700 tabular-nums">
                            {c.enrolledStudents}
                          </td>
                          <td className="px-5 py-3 text-slate-700 tabular-nums">
                            {c.completedAttempts}
                          </td>
                          <td className="px-5 py-3 font-medium text-slate-900 tabular-nums">
                            {c.averageScore === null ? "—" : `${c.averageScore}%`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            {/* Assessment Comparison */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Assessment Comparison</CardTitle>
                  <CardDescription>
                    Average score and pass rate by assessment
                  </CardDescription>
                </div>
              </CardHeader>
              {data.assessmentComparison.length === 0 ? (
                <EmptyState
                  icon={FileCheck2}
                  title="No assessments found"
                  description="Create and publish assessments to compare performance."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Assessment</th>
                        <th className="px-5 py-3">Attempts</th>
                        <th className="px-5 py-3">Avg</th>
                        <th className="px-5 py-3">Pass %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.assessmentComparison.map((a) => (
                        <tr key={a.id}>
                          <td className="px-5 py-3">
                            <p className="font-medium text-slate-900">
                              {a.title}
                            </p>
                            <p className="font-mono text-xs text-slate-500">
                              {a.courseCode} · {a.status}
                            </p>
                          </td>
                          <td className="px-5 py-3 text-slate-700 tabular-nums">
                            {a.attemptsCount}
                          </td>
                          <td className="px-5 py-3 text-slate-900 tabular-nums">
                            {a.averageScore === null ? "—" : `${a.averageScore}%`}
                          </td>
                          <td className="px-5 py-3 text-slate-700 tabular-nums">
                            {a.passPercentage === null
                              ? "—"
                              : `${a.passPercentage}%`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          {/* Student Rankings & Monitoring */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Student Rankings & Attention List</CardTitle>
                <CardDescription>
                  Click View Report for individual topic performance and recommendations
                </CardDescription>
              </div>
            </CardHeader>
            {data.studentRankings.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No matching students"
                description="Enrolled students for the selected filters will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Rank</th>
                      <th className="px-5 py-3">Student</th>
                      <th className="px-5 py-3">Completed</th>
                      <th className="px-5 py-3">Avg Score</th>
                      <th className="px-5 py-3">Weak Topics</th>
                      <th className="px-5 py-3">Category</th>
                      <th className="px-5 py-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.studentRankings.map((stu, idx) => (
                      <tr key={stu.studentId} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3 font-mono text-xs text-slate-500 tabular-nums">
                          #{idx + 1}
                        </td>
                        <td className="px-5 py-3">
                          <p className="font-medium text-slate-900">
                            {stu.fullName}
                          </p>
                          <p className="text-xs text-slate-500">{stu.email}</p>
                        </td>
                        <td className="px-5 py-3 text-slate-700 tabular-nums">
                          {stu.completedAttempts}
                        </td>
                        <td className="px-5 py-3 font-medium text-slate-900 tabular-nums">
                          {stu.averageScore === null
                            ? "—"
                            : `${stu.averageScore}%`}
                        </td>
                        <td className="px-5 py-3">
                          {stu.weakTopicsCount > 0 ? (
                            <span className="text-xs font-medium text-rose-700">
                              {stu.weakTopics.slice(0, 2).join(", ")}
                              {stu.weakTopicsCount > 2
                                ? ` +${stu.weakTopicsCount - 2}`
                                : ""}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">None</span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <Badge
                            tone={CATEGORY_TONES[stu.category] || "neutral"}
                          >
                            {stu.categoryLabel}
                          </Badge>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openStudentDetail(stu.studentId)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View Report</span>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {/* Individual Student Drill-Down Modal */}
      <Modal
        open={studentModalOpen}
        onClose={() => setStudentModalOpen(false)}
        title={studentDetail?.student?.full_name || "Student Performance Report"}
        description={studentDetail?.student?.email || ""}
        maxWidth="max-w-3xl"
      >
        {studentLoading || !studentDetail ? (
          <LoadingState label="Loading student report..." />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Completed Assessments</p>
                <p className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
                  {studentDetail.overall.completedAssessments}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Average Score</p>
                <p className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
                  {studentDetail.overall.averageScore === null
                    ? "—"
                    : `${studentDetail.overall.averageScore}%`}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Weak Topics (&lt;50%)</p>
                <p className="mt-1 text-xl font-semibold text-rose-700 tabular-nums">
                  {studentDetail.weakTopics.length}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Topic-Wise Accuracy
              </p>
              {studentDetail.topics.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No topic-level attempt data recorded yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {studentDetail.topics.map((t) => (
                    <div
                      key={`${t.courseId}-${t.topic}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-sm"
                    >
                      <div>
                        <span className="font-medium text-slate-900">
                          {t.topic}
                        </span>
                        <span className="ml-2 font-mono text-xs text-slate-500">
                          {t.courseCode}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500 tabular-nums">
                          {t.correctCount}/{t.questionsTotal} correct
                        </span>
                        <Badge tone={CATEGORY_TONES[t.category] || "neutral"}>
                          {t.accuracyPercentage}% · {t.categoryLabel}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Assessment History
              </p>
              {studentDetail.attempts.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No completed assessments in your assigned courses.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {studentDetail.attempts.map((att) => (
                    <li
                      key={att.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
                    >
                      <div>
                        <p className="font-medium text-slate-900">
                          {att.assessment?.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          {att.assessment?.course?.course_code} · Attempt #
                          {att.attempt_number} ·{" "}
                          {formatDateTime(att.submitted_at)}
                        </p>
                      </div>
                      <Badge tone={att.is_passed ? "emerald" : "rose"}>
                        {att.obtained_marks}/{att.total_marks} ({att.percentage}
                        %)
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
