"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/states";

export function StudentCoursesView() {
  const [courses, setCourses] = useState([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === search) return;
    const timer = setTimeout(() => setSearch(trimmed), 300);
    return () => clearTimeout(timer);
  }, [search, searchInput]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (search) params.set("search", search);

    fetch(`/api/student/courses?${params.toString()}`, { cache: "no-store" })
      .then((r) => r.json().then((json) => ({ ok: r.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok || !json?.ok) {
          throw new Error(json?.error || "Failed to load enrolled courses.");
        }
        setCourses(json.data.items || []);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Unable to load courses.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadTick, search]);

  return (
    <div>
      <PageHeader
        title="My Courses"
        description="Courses you are actively enrolled in."
        breadcrumbs={[
          { label: "Student", href: "/student/dashboard" },
          { label: "My Courses" },
        ]}
      />

      <Card className="mb-5">
        <div className="p-4">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              aria-label="Search enrolled courses"
              placeholder="Search course code or title..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>
      </Card>

      {loading ? (
        <Card>
          <LoadingState label="Loading enrolled courses..." />
        </Card>
      ) : error ? (
        <Card>
          <ErrorState
            message={error}
            onRetry={() => setReloadTick((t) => t + 1)}
          />
        </Card>
      ) : courses.length === 0 ? (
        <Card>
          <EmptyState
            icon={BookOpen}
            title="No enrolled courses found"
            description="Only administrators can enroll you into active courses."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => (
            <Card key={course.id} className="flex flex-col hover:border-indigo-200">
              <CardContent className="flex flex-1 flex-col">
                <span className="font-mono text-xs font-semibold text-indigo-700">
                  {course.course_code}
                </span>
                <h2 className="mt-1.5 text-base font-semibold text-slate-900">
                  {course.title}
                </h2>
                <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-5 text-slate-500">
                  {course.description || "No description provided."}
                </p>

                {course.instructors?.length > 0 && (
                  <p className="mt-3 text-xs text-slate-600">
                    Instructor:{" "}
                    <span className="font-medium text-slate-800">
                      {course.instructors.map((i) => i.full_name).join(", ")}
                    </span>
                  </p>
                )}

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <div className="mb-1 flex justify-between text-xs text-slate-500">
                    <span>Progress</span>
                    <span className="font-semibold text-slate-700 tabular-nums">
                      {course.progress_percentage}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{ width: `${course.progress_percentage}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-slate-500 tabular-nums">
                    {course.material_count} materials · {course.completed_assessment_count}/
                    {course.assessment_count} assessments completed
                  </p>
                </div>

                <Link
                  href={`/student/courses/${course.id}`}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <span>Open Course</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
