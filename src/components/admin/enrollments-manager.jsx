"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ClipboardList,
  Plus,
  RotateCcw,
  Search,
  UserMinus,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Select } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Pagination } from "@/components/ui/pagination";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/utils/format";

export function EnrollmentsManager() {
  const toast = useToast();

  const [enrollments, setEnrollments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [activeStudents, setActiveStudents] = useState([]);
  const [pagination, setPagination] = useState(null);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Enroll modal
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [formError, setFormError] = useState("");
  const [enrolling, setEnrolling] = useState(false);

  // Withdraw / Re-enroll confirmation
  const [statusTarget, setStatusTarget] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);
  const loadEnrollments = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  const loadMetadata = useCallback(async () => {
    try {
      const [coursesRes, studentsRes] = await Promise.all([
        fetch("/api/admin/courses?pageSize=100", { cache: "no-store" }),
        fetch("/api/admin/students?status=active&pageSize=100", {
          cache: "no-store",
        }),
      ]);
      const coursesJson = await coursesRes.json();
      const studentsJson = await studentsRes.json();

      if (coursesJson?.ok) setCourses(coursesJson.data.items || []);
      if (studentsJson?.ok) setActiveStudents(studentsJson.data.items || []);
    } catch {
      // Non-blocking metadata load; main list displays primary error state
    }
  }, []);

  const fetchEnrollments = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "10",
      status: statusFilter,
    });
    if (courseFilter) params.set("courseId", courseFilter);
    if (search) params.set("search", search);

    const response = await fetch(
      `/api/admin/enrollments?${params.toString()}`,
      { cache: "no-store" }
    );
    const result = await response.json();
    if (!response.ok || !result?.ok) {
      throw new Error(result?.error || "Failed to load enrollments.");
    }
    return result.data;
  }, [courseFilter, page, search, statusFilter]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/courses?pageSize=100", { cache: "no-store" }).then((r) =>
        r.json()
      ),
      fetch("/api/admin/students?status=active&pageSize=100", {
        cache: "no-store",
      }).then((r) => r.json()),
    ])
      .then(([coursesJson, studentsJson]) => {
        if (!active) return;
        if (coursesJson?.ok) setCourses(coursesJson.data.items || []);
        if (studentsJson?.ok) setActiveStudents(studentsJson.data.items || []);
      })
      .catch(() => {
        // Non-blocking metadata load
      });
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
    fetchEnrollments()
      .then((data) => {
        if (!active) return;
        setEnrollments(data.items || []);
        setPagination(data.pagination || null);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Unable to load enrollments.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchEnrollments, reloadTick]);

  const activeCourses = courses.filter((c) => c.status === "active");

  async function handleEnrollSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (!selectedCourseId || !selectedStudentId) {
      setFormError("Select both an active course and an active student.");
      return;
    }

    setEnrolling(true);
    try {
      const response = await fetch("/api/admin/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId: selectedCourseId,
          studentId: selectedStudentId,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        setFormError(result?.error || "Failed to enroll student.");
        toast.error(result?.error || "Failed to enroll student.");
        return;
      }

      toast.success("Student enrolled successfully.");
      setEnrollOpen(false);
      setSelectedCourseId("");
      setSelectedStudentId("");
      loadEnrollments();
    } catch {
      toast.error("Network error while enrolling student.");
    } finally {
      setEnrolling(false);
    }
  }

  async function handleConfirmStatus() {
    if (!statusTarget) return;
    const nextStatus =
      statusTarget.status === "active" ? "withdrawn" : "active";

    setUpdatingStatus(true);
    try {
      const response = await fetch(`/api/admin/enrollments/${statusTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        toast.error(result?.error || "Failed to update enrollment status.");
        return;
      }

      toast.success(
        nextStatus === "withdrawn"
          ? "Student withdrawn from course."
          : "Student enrollment reactivated."
      );
      setStatusTarget(null);
      loadEnrollments();
    } catch {
      toast.error("Network error while updating enrollment.");
    } finally {
      setUpdatingStatus(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Enrollments"
        description="Enroll active students into active courses and manage withdrawals."
        breadcrumbs={[
          { label: "Admin", href: "/admin/dashboard" },
          { label: "Enrollments" },
        ]}
        actions={
          <Button
            onClick={() => {
              setFormError("");
              loadMetadata();
              setEnrollOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Enroll Student</span>
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              aria-label="Search enrollments"
              placeholder="Search student or course..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Label htmlFor="enroll-course-filter" className="sr-only">
              Filter by course
            </Label>
            <Select
              id="enroll-course-filter"
              value={courseFilter}
              onChange={(e) => {
                setCourseFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-52"
            >
              <option value="">All courses</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.course_code} — {course.title}
                </option>
              ))}
            </Select>

            <Label htmlFor="enroll-status-filter" className="sr-only">
              Filter by status
            </Label>
            <Select
              id="enroll-status-filter"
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
          <LoadingState label="Loading enrollments..." />
        ) : error ? (
          <ErrorState message={error} onRetry={loadEnrollments} />
        ) : enrollments.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No enrollments found"
            description={
              search || courseFilter || statusFilter !== "all"
                ? "Try adjusting your search or filter selections."
                : "Enroll an active student in an active course to get started."
            }
            action={
              !search && !courseFilter && statusFilter === "all" ? (
                <Button size="sm" onClick={() => setEnrollOpen(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Enroll Student</span>
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-5 py-3">Course</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Enrolled</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {enrollments.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">
                          {row.student?.full_name || "Unknown"}
                        </p>
                        <p className="text-xs text-slate-500">
                          {row.student?.email}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">
                          {row.course?.title || "Unknown"}
                        </p>
                        <p className="font-mono text-xs text-indigo-700">
                          {row.course?.course_code}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 tabular-nums">
                        {formatDate(row.enrolled_at)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {row.status === "active" ? (
                          <Button
                            variant="dangerOutline"
                            size="sm"
                            onClick={() => setStatusTarget(row)}
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                            <span>Withdraw</span>
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setStatusTarget(row)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Re-enroll</span>
                          </Button>
                        )}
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

      {/* Enroll Modal */}
      <Modal
        open={enrollOpen}
        onClose={() => setEnrollOpen(false)}
        title="Enroll Student"
        description="Only active courses and active student accounts are eligible."
      >
        <form onSubmit={handleEnrollSubmit} className="space-y-4">
          <div>
            <Label htmlFor="enroll-course-select" required>
              Active course
            </Label>
            <Select
              id="enroll-course-select"
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="mt-1.5"
            >
              <option value="">
                {activeCourses.length === 0
                  ? "No active courses available"
                  : "Select a course..."}
              </option>
              {activeCourses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.course_code} — {course.title}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="enroll-student-select" required>
              Active student
            </Label>
            <Select
              id="enroll-student-select"
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="mt-1.5"
            >
              <option value="">
                {activeStudents.length === 0
                  ? "No active students available"
                  : "Select a student..."}
              </option>
              {activeStudents.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.full_name} ({student.email})
                </option>
              ))}
            </Select>
          </div>

          <FieldError message={formError} />

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              variant="secondary"
              onClick={() => setEnrollOpen(false)}
              disabled={enrolling}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={enrolling}
              disabled={activeCourses.length === 0 || activeStudents.length === 0}
            >
              Confirm Enrollment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Withdraw / Re-enroll Confirmation */}
      <ConfirmDialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleConfirmStatus}
        loading={updatingStatus}
        title={
          statusTarget?.status === "active"
            ? "Withdraw Student?"
            : "Re-enroll Student?"
        }
        description={
          statusTarget?.status === "active"
            ? `Withdraw ${statusTarget?.student?.full_name} from ${statusTarget?.course?.course_code}? The enrollment record will be preserved as withdrawn.`
            : `Reactivate enrollment for ${statusTarget?.student?.full_name} in ${statusTarget?.course?.course_code}?`
        }
        confirmLabel={
          statusTarget?.status === "active" ? "Withdraw" : "Re-enroll"
        }
        confirmVariant={
          statusTarget?.status === "active" ? "danger" : "primary"
        }
      />
    </div>
  );
}
