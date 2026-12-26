"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  FileText,
  Pencil,
  RefreshCw,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  Input,
  Label,
  Select,
  Textarea,
} from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/utils/format";

const DIFFICULTY_TONES = {
  easy: "emerald",
  medium: "amber",
  hard: "rose",
};

const SOURCE_LABELS = {
  ai_topic: "AI Topic",
  ai_material: "AI Material",
  manual: "Manual",
};

export function AiQuestionsView() {
  const toast = useToast();

  const [courses, setCourses] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [pendingQuestions, setPendingQuestions] = useState([]);
  const [batches, setBatches] = useState([]);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // Generation form
  const [form, setForm] = useState({
    courseId: "",
    mode: "topic",
    subject: "",
    topic: "",
    subtopic: "",
    difficulty: "medium",
    count: "3",
    materialId: "",
  });
  const [formErrors, setFormErrors] = useState({});
  const [generating, setGenerating] = useState(false);

  // Per-question action states
  const [busyId, setBusyId] = useState(null);
  const [bulkApproving, setBulkApproving] = useState(false);

  // Edit modal
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Reject modal
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState("");

  const reload = useCallback(() => setReloadTick((t) => t + 1), []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/instructor/courses", { cache: "no-store" }).then((r) =>
        r.json()
      ),
      fetch("/api/instructor/materials?pageSize=100", {
        cache: "no-store",
      }).then((r) => r.json()),
    ])
      .then(([cJson, mJson]) => {
        if (!active) return;
        const cItems = cJson?.data?.items || [];
        setCourses(cItems);
        setMaterials(mJson?.data?.items || []);
        setForm((prev) =>
          prev.courseId ? prev : { ...prev, courseId: cItems[0]?.id || "" }
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(
        "/api/instructor/questions?reviewStatus=pending_review&pageSize=50",
        { cache: "no-store" }
      ).then((r) => r.json().then((j) => ({ ok: r.ok, j }))),
      fetch("/api/instructor/ai/batches", { cache: "no-store" }).then((r) =>
        r.json().then((j) => ({ ok: r.ok, j }))
      ),
    ])
      .then(([qRes, bRes]) => {
        if (!active) return;
        if (!qRes.ok || !qRes.j?.ok) {
          throw new Error(qRes.j?.error || "Failed to load review queue.");
        }
        setPendingQuestions(qRes.j.data.items || []);
        setBatches(bRes.j?.data?.items || []);
        setSelectedIds(new Set());
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Unable to load AI questions.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadTick]);

  const courseMaterials = materials.filter(
    (m) =>
      m.course_id === form.courseId &&
      (m.mime_type === "application/pdf" ||
        m.mime_type ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
  );

  async function handleGenerate(event) {
    event.preventDefault();
    setFormErrors({});

    const errs = {};
    if (!form.courseId) errs.courseId = "Select an assigned course.";
    if (form.topic.trim().length < 2)
      errs.topic = "Topic must be at least 2 characters.";
    if (form.mode === "material" && !form.materialId) {
      errs.materialId = "Select a PDF or DOCX learning material.";
    }
    const countNum = Number(form.count);
    if (!Number.isInteger(countNum) || countNum < 1 || countNum > 10) {
      errs.count = "Choose between 1 and 10 questions.";
    }
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setGenerating(true);
    try {
      const response = await fetch("/api/instructor/ai/generate-questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId: form.courseId,
          mode: form.mode,
          subject: form.subject.trim(),
          topic: form.topic.trim(),
          subtopic: form.subtopic.trim(),
          difficulty: form.difficulty,
          questionType: "mcq",
          count: countNum,
          materialId: form.mode === "material" ? form.materialId : null,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        if (result?.details && typeof result.details === "object") {
          setFormErrors(result.details);
        }
        toast.error(result?.error || "AI question generation failed.");
        reload();
        return;
      }

      const generated = result.data?.questions?.length || 0;
      const skipped = result.data?.duplicatesSkipped || 0;
      toast.success(
        `Generated ${generated} question${generated === 1 ? "" : "s"} for review${skipped > 0 ? ` (${skipped} duplicate skipped)` : ""}.`
      );
      reload();
    } catch {
      toast.error("Network error while contacting the AI generation endpoint.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleReview(questionId, action, reason = "") {
    setBusyId(questionId);
    try {
      const res = await fetch(`/api/instructor/questions/${questionId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, rejectionReason: reason }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        toast.error(json?.error || `Failed to ${action} question.`);
        return;
      }
      toast.success(
        action === "approve"
          ? "Question approved and available in Question Bank."
          : action === "publish"
            ? "Question published."
            : "Question rejected."
      );
      setRejectTarget(null);
      setRejectReason("");
      reload();
    } catch {
      toast.error("Network error while reviewing question.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRegenerate(questionId) {
    setBusyId(questionId);
    try {
      const res = await fetch(
        `/api/instructor/questions/${questionId}/regenerate`,
        { method: "POST" }
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        toast.error(json?.error || "Failed to regenerate question.");
        return;
      }
      toast.success("Question regenerated.");
      reload();
    } catch {
      toast.error("Network error while regenerating question.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkApprove() {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBulkApproving(true);
    try {
      const res = await fetch("/api/instructor/questions/bulk-approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionIds: ids }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        toast.error(json?.error || "Bulk approve failed.");
        return;
      }
      toast.success(`Approved ${json.data.approvedCount} question(s).`);
      reload();
    } catch {
      toast.error("Network error during bulk approval.");
    } finally {
      setBulkApproving(false);
    }
  }

  function openEdit(q) {
    setEditTarget(q);
    setEditForm({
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
  }

  async function handleSaveEdit(event) {
    event.preventDefault();
    if (!editTarget || !editForm) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/instructor/questions/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        toast.error(json?.error || "Failed to update question.");
        return;
      }
      toast.success("Question changes saved.");
      setEditTarget(null);
      reload();
    } catch {
      toast.error("Network error while saving question.");
    } finally {
      setSavingEdit(false);
    }
  }

  function toggleSelect(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Question Generator"
        description="Generate draft MCQs from a topic or uploaded PDF/DOCX material via local Ollama. All AI questions require your approval before assessment use."
        breadcrumbs={[
          { label: "Instructor", href: "/instructor/dashboard" },
          { label: "AI Generator" },
        ]}
      />

      {/* Generator Form */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            <div>
              <CardTitle>Generate Questions</CardTitle>
              <CardDescription>
                Server-side local Ollama inference with strict schema validation and duplicate filtering.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleGenerate} className="space-y-4" noValidate>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
              {[
                ["topic", "Topic-based"],
                ["material", "From Uploaded Material (PDF/DOCX)"],
              ].map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, mode: val }))}
                  className={
                    form.mode === val
                      ? "cursor-pointer rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 shadow-xs"
                      : "cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                  }
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <Label htmlFor="ai-course" required>
                  Course
                </Label>
                <Select
                  id="ai-course"
                  value={form.courseId}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      courseId: e.target.value,
                      materialId: "",
                    }))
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
                <Label htmlFor="ai-subject">Subject (optional)</Label>
                <Input
                  id="ai-subject"
                  placeholder="e.g., Data Science"
                  value={form.subject}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, subject: e.target.value }))
                  }
                  className="mt-1.5"
                />
              </div>

              <div>
                <Label htmlFor="ai-topic" required>
                  Topic
                </Label>
                <Input
                  id="ai-topic"
                  placeholder="e.g., Linear Regression"
                  value={form.topic}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, topic: e.target.value }))
                  }
                  error={Boolean(formErrors.topic)}
                  className="mt-1.5"
                />
                <FieldError message={formErrors.topic} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <Label htmlFor="ai-subtopic">Subtopic (optional)</Label>
                <Input
                  id="ai-subtopic"
                  placeholder="e.g., Gradient Descent"
                  value={form.subtopic}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, subtopic: e.target.value }))
                  }
                  className="mt-1.5"
                />
              </div>

              <div>
                <Label htmlFor="ai-difficulty" required>
                  Difficulty
                </Label>
                <Select
                  id="ai-difficulty"
                  value={form.difficulty}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, difficulty: e.target.value }))
                  }
                  className="mt-1.5"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </Select>
              </div>

              <div>
                <Label htmlFor="ai-count" required>
                  Number of MCQs (1–10)
                </Label>
                <Input
                  id="ai-count"
                  type="number"
                  min="1"
                  max="10"
                  value={form.count}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, count: e.target.value }))
                  }
                  error={Boolean(formErrors.count)}
                  className="mt-1.5"
                />
                <FieldError message={formErrors.count} />
              </div>
            </div>

            {form.mode === "material" && (
              <div>
                <Label htmlFor="ai-material" required>
                  Uploaded PDF / DOCX Material
                </Label>
                <Select
                  id="ai-material"
                  value={form.materialId}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, materialId: e.target.value }))
                  }
                  error={Boolean(formErrors.materialId)}
                  className="mt-1.5"
                >
                  <option value="">
                    {courseMaterials.length === 0
                      ? "No PDF/DOCX materials uploaded for this course"
                      : "Select a learning material..."}
                  </option>
                  {courseMaterials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title} ({m.topic} — {m.file_name})
                    </option>
                  ))}
                </Select>
                <FieldError message={formErrors.materialId} />
                <p className="mt-1 text-xs text-slate-500">
                  Scanned/image-only PDFs and PPTX files are explicitly rejected unless OCR is configured.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500">
                {generating
                  ? "Generating with local Ollama model — this typically takes 15–60 seconds..."
                  : "Generated questions are saved with status Pending Review."}
              </p>
              <Button
                type="submit"
                loading={generating}
                disabled={courses.length === 0}
              >
                <Sparkles className="h-4 w-4" />
                <span>{generating ? "Generating..." : "Generate Questions"}</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Pending Review Queue */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>
              Pending Review Queue ({pendingQuestions.length})
            </CardTitle>
            <CardDescription>
              Edit, regenerate, reject, or approve AI-generated questions before they can be added to assessments.
            </CardDescription>
          </div>
          {pendingQuestions.length > 0 && (
            <Button
              size="sm"
              loading={bulkApproving}
              disabled={selectedIds.size === 0}
              onClick={handleBulkApprove}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Approve Selected ({selectedIds.size})</span>
            </Button>
          )}
        </CardHeader>

        {loading ? (
          <LoadingState label="Loading pending AI questions..." />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : pendingQuestions.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="No questions waiting for review"
            description="Generate MCQs above to populate your review queue."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingQuestions.map((q) => (
              <div key={q.id} className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(q.id)}
                      onChange={() => toggleSelect(q.id)}
                      aria-label="Select question for bulk approval"
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-indigo-700">
                        {q.course?.course_code}
                      </span>
                      <Badge tone="indigo">
                        {SOURCE_LABELS[q.source_type] || "AI"}
                      </Badge>
                      <Badge tone={DIFFICULTY_TONES[q.difficulty] || "neutral"}>
                        {q.difficulty}
                      </Badge>
                      <span className="text-xs text-slate-600">
                        {q.topic}
                        {q.subtopic ? ` / ${q.subtopic}` : ""}
                      </span>
                      {q.source_material?.title && (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <FileText className="h-3 w-3" />
                          {q.source_material.title}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyId === q.id}
                      onClick={() => openEdit(q)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busyId === q.id}
                      onClick={() => handleRegenerate(q.id)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Regenerate</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="dangerOutline"
                      disabled={busyId === q.id}
                      onClick={() => {
                        setRejectTarget(q);
                        setRejectReason("");
                      }}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Reject</span>
                    </Button>
                    <Button
                      size="sm"
                      disabled={busyId === q.id}
                      onClick={() => handleReview(q.id, "approve")}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Approve</span>
                    </Button>
                  </div>
                </div>

                <p className="pl-7 text-sm font-medium text-slate-900">
                  {q.question_text}
                </p>

                <div className="grid grid-cols-1 gap-2 pl-7 text-xs sm:grid-cols-2">
                  {[
                    ["A", q.option_a],
                    ["B", q.option_b],
                    ["C", q.option_c],
                    ["D", q.option_d],
                  ].map(([k, txt]) => (
                    <div
                      key={k}
                      className={
                        q.correct_option === k
                          ? "rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 font-medium text-emerald-800"
                          : "rounded-lg border border-slate-100 bg-slate-50 px-3 py-1.5 text-slate-600"
                      }
                    >
                      <span className="font-semibold">{k}.</span> {txt}
                    </div>
                  ))}
                </div>

                {q.explanation && (
                  <p className="ml-7 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    <span className="font-semibold text-slate-700">
                      Explanation:
                    </span>{" "}
                    {q.explanation}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Generation Batch History */}
      <Card>
        <CardHeader>
          <CardTitle>Recent AI Generation Batches</CardTitle>
        </CardHeader>
        {batches.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="No generation batches yet"
            description="Batch history and timing will appear here after your first generation."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3">Mode</th>
                  <th className="px-5 py-3">Topic</th>
                  <th className="px-5 py-3">Model</th>
                  <th className="px-5 py-3">Generated</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-indigo-700">
                      {b.course?.course_code}
                    </td>
                    <td className="px-5 py-3 text-xs capitalize text-slate-600">
                      {b.mode}
                    </td>
                    <td className="px-5 py-3 text-slate-900">
                      {b.topic}
                      <span className="ml-1.5 text-xs capitalize text-slate-400">
                        ({b.difficulty})
                      </span>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-500">
                      {b.model}
                    </td>
                    <td className="px-5 py-3 text-slate-700 tabular-nums">
                      {b.generated_count}/{b.requested_count}
                    </td>
                    <td className="px-5 py-3">
                      <Badge
                        tone={
                          b.status === "completed"
                            ? "emerald"
                            : b.status === "failed"
                              ? "rose"
                              : "amber"
                        }
                      >
                        {b.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500 tabular-nums">
                      {formatDateTime(b.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Edit Modal */}
      <Modal
        open={Boolean(editTarget && editForm)}
        onClose={() => setEditTarget(null)}
        title="Edit AI-Generated Question"
        maxWidth="max-w-2xl"
      >
        {editForm && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div>
              <Label htmlFor="eq-text">Question text</Label>
              <Textarea
                id="eq-text"
                rows={3}
                value={editForm.questionText}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, questionText: e.target.value }))
                }
                className="mt-1.5"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {["optionA", "optionB", "optionC", "optionD"].map((k) => (
                <div key={k}>
                  <Label htmlFor={`eq-${k}`}>{k.replace("option", "Option ")}</Label>
                  <Input
                    id={`eq-${k}`}
                    value={editForm[k]}
                    onChange={(e) =>
                      setEditForm((p) => ({ ...p, [k]: e.target.value }))
                    }
                    className="mt-1.5"
                  />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="eq-correct">Correct Option</Label>
                <Select
                  id="eq-correct"
                  value={editForm.correctOption}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, correctOption: e.target.value }))
                  }
                  className="mt-1.5"
                >
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="C">C</option>
                  <option value="D">D</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="eq-diff">Difficulty</Label>
                <Select
                  id="eq-diff"
                  value={editForm.difficulty}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, difficulty: e.target.value }))
                  }
                  className="mt-1.5"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="eq-exp">Explanation</Label>
              <Textarea
                id="eq-exp"
                rows={2}
                value={editForm.explanation}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, explanation: e.target.value }))
                }
                className="mt-1.5"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingEdit}>
                Save Changes
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Reject Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Question"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <Label htmlFor="reject-reason">Reason (optional)</Label>
          <Textarea
            id="reject-reason"
            rows={3}
            placeholder="e.g., Ambiguous phrasing or unsupported by material..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={busyId === rejectTarget?.id}
              onClick={() =>
                handleReview(rejectTarget.id, "reject", rejectReason.trim())
              }
            >
              Reject Question
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
