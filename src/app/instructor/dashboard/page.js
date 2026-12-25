import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  FileCheck2,
  FolderOpen,
  GraduationCap,
} from "lucide-react";
import { requireInstructorPage } from "@/lib/auth";
import { getInstructorDashboard } from "@/services/instructor-service";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/states";
import { formatDate, formatFileSize } from "@/utils/format";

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
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {sublabel}
              </p>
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
  title: "Dashboard | Instructor",
};

export default async function InstructorDashboardPage() {
  const { supabase, user, profile } = await requireInstructorPage();
  const { stats, courses, recentMaterials, recentAssessments } =
    await getInstructorDashboard(supabase, user.id);

  return (
    <div>
      <PageHeader
        title="Instructor Dashboard"
        description={`Welcome back, ${profile.full_name}. Manage your assigned courses, materials, questions, and assessments.`}
        breadcrumbs={[
          { label: "Instructor", href: "/instructor/dashboard" },
          { label: "Dashboard" },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Assigned Courses"
          value={stats.assignedCourses}
          sublabel="Assigned by Admin"
          icon={BookOpen}
          href="/instructor/courses"
        />
        <StatCard
          label="Enrolled Students"
          value={stats.enrolledStudents}
          sublabel="Unique active students"
          icon={GraduationCap}
          href="/instructor/students"
        />
        <StatCard
          label="Learning Materials"
          value={stats.totalMaterials}
          sublabel="PDF, DOCX, PPTX resources"
          icon={FolderOpen}
          href="/instructor/materials"
        />
        <StatCard
          label="Assessments"
          value={stats.totalAssessments}
          sublabel={`${stats.publishedAssessments} published · ${stats.draftAssessments} draft`}
          icon={FileCheck2}
          href="/instructor/assessments"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Assigned Courses Overview */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Assigned Courses</CardTitle>
              <CardDescription>
                Course-wise active student enrollments
              </CardDescription>
            </div>
            <Link
              href="/instructor/courses"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <span>View all</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          {courses.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No courses assigned yet"
              description="Ask your platform administrator to assign you to a course."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {courses.map((course) => (
                <li
                  key={course.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/instructor/courses/${course.id}`}
                      className="truncate font-medium text-slate-900 hover:text-indigo-700"
                    >
                      {course.title}
                    </Link>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono font-medium text-indigo-700">
                        {course.course_code}
                      </span>{" "}
                      · {course.enrolledStudents} enrolled
                    </p>
                  </div>
                  <StatusBadge status={course.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Recent Materials */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recently Uploaded Materials</CardTitle>
              <CardDescription>Latest resources across your courses</CardDescription>
            </div>
            <Link
              href="/instructor/materials"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <span>Manage</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          {recentMaterials.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title="No materials uploaded yet"
              description="Upload PDF, DOCX, or PPTX files from the Materials page."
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

        {/* Recent Assessments */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recently Created Assessments</CardTitle>
              <CardDescription>Draft, published, and archived assessments</CardDescription>
            </div>
            <Link
              href="/instructor/assessments"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <span>Manage</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          {recentAssessments.length === 0 ? (
            <EmptyState
              icon={FileCheck2}
              title="No assessments created yet"
              description="Build an assessment using questions from your question bank."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentAssessments.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.course?.course_code} · {item.duration_minutes} min ·{" "}
                      {item.total_marks} marks
                    </p>
                  </div>
                  <StatusBadge status={item.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Student Performance Placeholder (Honest Empty State) */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent Assessment Attempts</CardTitle>
              <CardDescription>Live student submission insights</CardDescription>
            </div>
          </CardHeader>
          <EmptyState
            icon={GraduationCap}
            title="No assessment attempts yet"
            description="Student attempts, automatic grading, and topic-wise performance metrics will appear here after the Student module is enabled in Phase 3."
          />
        </Card>
      </div>
    </div>
  );
}
