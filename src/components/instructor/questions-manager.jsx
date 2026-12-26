"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { HelpCircle, Pencil, Plus, Search, Sparkles, Trash2 } from "lucide-react";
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

const EMPTY_FORM = {
  courseId: "",
  topic: "",
  questionText: "",
  optionA: "",
  optionB: "",
  optionC: "",
  optionD: "",
  correctOption: "A",
  explanation: "",
  difficulty: "medium",
  status: "active",
};

const DIFFICULTY_TONES = {
  easy: "emerald",
  medium: "amber",
  hard: "rose",
};

const SOURCE_LABELS = {
  manual: { label: "Manual", tone: "neutral" },
  ai_topic: { label: "AI Topic", tone: "indigo" },
  ai_material: { label: "AI Material", tone: "indigo" },
};

const REVIEW_LABELS = {
  ai_generated: { label: "AI Generated", tone: "indigo" },
  pending_review: { label: "Pending Review", tone: "amber" },
  approved: { label: "Approved", tone: "emerald" },
  rejected: { label: "Rejected", tone: "rose" },
  published: { label: "Published", tone: "emerald" },
};

export function QuestionsManager() {
  const toast = useToast();

  const [questions, setQuestions] = useState([]);
  const [courses, setCourses] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [reviewStatusFilter, setReviewStatusFilter] = useState("all");
  const [sourceTypeFilter, setSourceTypeFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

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
      difficulty: difficultyFilter,
      status: statusFilter,
      reviewStatus: reviewStatusFilter,
      sourceType: sourceTypeFilter,
    });
    if (courseFilter) params.set("courseId", courseFilter);
    if (topicFilter.trim()) params.set("topic", topicFilter.trim());
    if (search) params.set("search", search);

    fetch(`/api/instructor/questions?${params.toString()}`, {
      cache: "no-store",
    })
      .then((r) => r.json().then((json) => ({ ok: r.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok || !json?.ok) {
          throw new Error(json?.error || "Failed to load questions.");
        }
        setQuestions(json.data.items || []);
        setPagination(json.data.pagination || null);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Unable to load questions.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [courseFilter, difficultyFilter, page, reloadTick, reviewStatusFilter, search, sourceTypeFilter, statusFilter, topicFilter]);

  function openCreate() {
    setEditingQuestion(null);
    setForm({ ...EMPTY_FORM, courseId: courses[0]?.id || "" });
    setFormErrors({});
    setModalOpen(true);
  }

  function openEdit(q) {
    setEditingQuestion(q);
    setForm({
      courseId: q.course_id,
      topic: q.topic,
      questionText: q.question_text,
      optionA: q.option_a,
      optionB: q.option_b,
      optionC: q.option_c,
      optionD: q.option_d,
      correctOption: q.correct_option,
      explanation: q.explanation || "",
      difficulty: q.difficulty,
      status: q.status,
    });
    setFormErrors({});
    setModalOpen(true);
  }

  async function handleSave(event) {
    event.preventDefault();
    setFormErrors({});

    const nextErrors = {};
    if (!editingQuestion && !form.courseId) nextErrors.courseId = "Select a course.";
    if (form.topic.trim().length < 2) nextErrors.topic = "Topic is required.";
    if (form.questionText.trim().length < 5)
      nextErrors.questionText = "Question must be at least 5 characters.";
    for (const k of ["optionA", "optionB", "optionC", "optionD"]) {
      if (!form[k].trim()) nextErrors[k] = "Option text is required.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      const url = editingQuestion
        ? `/api/instructor/questions/${editingQuestion.id}`
        : "/api/instructor/questions";
      const method = editingQuestion ? "PATCH" : "POST";

      const payload = {
        topic: form.topic.trim(),
        questionText: form.questionText.trim(),
        optionA: form.optionA.trim(),
        optionB: form.optionB.trim(),
        optionC: form.optionC.trim(),
        optionD: form.optionD.trim(),
        correctOption: form.correctOption,
        explanation: form.explanation.trim(),
        difficulty: form.difficulty,
        status: form.status,
      };
      if (!editingQuestion) payload.courseId = form.courseId;

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        if (result?.details && typeof result.details === "object") {
          setFormErrors(result.details);
        }
        toast.error(result?.error || "Failed to save question.");
        return;
      }

      toast.success(editingQuestion ? "Question updated." : "Question created.");
      setModalOpen(false);
      reload();
    } catch {
      toast.error("Network error while saving question.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const response = await fetch(
        `/api/instructor/questions/${deleteTarget.id}`,
        { method: "DELETE" }
      );
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        toast.error(result?.error || "Failed to delete question.");
        return;
      }
      toast.success("Question deleted.");
      setDeleteTarget(null);
      reload();
    } catch {
      toast.error("Network error while deleting question.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Question Bank"
        description="Author and organize manual multiple-choice questions for your assigned courses."
        breadcrumbs={[
          { label: "Instructor", href: "/instructor/dashboard" },
          { label: "Question Bank" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/instructor/ai-questions"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Generator</span>
            </Link>
            <Button onClick={openCreate} disabled={courses.length === 0}>
              <Plus className="h-4 w-4" />
              <span>Add Question</span>
            </Button>
          </div>
        }
      />

      <Card>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            <div className="relative xl:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                aria-label="Search questions"
                placeholder="Search question text or topic..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-9"
              />
            </div>

            <Select
              aria-label="Filter by course"
              value={courseFilter}
              onChange={(e) => {
                setCourseFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.course_code}
                </option>
              ))}
            </Select>

            <Input
              aria-label="Filter by topic"
              placeholder="Topic filter..."
              value={topicFilter}
              onChange={(e) => {
                setTopicFilter(e.target.value);
                setPage(1);
              }}
            />

            <Select
              aria-label="Filter by difficulty"
              value={difficultyFilter}
              onChange={(e) => {
                setDifficultyFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </Select>
            <Select
              aria-label="Filter by review status"
              value={reviewStatusFilter}
              onChange={(e) => {
                setReviewStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-44"
            >
              <option value="all">All review states</option>
              <option value="pending_review">Pending Review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="published">Published</option>
              <option value="approved_or_published">Approved / Published</option>
            </Select>
            <Select
              aria-label="Filter by source"
              value={sourceTypeFilter}
              onChange={(e) => {
                setSourceTypeFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-40"
            >
              <option value="all">All sources</option>
              <option value="manual">Manual</option>
              <option value="ai_topic">AI Topic</option>
              <option value="ai_material">AI Material</option>
            </Select>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading questions..." />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : questions.length === 0 ? (
          <EmptyState
            icon={HelpCircle}
            title="No questions found"
            description={
              courses.length === 0
                ? "You need an assigned course before creating questions."
                : "Create your first manual MCQ to build assessments."
            }
          />
        ) : (
          <>
            <div className="divide-y divide-slate-100">
              {questions.map((q) => (
                <div
                  key={q.id}
                  className="flex flex-col gap-3 px-5 py-4 hover:bg-slate-50/50 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-indigo-700">
                        {q.course?.course_code}
                      </span>
                      <span className="text-xs text-slate-400">•</span>
                      <span className="text-xs font-medium text-slate-600">
                        {q.topic}
                      </span>
                      {q.subtopic && (
                        <span className="text-xs text-slate-400">
                          / {q.subtopic}
                        </span>
                      )}
                      <Badge tone={DIFFICULTY_TONES[q.difficulty] || "neutral"}>
                        {q.difficulty}
                      </Badge>
                      <Badge
                        tone={SOURCE_LABELS[q.source_type]?.tone || "neutral"}
                      >
                        {SOURCE_LABELS[q.source_type]?.label || "Manual"}
                      </Badge>
                      <Badge
                        tone={REVIEW_LABELS[q.review_status]?.tone || "neutral"}
                      >
                        {REVIEW_LABELS[q.review_status]?.label ||
                          q.review_status ||
                          "Approved"}
                      </Badge>
                      <StatusBadge status={q.status} />
                    </div>
                    <p className="text-sm font-medium text-slate-900">
                      {q.question_text}
                    </p>
                    <div className="grid grid-cols-1 gap-1.5 text-xs text-slate-600 sm:grid-cols-2">
                      {[
                        ["A", q.option_a],
                        ["B", q.option_b],
                        ["C", q.option_c],
                        ["D", q.option_d],
                      ].map(([key, text]) => (
                        <div
                          key={key}
                          className={
                            q.correct_option === key
                              ? "rounded-md border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 font-medium text-emerald-800"
                              : "rounded-md border border-slate-100 bg-slate-50 px-2.5 py-1"
                          }
                        >
                          <span className="font-semibold">{key}.</span> {text}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEdit(q)}
                      aria-label="Edit question"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      variant="dangerOutline"
                      size="sm"
                      onClick={() => setDeleteTarget(q)}
                      aria-label="Delete question"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <Pagination
              pagination={pagination}
              onPageChange={setPage}
              loading={loading}
            />
          </>
        )}
      </Card>

      {/* Create / Edit Question Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingQuestion ? "Edit Question" : "Create MCQ Question"}
        description="Questions are restricted to your assigned courses. Correct answers are protected from student endpoints."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="q-course" required>
                Course
              </Label>
              <Select
                id="q-course"
                value={form.courseId}
                disabled={Boolean(editingQuestion)}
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
              <Label htmlFor="q-topic" required>
                Topic
              </Label>
              <Input
                id="q-topic"
                placeholder="e.g., Sorting Algorithms"
                value={form.topic}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, topic: e.target.value }))
                }
                error={Boolean(formErrors.topic)}
                className="mt-1.5"
              />
              <FieldError message={formErrors.topic} />
            </div>
          </div>

          <div>
            <Label htmlFor="q-text" required>
              Question text
            </Label>
            <Textarea
              id="q-text"
              rows={3}
              placeholder="Write the multiple-choice question..."
              value={form.questionText}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, questionText: e.target.value }))
              }
              error={Boolean(formErrors.questionText)}
              className="mt-1.5"
            />
            <FieldError message={formErrors.questionText} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              ["optionA", "Option A"],
              ["optionB", "Option B"],
              ["optionC", "Option C"],
              ["optionD", "Option D"],
            ].map(([field, label]) => (
              <div key={field}>
                <Label htmlFor={`q-${field}`} required>
                  {label}
                </Label>
                <Input
                  id={`q-${field}`}
                  value={form[field]}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, [field]: e.target.value }))
                  }
                  error={Boolean(formErrors[field])}
                  className="mt-1.5"
                />
                <FieldError message={formErrors[field]} />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="q-correct" required>
                Correct Option
              </Label>
              <Select
                id="q-correct"
                value={form.correctOption}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    correctOption: e.target.value,
                  }))
                }
                className="mt-1.5"
              >
                <option value="A">Option A</option>
                <option value="B">Option B</option>
                <option value="C">Option C</option>
                <option value="D">Option D</option>
              </Select>
            </div>

            <div>
              <Label htmlFor="q-difficulty" required>
                Difficulty
              </Label>
              <Select
                id="q-difficulty"
                value={form.difficulty}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, difficulty: e.target.value }))
                }
                className="mt-1.5"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </Select>
            </div>

            <div>
              <Label htmlFor="q-status" required>
                Status
              </Label>
              <Select
                id="q-status"
                value={form.status}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, status: e.target.value }))
                }
                className="mt-1.5"
              >
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="q-explanation">Explanation (optional)</Label>
            <Textarea
              id="q-explanation"
              rows={2}
              placeholder="Explain why the correct option is right..."
              value={form.explanation}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, explanation: e.target.value }))
              }
              className="mt-1.5"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingQuestion ? "Save Changes" : "Create Question"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete Question?"
        description="Questions already attached to an assessment cannot be deleted. Proceed with removing this question from the bank?"
        confirmLabel="Delete"
        confirmVariant="danger"
      />
    </div>
  );
}
