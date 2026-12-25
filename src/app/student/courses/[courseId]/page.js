import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, FileCheck2, FolderOpen, Users } from "lucide-react";
import { requireStudentPage } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { getStudentCourseDetails } from "@/services/student-service";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/states";
import { formatDate, formatFileSize } from "@/utils/format";

export const metadata = {
  title: "Course Details | Student",
};

export default async function StudentCourseDetailPage({ params }) {
  const { supabase, user } = await requireStudentPage();
  const { courseId } = await params;

  const parsedId = uuidSchema.safeParse(courseId);
  if (!parsedId.success) notFound();

  let course;
  try {
    course = await getStudentCourseDetails(supabase, user.id, parsedId.data);
  } catch (err) {
    if (err instanceof AppError && err.status === 403) {
      redirect("/unauthorized?reason=forbidden");
    }
    if (err instanceof AppError && err.status === 404) notFound();
    throw err;
  }

  return (
    <div>
      <PageHeader
        title={`${course.course_code} — ${course.title}`}
        description={course.description || "No course description provided."}
        breadcrumbs={[
          { label: "Student", href: "/student/dashboard" },
          { label: "My Courses", href: "/student/courses" },
          { label: course.course_code },
        ]}
      />

      {course.instructors.length > 0 && (
        <Card className="mb-6">
          <CardContent className="flex flex-wrap items-center gap-3 py-3.5 text-sm">
            <Users className="h-4 w-4 text-slate-400" />
            <span className="text-slate-500">Instructor(s):</span>
            {course.instructors.map((inst) => (
              <Badge key={inst.id} tone="neutral">
                {inst.full_name}
              </Badge>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Learning Materials</CardTitle>
              <CardDescription>Access securely via signed links</CardDescription>
            </div>
            <Link
              href="/student/materials"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Open materials
            </Link>
          </CardHeader>
          {course.materials.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title="No materials uploaded yet"
              description="Your instructor has not uploaded materials for this course yet."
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

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Published Assessments</CardTitle>
              <CardDescription>Assessments available in this course</CardDescription>
            </div>
          </CardHeader>
          {course.assessments.length === 0 ? (
            <EmptyState
              icon={FileCheck2}
              title="No published assessments"
              description="Check back when your instructor publishes an assessment."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {course.assessments.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {a.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {a.duration_minutes} min · {a.total_marks} marks · Pass:{" "}
                      {a.passing_percentage}%
                    </p>
                  </div>
                  <Link
                    href={`/student/assessments/${a.id}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <span>Open</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
