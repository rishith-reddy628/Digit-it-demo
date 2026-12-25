import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  FileCheck2,
  FolderOpen,
  GraduationCap,
  HelpCircle,
} from "lucide-react";
import { requireInstructorPage } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { getInstructorCourseDetails } from "@/services/instructor-service";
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

export const metadata = {
  title: "Course Details | Instructor",
};

export default async function InstructorCourseDetailPage({ params }) {
  const { supabase, user } = await requireInstructorPage();
  const { courseId } = await params;

  const parsedId = uuidSchema.safeParse(courseId);
  if (!parsedId.success) {
    notFound();
  }

  let course;
  try {
    course = await getInstructorCourseDetails(
      supabase,
      user.id,
      parsedId.data
    );
  } catch (err) {
    if (err instanceof AppError && err.status === 403) {
      redirect("/unauthorized?reason=forbidden");
    }
    if (err instanceof AppError && err.status === 404) {
      notFound();
    }
    throw err;
  }

  return (
    <div>
      <PageHeader
        title={`${course.course_code} — ${course.title}`}
        description={course.description || "No course description provided."}
        breadcrumbs={[
          { label: "Instructor", href: "/instructor/dashboard" },
          { label: "My Courses", href: "/instructor/courses" },
          { label: course.course_code },
        ]}
        actions={<StatusBadge status={course.status} />}
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3">
            <GraduationCap className="h-5 w-5 text-indigo-600" />
            <div>
              <p className="text-xl font-semibold text-slate-900 tabular-nums">
                {course.enrollments.filter((e) => e.status === "active").length}
              </p>
              <p className="text-xs text-slate-500">Active Students</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3">
            <FolderOpen className="h-5 w-5 text-indigo-600" />
            <div>
              <p className="text-xl font-semibold text-slate-900 tabular-nums">
                {course.materials.length}
              </p>
              <p className="text-xs text-slate-500">Materials</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3">
            <HelpCircle className="h-5 w-5 text-indigo-600" />
            <div>
              <p className="text-xl font-semibold text-slate-900 tabular-nums">
                {course.question_count}
              </p>
              <p className="text-xs text-slate-500">Active Questions</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3">
            <FileCheck2 className="h-5 w-5 text-indigo-600" />
            <div>
              <p className="text-xl font-semibold text-slate-900 tabular-nums">
                {course.assessments.length}
              </p>
              <p className="text-xs text-slate-500">Assessments</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Enrolled Students</CardTitle>
              <CardDescription>Read-only roster for this course</CardDescription>
            </div>
          </CardHeader>
          {course.enrollments.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title="No students enrolled"
              description="Administrators manage student enrollments."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {course.enrollments.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {row.student?.full_name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {row.student?.email} · {formatDate(row.enrolled_at)}
                    </p>
                  </div>
                  <StatusBadge status={row.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Learning Materials</CardTitle>
              <CardDescription>Uploaded course resources</CardDescription>
            </div>
            <Link
              href="/instructor/materials"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Manage all
            </Link>
          </CardHeader>
          {course.materials.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title="No materials yet"
              description="Upload PDF, DOCX, or PPTX resources from the Materials page."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {course.materials.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {m.title}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {m.topic} · {formatFileSize(m.file_size)}
                    </p>
                  </div>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {formatDate(m.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Assessments</CardTitle>
              <CardDescription>
                Assessments linked to {course.course_code}
              </CardDescription>
            </div>
            <Link
              href="/instructor/assessments"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Manage assessments
            </Link>
          </CardHeader>
          {course.assessments.length === 0 ? (
            <EmptyState
              icon={FileCheck2}
              title="No assessments yet"
              description="Create a draft assessment from the Assessments page."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Title</th>
                    <th className="px-5 py-3">Duration</th>
                    <th className="px-5 py-3">Pass %</th>
                    <th className="px-5 py-3">Total Marks</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {course.assessments.map((a) => (
                    <tr key={a.id}>
                      <td className="px-5 py-3 font-medium text-slate-900">
                        {a.title}
                      </td>
                      <td className="px-5 py-3 text-slate-600 tabular-nums">
                        {a.duration_minutes} min
                      </td>
                      <td className="px-5 py-3 text-slate-600 tabular-nums">
                        {a.passing_percentage}%
                      </td>
                      <td className="px-5 py-3 text-slate-600 tabular-nums">
                        {a.total_marks}
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge status={a.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
