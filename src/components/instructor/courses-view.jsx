"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/ui/states";

export function InstructorCoursesView() {
  const [courses, setCourses] = useState([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => setReloadTick((t) => t + 1), []);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === search) return;
    const timer = setTimeout(() => setSearch(trimmed), 300);
    return () => clearTimeout(timer);
  }, [search, searchInput]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ status: statusFilter });
    if (search) params.set("search", search);

    fetch(`/api/instructor/courses?${params.toString()}`, { cache: "no-store" })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok || !json?.ok) {
          throw new Error(json?.error || "Failed to load assigned courses.");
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
  }, [reloadTick, search, statusFilter]);

  return (
    <div>
      <PageHeader
        title="My Courses"
        description="Courses assigned to you by the platform administrator."
        breadcrumbs={[
          { label: "Instructor", href: "/instructor/dashboard" },
          { label: "My Courses" },
        ]}
      />

      <Card className="mb-5">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              aria-label="Search assigned courses"
              placeholder="Search course code or title..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>
          <div>
            <Label htmlFor="inst-course-status" className="sr-only">
              Filter by status
            </Label>
            <Select
              id="inst-course-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full sm:w-40"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </Select>
          </div>
        </div>
      </Card>

      {loading ? (
        <Card>
          <LoadingState label="Loading assigned courses..." />
        </Card>
      ) : error ? (
        <Card>
          <ErrorState message={error} onRetry={reload} />
        </Card>
      ) : courses.length === 0 ? (
        <Card>
          <EmptyState
            icon={BookOpen}
            title="No assigned courses found"
            description={
              search || statusFilter !== "all"
                ? "Try adjusting your search or filter."
                : "You have not been assigned to any courses yet."
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => (
            <Card key={course.id} className="flex flex-col transition-colors hover:border-indigo-200">
              <CardContent className="flex flex-1 flex-col">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-indigo-700">
                    {course.course_code}
                  </span>
                  <StatusBadge status={course.status} />
                </div>
                <h2 className="text-base font-semibold text-slate-900">
                  {course.title}
                </h2>
                <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-5 text-slate-500">
                  {course.description || "No description provided."}
                </p>

                <div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center">
                  <div>
                    <p className="text-lg font-semibold text-slate-900 tabular-nums">
                      {course.active_enrollment_count}
                    </p>
                    <p className="text-[11px] text-slate-500">Students</p>
                  </div>
                  <div>
                    <p className="text-lg font-semibold text-slate-900 tabular-nums">
                      {course.material_count}
                    </p>
                    <p className="text-[11px] text-slate-500">Materials</p>
                  </div>
                  <div>
                    <p className="text-lg font-semibold text-slate-900 tabular-nums">
                      {course.assessment_count}
                    </p>
                    <p className="text-[11px] text-slate-500">Assessments</p>
                  </div>
                </div>

                <Link
                  href={`/instructor/courses/${course.id}`}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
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
