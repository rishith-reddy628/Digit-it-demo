import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BookOpen,
  ClipboardList,
  GraduationCap,
  Users,
} from "lucide-react";
import { requireAdminPage } from "@/lib/auth";
import { getDashboardSummary } from "@/services/report-service";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/states";
import { formatDate, formatDateTime, humanizeAction } from "@/utils/format";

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
  title: "Admin Dashboard",
};

export default async function AdminDashboardPage() {
  const { supabase, profile } = await requireAdminPage();
  const {
    stats,
    recentStudents,
    recentCourses,
    recentActivity,
    courseOverview,
  } = await getDashboardSummary(supabase);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={`Welcome back, ${profile.full_name}. Live overview of platform records.`}
        breadcrumbs={[
          { label: "Admin", href: "/admin/dashboard" },
          { label: "Dashboard" },
        ]}
      />

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Students"
          value={stats.totalStudents}
          sublabel={`${stats.activeStudents} active`}
          icon={GraduationCap}
          href="/admin/students"
        />
        <StatCard
          label="Total Instructors"
          value={stats.totalInstructors}
          sublabel={`${stats.activeInstructors} active`}
          icon={Users}
          href="/admin/instructors"
        />
        <StatCard
          label="Total Courses"
          value={stats.totalCourses}
          sublabel={`${stats.activeCourses} active`}
          icon={BookOpen}
          href="/admin/courses"
        />
        <StatCard
          label="Active Enrollments"
          value={stats.activeEnrollments}
          sublabel="Across active courses"
          icon={ClipboardList}
          href="/admin/enrollments"
        />
      </div>

      {/* Overview rows */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Students */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent Student Registrations</CardTitle>
              <CardDescription>Latest 5 student profiles created</CardDescription>
            </div>
            <Link
              href="/admin/students"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <span>View all</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          {recentStudents.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title="No students registered yet"
              description="Invite students from the Students page to see them here."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentStudents.map((student) => (
                <li
                  key={student.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {student.full_name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {student.email} · {formatDate(student.created_at)}
                    </p>
                  </div>
                  <StatusBadge status={student.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Recent Courses */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recently Created Courses</CardTitle>
              <CardDescription>Latest 5 academic courses</CardDescription>
            </div>
            <Link
              href="/admin/courses"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <span>View all</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          {recentCourses.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No courses created yet"
              description="Create your first course to start organizing classes."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentCourses.map((course) => (
                <li
                  key={course.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {course.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono font-medium text-indigo-700">
                        {course.course_code}
                      </span>{" "}
                      · {formatDate(course.created_at)}
                    </p>
                  </div>
                  <StatusBadge status={course.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Course Enrollment Overview */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Course Enrollment Overview</CardTitle>
              <CardDescription>Active enrollments per course</CardDescription>
            </div>
            <Link
              href="/admin/reports"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <span>Full reports</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          {courseOverview.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No enrollment data yet"
              description="Enrollment counts appear once courses are added."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {courseOverview.map((course) => (
                <li
                  key={course.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {course.title}
                    </p>
                    <p className="font-mono text-xs text-slate-500">
                      {course.course_code}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                    {course.activeEnrollments} enrolled
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Recent Activity */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent Administrative Activity</CardTitle>
              <CardDescription>Latest recorded audit log events</CardDescription>
            </div>
            <Link
              href="/admin/reports"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <span>Audit trail</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          {recentActivity.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No activity logged yet"
              description="Actions such as invitations, course updates, and enrollments are logged here."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentActivity.map((log) => (
                <li
                  key={log.id}
                  className="flex items-start justify-between gap-3 px-5 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">
                      {humanizeAction(log.action)}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {log.actor?.full_name || log.actor?.email || "System"} ·{" "}
                      {log.entity_type}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400 tabular-nums">
                    {formatDateTime(log.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
