"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  BookOpen,
  Eye,
  GraduationCap,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  Input,
  Label,
  Select,
  Textarea,
} from "@/components/ui/input";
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

const INITIAL_FORM = {
  courseCode: "",
  title: "",
  description: "",
  status: "draft",
};

export function CoursesManager() {
  const toast = useToast();

  const [courses, setCourses] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Create / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Archive confirm dialog
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiving, setArchiving] = useState(false);

  // Detail modal + instructor assignment
  const [detailCourseId, setDetailCourseId] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [activeInstructors, setActiveInstructors] = useState([]);
  const [selectedInstructorId, setSelectedInstructorId] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [unassignTarget, setUnassignTarget] = useState(null);
  const [unassigning, setUnassigning] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);
  const loadCourses = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  const fetchCourses = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "10",
      status: statusFilter,
    });
    if (search) params.set("search", search);

    const response = await fetch(`/api/admin/courses?${params.toString()}`, {
      cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok || !result?.ok) {
      throw new Error(result?.error || "Failed to load courses.");
    }
    return result.data;
  }, [page, search, statusFilter]);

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
    fetchCourses()
      .then((data) => {
        if (!active) return;
        setCourses(data.items || []);
        setPagination(data.pagination || null);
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
  }, [fetchCourses, reloadTick]);

  function openCreateModal() {
    setEditingCourse(null);
    setForm(INITIAL_FORM);
    setFormErrors({});
    setFormOpen(true);
  }

  function openEditModal(course) {
    setEditingCourse(course);
    setForm({
      courseCode: course.course_code,
      title: course.title,
      description: course.description || "",
      status: course.status,
    });
    setFormErrors({});
    setFormOpen(true);
  }

  async function handleSaveCourse(event) {
    event.preventDefault();
    setFormErrors({});

    const nextErrors = {};
    if (form.courseCode.trim().length < 2) {
      nextErrors.courseCode = "Course code must be at least 2 characters.";
    }
    if (form.title.trim().length < 2) {
      nextErrors.title = "Course title must be at least 2 characters.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      const url = editingCourse
        ? `/api/admin/courses/${editingCourse.id}`
        : "/api/admin/courses";
      const method = editingCourse ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseCode: form.courseCode.trim(),
          title: form.title.trim(),
          description: form.description.trim(),
          status: form.status,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        if (result?.details && typeof result.details === "object") {
          setFormErrors(result.details);
        }
        toast.error(result?.error || "Failed to save course.");
        return;
      }

      toast.success(editingCourse ? "Course updated." : "Course created.");
      setFormOpen(false);
      loadCourses();
    } catch {
      toast.error("Network error while saving course.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmArchive() {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      const response = await fetch(`/api/admin/courses/${archiveTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "archived" }),
      });
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        toast.error(result?.error || "Failed to archive course.");
        return;
      }

      toast.success(`Course ${archiveTarget.course_code} archived.`);
      setArchiveTarget(null);
      loadCourses();
    } catch {
      toast.error("Network error while archiving course.");
    } finally {
      setArchiving(false);
    }
  }

  const loadCourseDetails = useCallback(async (courseId) => {
    setDetailLoading(true);
    setDetailError("");
    try {
      const [detailRes, instructorsRes] = await Promise.all([
        fetch(`/api/admin/courses/${courseId}`, { cache: "no-store" }),
        fetch("/api/admin/instructors?status=active&pageSize=100", {
          cache: "no-store",
        }),
      ]);
      const detailJson = await detailRes.json();
      const instructorsJson = await instructorsRes.json();

      if (!detailRes.ok || !detailJson?.ok) {
        throw new Error(detailJson?.error || "Failed to load course details.");
      }

      setDetailData(detailJson.data);
      setActiveInstructors(instructorsJson?.data?.items || []);
    } catch (err) {
      setDetailError(err.message || "Unable to load course details.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  function openDetails(courseId) {
    setDetailCourseId(courseId);
    setDetailData(null);
    setSelectedInstructorId("");
    loadCourseDetails(courseId);
  }

  async function handleAssignInstructor(event) {
    event.preventDefault();
    if (!detailCourseId || !selectedInstructorId) return;

    setAssigning(true);
    try {
      const response = await fetch(
        `/api/admin/courses/${detailCourseId}/instructors`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ instructorId: selectedInstructorId }),
        }
      );
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        toast.error(result?.error || "Failed to assign instructor.");
        return;
      }

      toast.success("Instructor assigned to course.");
      setSelectedInstructorId("");
      loadCourseDetails(detailCourseId);
      loadCourses();
    } catch {
      toast.error("Network error while assigning instructor.");
    } finally {
      setAssigning(false);
    }
  }

  async function handleConfirmUnassign() {
    if (!detailCourseId || !unassignTarget) return;
    setUnassigning(true);
    try {
      const instructorId = unassignTarget.instructor?.id;
      const response = await fetch(
        `/api/admin/courses/${detailCourseId}/instructors?instructorId=${encodeURIComponent(instructorId)}`,
        { method: "DELETE" }
      );
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        toast.error(result?.error || "Failed to remove instructor.");
        return;
      }

      toast.success("Instructor removed from course.");
      setUnassignTarget(null);
      loadCourseDetails(detailCourseId);
      loadCourses();
    } catch {
      toast.error("Network error while removing instructor.");
    } finally {
      setUnassigning(false);
    }
  }

  const assignedInstructorIds = new Set(
    (detailData?.instructors || []).map((a) => a.instructor?.id)
  );
  const eligibleInstructors = activeInstructors.filter(
    (inst) => !assignedInstructorIds.has(inst.id)
  );

  return (
    <div>
      <PageHeader
        title="Courses"
        description="Create academic courses, manage lifecycle status, and assign active instructors."
        breadcrumbs={[
          { label: "Admin", href: "/admin/dashboard" },
          { label: "Courses" },
        ]}
        actions={
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Course</span>
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              aria-label="Search courses by code or title"
              placeholder="Search by course code or title..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="flex items-center gap-2">
            <Label htmlFor="course-status-filter" className="sr-only">
              Filter by status
            </Label>
            <Select
              id="course-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-40"
            >
              <option value="all">All statuses</option>
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </Select>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading courses..." />
        ) : error ? (
          <ErrorState message={error} onRetry={loadCourses} />
        ) : courses.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No courses found"
            description={
              search || statusFilter !== "all"
                ? "Try adjusting your search or status filter."
                : "Create your first academic course to begin assigning instructors and enrolling students."
            }
            action={
              !search && statusFilter === "all" ? (
                <Button size="sm" onClick={openCreateModal}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Course</span>
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Code</th>
                    <th className="px-5 py-3">Title</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Instructors</th>
                    <th className="px-5 py-3">Active Students</th>
                    <th className="px-5 py-3">Created</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {courses.map((course) => (
                    <tr key={course.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-indigo-700">
                        {course.course_code}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        {course.title}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={course.status} />
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                        {course.instructor_count ?? 0}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                        {course.active_enrollment_count ?? 0}
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 tabular-nums">
                        {formatDate(course.created_at)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openDetails(course.id)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Manage</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditModal(course)}
                            aria-label={`Edit ${course.course_code}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          {course.status !== "archived" && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setArchiveTarget(course)}
                            >
                              <Archive className="h-3.5 w-3.5" />
                              <span>Archive</span>
                            </Button>
                          )}
                        </div>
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

      {/* Create / Edit Course Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingCourse ? "Edit Course" : "Create Course"}
        description="Course codes must be unique and are normalized to uppercase."
      >
        <form onSubmit={handleSaveCourse} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="course-code" required>
                Course code
              </Label>
              <Input
                id="course-code"
                placeholder="e.g., CS-101"
                value={form.courseCode}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, courseCode: e.target.value }))
                }
                error={Boolean(formErrors.courseCode)}
                className="mt-1.5 font-mono uppercase"
              />
              <FieldError message={formErrors.courseCode} />
            </div>

            <div>
              <Label htmlFor="course-status" required>
                Status
              </Label>
              <Select
                id="course-status"
                value={form.status}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, status: e.target.value }))
                }
                className="mt-1.5"
              >
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="course-title" required>
              Course title
            </Label>
            <Input
              id="course-title"
              placeholder="e.g., Introduction to Data Structures"
              value={form.title}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, title: e.target.value }))
              }
              error={Boolean(formErrors.title)}
              className="mt-1.5"
            />
            <FieldError message={formErrors.title} />
          </div>

          <div>
            <Label htmlFor="course-description">Description</Label>
            <Textarea
              id="course-description"
              placeholder="Brief overview of the course syllabus and learning outcomes..."
              value={form.description}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, description: e.target.value }))
              }
              error={Boolean(formErrors.description)}
              className="mt-1.5"
            />
            <FieldError message={formErrors.description} />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              variant="secondary"
              onClick={() => setFormOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingCourse ? "Save Changes" : "Create Course"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Course Details & Instructor Assignment Modal */}
      <Modal
        open={Boolean(detailCourseId)}
        onClose={() => setDetailCourseId(null)}
        title={detailData ? `${detailData.course_code} — ${detailData.title}` : "Course Details"}
        description="Manage assigned instructors and review enrolled students."
        maxWidth="max-w-2xl"
      >
        {detailLoading ? (
          <LoadingState label="Loading course details..." />
        ) : detailError ? (
          <ErrorState
            message={detailError}
            onRetry={() => loadCourseDetails(detailCourseId)}
          />
        ) : detailData ? (
          <div className="space-y-6">
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-4">
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="font-mono text-xs font-semibold text-indigo-700">
                  {detailData.course_code}
                </span>
                <StatusBadge status={detailData.status} />
              </div>
              <p className="text-sm text-slate-600">
                {detailData.description || "No description provided."}
              </p>
            </div>

            {/* Assigned Instructors */}
            <div>
              <h3 className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Users className="h-4 w-4 text-slate-400" />
                <span>Assigned Instructors ({detailData.instructors.length})</span>
              </h3>

              <form
                onSubmit={handleAssignInstructor}
                className="mb-3 flex flex-col gap-2 sm:flex-row"
              >
                <Label htmlFor="assign-instructor-select" className="sr-only">
                  Select active instructor
                </Label>
                <Select
                  id="assign-instructor-select"
                  value={selectedInstructorId}
                  onChange={(e) => setSelectedInstructorId(e.target.value)}
                  className="flex-1"
                >
                  <option value="">
                    {eligibleInstructors.length === 0
                      ? "No available active instructors"
                      : "Select an active instructor to assign..."}
                  </option>
                  {eligibleInstructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.full_name} ({inst.email})
                    </option>
                  ))}
                </Select>
                <Button
                  type="submit"
                  size="md"
                  loading={assigning}
                  disabled={!selectedInstructorId}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Assign</span>
                </Button>
              </form>

              {detailData.instructors.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500">
                  No instructors assigned to this course yet.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {detailData.instructors.map((assignment) => (
                    <li
                      key={assignment.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">
                          {assignment.instructor?.full_name}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {assignment.instructor?.email}
                        </p>
                      </div>
                      <Button
                        variant="dangerOutline"
                        size="sm"
                        onClick={() => setUnassignTarget(assignment)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Enrolled Students summary */}
            <div>
              <h3 className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-slate-900">
                <GraduationCap className="h-4 w-4 text-slate-400" />
                <span>Enrollments ({detailData.enrollments.length})</span>
              </h3>
              {detailData.enrollments.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500">
                  No students enrolled yet. Manage enrollments from the Enrollments page.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {detailData.enrollments.slice(0, 10).map((row) => (
                    <li
                      key={row.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">
                          {row.student?.full_name}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {row.student?.email}
                        </p>
                      </div>
                      <StatusBadge status={row.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Archive confirmation */}
      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleConfirmArchive}
        loading={archiving}
        title="Archive Course?"
        description={`Archiving ${archiveTarget?.course_code} will stop new enrollments while keeping all historical records intact.`}
        confirmLabel="Archive Course"
        confirmVariant="danger"
      />

      {/* Remove instructor confirmation */}
      <ConfirmDialog
        open={Boolean(unassignTarget)}
        onClose={() => setUnassignTarget(null)}
        onConfirm={handleConfirmUnassign}
        loading={unassigning}
        title="Remove Instructor Assignment?"
        description={`Remove ${unassignTarget?.instructor?.full_name} from ${detailData?.course_code}?`}
        confirmLabel="Remove Instructor"
        confirmVariant="danger"
      />
    </div>
  );
}
