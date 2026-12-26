"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  CheckCircle2,
  FileCheck2,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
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
import { Badge, StatusBadge } from "@/components/ui/badge";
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

const EMPTY_FORM = {
  courseId: "",
  title: "",
  description: "",
  durationMinutes: "30",
  passingPercentage: "40",
  availableFrom: "",
  availableUntil: "",
  maxAttempts: "1",
};

function toDateTimeLocal(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return "";
  }
}

export function AssessmentsManager() {
  const toast = useToast();

  const [assessments, setAssessments] = useState([]);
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

  // Create / Edit assessment modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Manage questions & lifecycle modal
  const [manageId, setManageId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [courseQuestions, setCourseQuestions] = useState([]);
  const [selectedQuestionId, setSelectedQuestionId] = useState("");
  const [questionMarks, setQuestionMarks] = useState("1");
  const [questionOrder, setQuestionOrder] = useState("");
  const [attaching, setAttaching] = useState(false);

  // Confirm dialogs
  const [publishTarget, setPublishTarget] = useState(null);
  const [publishing, setPublishing] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiving, setArchiving] = useState(false);
  const [releaseTarget, setReleaseTarget] = useState(null);
  const [releasing, setReleasing] = useState(false);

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

    fetch(`/api/instructor/assessments?${params.toString()}`, {
      cache: "no-store",
    })
      .then((r) => r.json().then((json) => ({ ok: r.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok || !json?.ok) {
          throw new Error(json?.error || "Failed to load assessments.");
        }
        setAssessments(json.data.items || []);
        setPagination(json.data.pagination || null);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Unable to load assessments.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [courseFilter, page, reloadTick, search, statusFilter]);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY_FORM, courseId: courses[0]?.id || "" });
    setFormErrors({});
    setFormOpen(true);
  }

  function openEdit(a) {
    setEditing(a);
    setForm({
      courseId: a.course_id,
      title: a.title,
      description: a.description || "",
      durationMinutes: String(a.duration_minutes),
      passingPercentage: String(a.passing_percentage),
      availableFrom: toDateTimeLocal(a.available_from),
      availableUntil: toDateTimeLocal(a.available_until),
      maxAttempts: String(a.max_attempts),
    });
    setFormErrors({});
    setFormOpen(true);
  }

  async function handleSave(event) {
    event.preventDefault();
    setFormErrors({});

    const nextErrors = {};
    if (!editing && !form.courseId) nextErrors.courseId = "Select a course.";
    if (form.title.trim().length < 2)
      nextErrors.title = "Title must be at least 2 characters.";
    if (Number(form.durationMinutes) < 1)
      nextErrors.durationMinutes = "Duration must be positive.";
    if (
      Number(form.passingPercentage) < 0 ||
      Number(form.passingPercentage) > 100
    )
      nextErrors.passingPercentage = "Must be between 0 and 100.";
    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        durationMinutes: Number(form.durationMinutes),
        passingPercentage: Number(form.passingPercentage),
        availableFrom: form.availableFrom
          ? new Date(form.availableFrom).toISOString()
          : null,
        availableUntil: form.availableUntil
          ? new Date(form.availableUntil).toISOString()
          : null,
        maxAttempts: Number(form.maxAttempts),
      };
      if (!editing) payload.courseId = form.courseId;

      const response = await fetch(
        editing
          ? `/api/instructor/assessments/${editing.id}`
          : "/api/instructor/assessments",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        if (result?.details && typeof result.details === "object") {
          setFormErrors(result.details);
        }
        toast.error(result?.error || "Failed to save assessment.");
        return;
      }

      toast.success(editing ? "Draft assessment updated." : "Draft assessment created.");
      setFormOpen(false);
      reload();
    } catch {
      toast.error("Network error while saving assessment.");
    } finally {
      setSaving(false);
    }
  }

  const loadDetail = useCallback(async (id) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/instructor/assessments/${id}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Failed to load assessment.");
      }
      setDetail(json.data);

      const qRes = await fetch(
        `/api/instructor/questions?courseId=${json.data.course_id}&status=active&reviewStatus=approved_or_published&pageSize=100`,
        { cache: "no-store" }
      );
      const qJson = await qRes.json();
      if (qJson?.ok) setCourseQuestions(qJson.data.items || []);
    } catch (err) {
      toast.error(err.message || "Unable to load assessment details.");
    } finally {
      setDetailLoading(false);
    }
  }, [toast]);

  function openManage(id) {
    setManageId(id);
    setDetail(null);
    setSelectedQuestionId("");
    setQuestionMarks("1");
    setQuestionOrder("");
    loadDetail(id);
  }

  async function handleAttachQuestion(event) {
    event.preventDefault();
    if (!manageId || !selectedQuestionId) return;
    setAttaching(true);
    try {
      const payload = {
        questionId: selectedQuestionId,
        marks: Number(questionMarks),
      };
      if (questionOrder) payload.questionOrder = Number(questionOrder);

      const res = await fetch(
        `/api/instructor/assessments/${manageId}/questions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        toast.error(json?.error || "Failed to add question.");
        return;
      }
      toast.success("Question added to assessment.");
      setSelectedQuestionId("");
      setQuestionOrder("");
      loadDetail(manageId);
      reload();
    } catch {
      toast.error("Network error while adding question.");
    } finally {
      setAttaching(false);
    }
  }

  async function handleRemoveQuestion(questionId) {
    if (!manageId) return;
    try {
      const res = await fetch(
        `/api/instructor/assessments/${manageId}/questions?questionId=${encodeURIComponent(questionId)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        toast.error(json?.error || "Failed to remove question.");
        return;
      }
      toast.success("Question removed.");
      loadDetail(manageId);
      reload();
    } catch {
      toast.error("Network error while removing question.");
    }
  }

  async function handlePublish() {
    if (!publishTarget) return;
    setPublishing(true);
    try {
      const res = await fetch(
        `/api/instructor/assessments/${publishTarget.id}/publish`,
        { method: "POST" }
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        toast.error(json?.error || "Unable to publish assessment.");
        return;
      }
      toast.success("Assessment published.");
      setPublishTarget(null);
      if (manageId === publishTarget.id) loadDetail(manageId);
      reload();
    } catch {
      toast.error("Network error while publishing.");
    } finally {
      setPublishing(false);
    }
  }

  async function handleArchive() {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      const res = await fetch(
        `/api/instructor/assessments/${archiveTarget.id}/archive`,
        { method: "POST" }
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        toast.error(json?.error || "Unable to archive assessment.");
        return;
      }
      toast.success("Assessment archived.");
      setArchiveTarget(null);
      if (manageId === archiveTarget.id) loadDetail(manageId);
      reload();
    } catch {
      toast.error("Network error while archiving.");
    } finally {
      setArchiving(false);
    }
  }

  async function handleReleaseResults() {
    if (!releaseTarget) return;
    setReleasing(true);
    try {
      const res = await fetch(
        `/api/instructor/assessments/${releaseTarget.id}/release`,
        { method: "POST" }
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        toast.error(json?.error || "Unable to release results.");
        return;
      }
      toast.success("Answer keys and explanations released to students.");
      setReleaseTarget(null);
      if (manageId === releaseTarget.id) loadDetail(manageId);
      reload();
    } catch {
      toast.error("Network error while releasing results.");
    } finally {
      setReleasing(false);
    }
  }

  const attachedIds = new Set(
    (detail?.questions || []).map((aq) => aq.question_id)
  );
  const availableQuestions = courseQuestions.filter(
    (q) => !attachedIds.has(q.id)
  );

  return (
    <div>
      <PageHeader
        title="Assessments"
        description="Build timed MCQ assessments from your question bank, manage drafts, and publish when ready."
        breadcrumbs={[
          { label: "Instructor", href: "/instructor/dashboard" },
          { label: "Assessments" },
        ]}
        actions={
          <Button onClick={openCreate} disabled={courses.length === 0}>
            <Plus className="h-4 w-4" />
            <span>Create Assessment</span>
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              aria-label="Search assessments"
              placeholder="Search assessment title..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Select
              aria-label="Filter by course"
              value={courseFilter}
              onChange={(e) => {
                setCourseFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-48"
            >
              <option value="">All courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.course_code}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-36"
            >
              <option value="all">All statuses</option>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </Select>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading assessments..." />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : assessments.length === 0 ? (
          <EmptyState
            icon={FileCheck2}
            title="No assessments found"
            description="Create a draft assessment and attach questions from your Question Bank."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Assessment</th>
                    <th className="px-5 py-3">Course</th>
                    <th className="px-5 py-3">Questions</th>
                    <th className="px-5 py-3">Marks</th>
                    <th className="px-5 py-3">Duration</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assessments.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{a.title}</p>
                        <p className="text-xs text-slate-500">
                          Pass: {a.passing_percentage}% · Attempts:{" "}
                          {a.max_attempts} · {formatDate(a.created_at)}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-indigo-700">
                        {a.course?.course_code}
                      </td>
                      <td className="px-5 py-3.5 text-slate-700 tabular-nums">
                        {a.question_count ?? 0}
                      </td>
                      <td className="px-5 py-3.5 text-slate-700 tabular-nums">
                        {a.total_marks}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                        {a.duration_minutes} min
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={a.status} />
                          {a.results_released_at && (
                            <span className="text-[10px] font-medium text-emerald-700">
                              Keys released
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openManage(a.id)}
                          >
                            <Settings2 className="h-3.5 w-3.5" />
                            <span>Questions</span>
                          </Button>
                          {a.status === "draft" && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEdit(a)}
                                aria-label={`Edit ${a.title}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => setPublishTarget(a)}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                <span>Publish</span>
                              </Button>
                            </>
                          )}
                          {a.status !== "draft" && !a.results_released_at && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setReleaseTarget(a)}
                            >
                              <span>Release Keys</span>
                            </Button>
                          )}
                          {a.status !== "archived" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setArchiveTarget(a)}
                              aria-label={`Archive ${a.title}`}
                            >
                              <Archive className="h-3.5 w-3.5" />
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

      {/* Create / Edit Assessment Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit Draft Assessment" : "Create Assessment"}
        description="Published assessments are locked to preserve future student attempt integrity."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="a-course" required>
                Course
              </Label>
              <Select
                id="a-course"
                value={form.courseId}
                disabled={Boolean(editing)}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, courseId: e.target.value }))
                }
                error={Boolean(formErrors.courseId)}
                className="mt-1.5"
              >
                <option value="">Select course...</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.course_code} — {c.title}
                  </option>
                ))}
              </Select>
              <FieldError message={formErrors.courseId} />
            </div>
            <div>
              <Label htmlFor="a-title" required>
                Assessment title
              </Label>
              <Input
                id="a-title"
                placeholder="e.g., Midterm Quiz 1"
                value={form.title}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, title: e.target.value }))
                }
                error={Boolean(formErrors.title)}
                className="mt-1.5"
              />
              <FieldError message={formErrors.title} />
            </div>
          </div>

          <div>
            <Label htmlFor="a-desc">Description</Label>
            <Textarea
              id="a-desc"
              rows={2}
              value={form.description}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, description: e.target.value }))
              }
              className="mt-1.5"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="a-duration" required>
                Duration (min)
              </Label>
              <Input
                id="a-duration"
                type="number"
                min="1"
                max="600"
                value={form.durationMinutes}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    durationMinutes: e.target.value,
                  }))
                }
                error={Boolean(formErrors.durationMinutes)}
                className="mt-1.5"
              />
              <FieldError message={formErrors.durationMinutes} />
            </div>
            <div>
              <Label htmlFor="a-pass" required>
                Pass %
              </Label>
              <Input
                id="a-pass"
                type="number"
                min="0"
                max="100"
                value={form.passingPercentage}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    passingPercentage: e.target.value,
                  }))
                }
                error={Boolean(formErrors.passingPercentage)}
                className="mt-1.5"
              />
              <FieldError message={formErrors.passingPercentage} />
            </div>
            <div>
              <Label htmlFor="a-attempts" required>
                Max attempts
              </Label>
              <Input
                id="a-attempts"
                type="number"
                min="1"
                max="20"
                value={form.maxAttempts}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, maxAttempts: e.target.value }))
                }
                className="mt-1.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="a-from">Available from (optional)</Label>
              <Input
                id="a-from"
                type="datetime-local"
                value={form.availableFrom}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    availableFrom: e.target.value,
                  }))
                }
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="a-until">Available until (optional)</Label>
              <Input
                id="a-until"
                type="datetime-local"
                value={form.availableUntil}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    availableUntil: e.target.value,
                  }))
                }
                error={Boolean(formErrors.availableUntil)}
                className="mt-1.5"
              />
              <FieldError message={formErrors.availableUntil} />
            </div>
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
              {editing ? "Save Draft" : "Create Draft"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Manage Assessment Questions Modal */}
      <Modal
        open={Boolean(manageId)}
        onClose={() => setManageId(null)}
        title={detail ? `${detail.title} — Questions` : "Manage Questions"}
        description={
          detail
            ? `${detail.course?.course_code} · Total marks: ${detail.total_marks} · Status: ${detail.status}`
            : ""
        }
        maxWidth="max-w-2xl"
      >
        {detailLoading || !detail ? (
          <LoadingState label="Loading assessment questions..." />
        ) : (
          <div className="space-y-5">
            {detail.status === "draft" ? (
              <form
                onSubmit={handleAttachQuestion}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
              >
                <p className="mb-3 text-xs font-semibold text-slate-700">
                  Attach approved, active question from {detail.course?.course_code} bank
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                  <div className="sm:col-span-6">
                    <Select
                      aria-label="Select question"
                      value={selectedQuestionId}
                      onChange={(e) => setSelectedQuestionId(e.target.value)}
                    >
                      <option value="">
                        {availableQuestions.length === 0
                          ? "No approved active questions available"
                          : "Select an approved question..."}
                      </option>
                      {availableQuestions.map((q) => (
                        <option key={q.id} value={q.id}>
                          [{q.difficulty}] {q.topic}:{" "}
                          {q.question_text.slice(0, 50)}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      type="number"
                      min="0.5"
                      step="0.5"
                      placeholder="Marks"
                      aria-label="Marks"
                      value={questionMarks}
                      onChange={(e) => setQuestionMarks(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      type="number"
                      min="1"
                      placeholder="Order"
                      aria-label="Order"
                      value={questionOrder}
                      onChange={(e) => setQuestionOrder(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Button
                      type="submit"
                      className="w-full"
                      loading={attaching}
                      disabled={!selectedQuestionId}
                    >
                      Add
                    </Button>
                  </div>
                </div>
              </form>
            ) : (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
                This assessment is <strong>{detail.status}</strong>. Questions
                and marks are locked to protect future attempt integrity.
              </div>
            )}

            {detail.questions.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                No questions attached yet. Add at least one question before
                publishing.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {detail.questions.map((aq) => (
                  <li
                    key={aq.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-500">
                          #{aq.question_order}
                        </span>
                        <Badge tone="indigo">{aq.marks} marks</Badge>
                        <span className="text-xs text-slate-500">
                          {aq.question?.topic}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-slate-900">
                        {aq.question?.question_text}
                      </p>
                    </div>
                    {detail.status === "draft" && (
                      <Button
                        variant="dangerOutline"
                        size="sm"
                        onClick={() => handleRemoveQuestion(aq.question_id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {detail.status === "draft" && (
              <div className="flex justify-end pt-1">
                <Button
                  disabled={detail.questions.length === 0}
                  onClick={() => setPublishTarget(detail)}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Publish Assessment</span>
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(publishTarget)}
        onClose={() => setPublishTarget(null)}
        onConfirm={handlePublish}
        loading={publishing}
        title="Publish Assessment?"
        description={`Publish "${publishTarget?.title}"? Once published, its questions, duration, passing percentage, and attempt limit will be locked.`}
        confirmLabel="Publish"
        confirmVariant="primary"
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleArchive}
        loading={archiving}
        title="Archive Assessment?"
        description={`Archive "${archiveTarget?.title}"? It will be preserved for historical records.`}
        confirmLabel="Archive"
        confirmVariant="danger"
      />

      <ConfirmDialog
        open={Boolean(releaseTarget)}
        onClose={() => setReleaseTarget(null)}
        onConfirm={handleReleaseResults}
        loading={releasing}
        title="Release Answer Keys?"
        description={`Allow students who completed "${releaseTarget?.title}" to view the correct answers and explanations?`}
        confirmLabel="Release Keys"
        confirmVariant="primary"
      />
    </div>
  );
}
