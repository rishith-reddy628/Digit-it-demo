"use client";

import { useCallback, useEffect, useState } from "react";
import { GraduationCap, Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/ui/states";
import { formatDate } from "@/utils/format";

export function InstructorStudentsView() {
  const [items, setItems] = useState([]);
  const [courses, setCourses] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => setReloadTick((t) => t + 1), []);

  useEffect(() => {
    let active = true;
    fetch("/api/instructor/courses", { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (active && json?.ok) setCourses(json.data.items || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === search) return;
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, searchInput]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "10",
      status: statusFilter,
    });
    if (courseFilter) params.set("courseId", courseFilter);
    if (search) params.set("search", search);

    fetch(`/api/instructor/students?${params.toString()}`, {
      cache: "no-store",
    })
      .then((r) => r.json().then((json) => ({ ok: r.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok || !json?.ok) {
          throw new Error(json?.error || "Failed to load enrolled students.");
        }
        setItems(json.data.items || []);
        setPagination(json.data.pagination || null);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Unable to load students.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [courseFilter, page, reloadTick, search, statusFilter]);

  return (
    <div>
      <PageHeader
        title="Enrolled Students"
        description="Read-only roster of students enrolled in your assigned courses."
        breadcrumbs={[
          { label: "Instructor", href: "/instructor/dashboard" },
          { label: "Students" },
        ]}
      />

      <div className="mb-5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs leading-5 text-slate-600">
        Assessment performance metrics will appear here automatically once the{" "}
        <span className="font-semibold text-slate-800">
          Student Module (Phase 3)
        </span>{" "}
        records real assessment attempts. No sample grades are shown.
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              aria-label="Search enrolled students"
              placeholder="Search student name, email, or course..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Label htmlFor="inst-stu-course" className="sr-only">
              Course
            </Label>
            <Select
              id="inst-stu-course"
              value={courseFilter}
              onChange={(e) => {
                setCourseFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-52"
            >
              <option value="">All assigned courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.course_code} — {c.title}
                </option>
              ))}
            </Select>

            <Label htmlFor="inst-stu-status" className="sr-only">
              Enrollment status
            </Label>
            <Select
              id="inst-stu-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-40"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="withdrawn">Withdrawn</option>
            </Select>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading enrolled students..." />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title="No enrolled students found"
            description="Only students enrolled in courses assigned to you are visible here."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-5 py-3">Course</th>
                    <th className="px-5 py-3">Enrolled</th>
                    <th className="px-5 py-3">Enrollment Status</th>
                    <th className="px-5 py-3">Performance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">
                          {row.student?.full_name || "Student"}
                        </p>
                        <p className="text-xs text-slate-500">
                          {row.student?.email}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">
                          {row.course?.title}
                        </p>
                        <p className="font-mono text-xs text-indigo-700">
                          {row.course?.course_code}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 tabular-nums">
                        {formatDate(row.enrolled_at)}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-400">
                        No attempts yet
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              pagination={pagination}
              onPageChange={setPage}
              loading={loading}
            />
          </>
        )}
      </Card>
    </div>
  );
}
