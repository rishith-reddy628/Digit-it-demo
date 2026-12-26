import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Clock,
  FileCheck2,
  FolderOpen,
  Lightbulb,
} from "lucide-react";
import { requireStudentPage } from "@/lib/auth";
import { getStudentDashboard } from "@/services/student-service";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/states";
import { formatDate, formatDateTime, formatFileSize } from "@/utils/format";

function StatCard({ label, value, sublabel, icon: Icon, href }) {
  return (
    <Link href={href} className="group block">
      <Card className="transition-colors hover:border-indigo-200">
        <CardContent className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className="mt-1.5 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {value}
            </p>
            {sublabel && (
              <p className="mt-1 text-xs text-slate-500">{sublabel}</p>
            )}
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 transition-colors group-hover:bg-indigo-100">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export const metadata = {
  title: "Dashboard | Student",
};

export default async function StudentDashboardPage() {
  const { supabase, user, profile } = await requireStudentPage();
  const {
    stats,
    courses,
    recentMaterials,
    upcomingAssessments,
    recentResults,
    topicOverview,
  } = await getStudentDashboard(supabase, user.id);

  return (
    <div>
      <PageHeader
        title={`Welcome, ${profile.full_name}`}
        description="Track your enrolled courses, study materials, timed assessments, and topic performance."
        breadcrumbs={[
          { label: "Student", href: "/student/dashboard" },
          { label: "Dashboard" },
        ]}
        actions={
          stats.weakTopicsCount > 0 ? (
            <Link
              href="/student/recommendations"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span>
                {stats.weakTopicsCount} topic
                {stats.weakTopicsCount > 1 ? "s" : ""} to review
              </span>
            </Link>
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Enrolled Courses"
          value={stats.enrolledCourses}
          sublabel="Active enrollments"
          icon={BookOpen}
          href="/student/courses"
        />
        <StatCard
          label="Pending Assessments"
          value={stats.pendingAssessments}
          sublabel={`${stats.availableAssessments} ready to start`}
          icon={Clock}
          href="/student/assessments"
        />
        <StatCard
          label="Completed Attempts"
          value={stats.completedAssessments}
          sublabel="Submitted or timed out"
          icon={FileCheck2}
          href="/student/results"
        />
        <StatCard
          label="Average Score"
          value={stats.averageScore === null ? "—" : `${stats.averageScore}%`}
          sublabel={
            stats.averageScore === null
              ? "No completed results yet"
              : "Across finalized attempts"
          }
          icon={Award}
          href="/student/results"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Enrolled Courses */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>My Enrolled Courses</CardTitle>
              <CardDescription>Course-wise assessment completion</CardDescription>
            </div>
            <Link
              href="/student/courses"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <span>View all</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          {courses.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No active enrollments yet"
              description="An administrator must enroll you in an active course before it appears here."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {courses.map((course) => (
                <li key={course.id} className="px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <Link
                      href={`/student/courses/${course.id}`}
                      className="truncate font-medium text-slate-900 hover:text-indigo-700"
                    >
                      {course.title}
                    </Link>
                    <span className="shrink-0 font-mono text-xs font-semibold text-indigo-700">
                      {course.course_code}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-indigo-600"
                        style={{ width: `${course.progress_percentage}%` }}
                      />
                    </div>
                    <span className="shrink-0 text-xs text-slate-500 tabular-nums">
                      {course.completed_assessment_count}/{course.assessment_count} done
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Upcoming & Available Assessments */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Assessments Queue</CardTitle>
              <CardDescription>In-progress, available, and upcoming</CardDescription>
            </div>
            <Link
              href="/student/assessments"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <span>View all</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          {upcomingAssessments.length === 0 ? (
            <EmptyState
              icon={FileCheck2}
              title="No assessments available"
              description="Published assessments for your enrolled courses will appear here."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {upcomingAssessments.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/student/assessments/${item.id}`}
                      className="truncate font-medium text-slate-900 hover:text-indigo-700"
                    >
                      {item.title}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {item.course?.course_code} · {item.duration_minutes} min ·{" "}
                      {item.total_marks} marks
                    </p>
                  </div>
                  <Badge tone={item.activeAttempt ? "amber" : "indigo"}>
                    {item.activeAttempt ? "In progress" : "Open"}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Recent Results */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recently Completed Results</CardTitle>
              <CardDescription>Your latest finalized attempts</CardDescription>
            </div>
            <Link
              href="/student/results"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <span>All results</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          {recentResults.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No completed assessments yet"
              description="Complete an assessment to view your marks and topic breakdown."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentResults.map((attempt) => (
                <li
                  key={attempt.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/student/results/${attempt.id}`}
                      className="truncate font-medium text-slate-900 hover:text-indigo-700"
                    >
                      {attempt.assessment?.title}
                    </Link>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {attempt.assessment?.course?.course_code} ·{" "}
                      {formatDateTime(attempt.submitted_at)}
                    </p>
                  </div>
                  <Badge tone={attempt.is_passed ? "emerald" : "rose"}>
                    {attempt.percentage}% · {attempt.is_passed ? "Pass" : "Needs review"}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Recent Materials */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent Learning Materials</CardTitle>
              <CardDescription>Resources from your enrolled courses</CardDescription>
            </div>
            <Link
              href="/student/materials"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <span>Browse</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          {recentMaterials.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title="No materials available"
              description="Study materials uploaded by your instructors will show here."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentMaterials.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {item.course?.course_code} · {item.topic} ·{" "}
                      {formatFileSize(item.file_size)}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400 tabular-nums">
                    {formatDate(item.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Topic-wise Overview */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Topic-wise Performance</CardTitle>
              <CardDescription>
                Calculated strictly from your finalized assessment attempts
              </CardDescription>
            </div>
            <Link
              href="/student/recommendations"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <span>Recommendations</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent>
            {topicOverview.length === 0 ? (
              <EmptyState
                icon={Lightbulb}
                title="No topic data yet"
                description="Submit an assessment to generate topic-wise scores and study recommendations."
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {topicOverview.map((topic) => (
                  <div
                    key={`${topic.courseId}-${topic.topic}`}
                    className="rounded-lg border border-slate-100 bg-slate-50/70 p-4"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                      <div className="min-w-0 truncate">
                        <span className="font-medium text-slate-900">
                          {topic.topic}
                        </span>
                        <span className="ml-1.5 font-mono text-xs text-slate-500">
                          {topic.courseCode}
                        </span>
                      </div>
                      <Badge
                        tone={
                          topic.percentage >= 80
                            ? "emerald"
                            : topic.percentage >= 60
                              ? "indigo"
                              : topic.percentage < 50
                                ? "rose"
                                : "amber"
                        }
                      >
                        {topic.percentage}%
                      </Badge>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={
                          topic.percentage >= 80
                            ? "h-full rounded-full bg-emerald-500"
                            : topic.percentage >= 60
                              ? "h-full rounded-full bg-indigo-500"
                              : topic.percentage < 50
                                ? "h-full rounded-full bg-rose-500"
                                : "h-full rounded-full bg-amber-500"
                        }
                        style={{
                          width: `${topic.percentage === 0 ? 0 : Math.max(4, topic.percentage)}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                      {topic.obtainedMarks}/{topic.totalMarks} marks ·{" "}
                      {topic.correctCount}/{topic.questionsTotal} correct
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
