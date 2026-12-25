"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Send,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/utils/cn";

function formatRemaining(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return hrs > 0
    ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}`
    : `${pad(mins)}:${pad(secs)}`;
}

export function AttemptExamView({
  initialAttempt,
  initialQuestions,
  serverNow,
}) {
  const router = useRouter();
  const toast = useToast();

  // Compute clock skew between server & browser so countdown tracks server expiry accurately
  const [clockOffsetMs] = useState(() =>
    serverNow ? new Date(serverNow).getTime() - Date.now() : 0
  );
  const expiresAtMs = useMemo(
    () => new Date(initialAttempt.expires_at).getTime(),
    [initialAttempt.expires_at]
  );

  const [questions, setQuestions] = useState(initialQuestions);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingMs, setRemainingMs] = useState(() =>
    Math.max(0, expiresAtMs - (Date.now() + clockOffsetMs))
  );
  const [savingId, setSavingId] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const autoSubmittedRef = useRef(false);

  const currentQuestion = questions[currentIndex];
  const answeredCount = questions.filter((q) => Boolean(q.selected_option)).length;
  const unansweredCount = questions.length - answeredCount;
  const flaggedCount = questions.filter((q) => q.is_marked_for_review).length;

  const submitAttempt = useCallback(
    async (isTimeout = false) => {
      if (submitting) return;
      setSubmitting(true);
      try {
        const res = await fetch(
          `/api/student/attempts/${initialAttempt.id}/submit`,
          { method: "POST" }
        );
        const json = await res.json();
        if (!res.ok || !json?.ok) {
          toast.error(json?.error || "Unable to submit assessment.");
          setSubmitting(false);
          return;
        }
        toast.success(
          isTimeout
            ? "Time expired. Your saved answers have been submitted."
            : json.data?.alreadyFinalized
              ? "Attempt was already finalized."
              : "Assessment submitted and graded."
        );
        router.replace(`/student/results/${initialAttempt.id}`);
        router.refresh();
      } catch {
        toast.error("Network error while submitting assessment.");
        setSubmitting(false);
      }
    },
    [initialAttempt.id, router, submitting, toast]
  );

  // Persistent server-anchored countdown
  useEffect(() => {
    const tick = () => {
      const next = Math.max(0, expiresAtMs - (Date.now() + clockOffsetMs));
      setRemainingMs(next);
      if (next <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        submitAttempt(true);
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [clockOffsetMs, expiresAtMs, submitAttempt]);

  async function persistAnswer(questionId, selectedOption, isMarkedForReview) {
    setSaveError("");
    setSavingId(questionId);

    // Optimistic local update
    setQuestions((prev) =>
      prev.map((q) =>
        q.question_id === questionId
          ? {
              ...q,
              selected_option: selectedOption,
              is_marked_for_review: isMarkedForReview,
            }
          : q
      )
    );

    try {
      const res = await fetch(
        `/api/student/attempts/${initialAttempt.id}/answers`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            questionId,
            selectedOption,
            isMarkedForReview,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        if (/expired|finalized/i.test(json?.error || "")) {
          toast.info(json.error);
          router.replace(`/student/results/${initialAttempt.id}`);
          return;
        }
        setSaveError(json?.error || "Failed to save answer.");
        toast.error(json?.error || "Failed to save answer.");
      }
    } catch {
      setSaveError("Connection interrupted. Please retry selecting your answer.");
    } finally {
      setSavingId(null);
    }
  }

  const isUrgent = remainingMs > 0 && remainingMs <= 5 * 60 * 1000;

  return (
    <div className="space-y-5">
      {/* Sticky Exam Header */}
      <Card>
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-mono text-xs font-semibold text-indigo-700">
              {initialAttempt.assessment?.course?.course_code} · Attempt #
              {initialAttempt.attempt_number}
            </p>
            <h1 className="text-lg font-semibold text-slate-900">
              {initialAttempt.assessment?.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className={cn(
                "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold tabular-nums",
                isUrgent
                  ? "border-rose-300 bg-rose-50 text-rose-700"
                  : "border-slate-200 bg-slate-50 text-slate-900"
              )}
              aria-live="polite"
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>{formatRemaining(remainingMs)}</span>
            </div>

            <Button
              onClick={() => setConfirmOpen(true)}
              disabled={submitting}
              variant="primary"
            >
              <Send className="h-4 w-4" />
              <span>Submit Assessment</span>
            </Button>
          </div>
        </div>
      </Card>

      {saveError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
        {/* Question Area */}
        <Card className="lg:col-span-3">
          {currentQuestion ? (
            <CardContent className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-900">
                    Question {currentIndex + 1} of {questions.length}
                  </span>
                  <span>•</span>
                  <span>{currentQuestion.topic}</span>
                  <span>•</span>
                  <span className="tabular-nums">
                    {currentQuestion.marks} mark
                    {Number(currentQuestion.marks) === 1 ? "" : "s"}
                  </span>
                </div>

                <Button
                  size="sm"
                  variant={
                    currentQuestion.is_marked_for_review ? "dangerOutline" : "ghost"
                  }
                  onClick={() =>
                    persistAnswer(
                      currentQuestion.question_id,
                      currentQuestion.selected_option || null,
                      !currentQuestion.is_marked_for_review
                    )
                  }
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>
                    {currentQuestion.is_marked_for_review
                      ? "Marked for review"
                      : "Mark for review"}
                  </span>
                </Button>
              </div>

              <p className="text-base leading-7 font-medium text-slate-900">
                {currentQuestion.question_text}
              </p>

              <fieldset className="space-y-2.5">
                <legend className="sr-only">Answer options</legend>
                {[
                  ["A", currentQuestion.option_a],
                  ["B", currentQuestion.option_b],
                  ["C", currentQuestion.option_c],
                  ["D", currentQuestion.option_d],
                ].map(([key, text]) => {
                  const selected = currentQuestion.selected_option === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        persistAnswer(
                          currentQuestion.question_id,
                          key,
                          currentQuestion.is_marked_for_review
                        )
                      }
                      className={cn(
                        "flex w-full cursor-pointer items-start gap-3 rounded-xl border p-4 text-left text-sm transition-colors",
                        selected
                          ? "border-indigo-500 bg-indigo-50/70 text-indigo-950 ring-1 ring-indigo-500"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                          selected
                            ? "border-indigo-600 bg-indigo-600 text-white"
                            : "border-slate-300 bg-slate-50 text-slate-600"
                        )}
                      >
                        {key}
                      </span>
                      <span className="pt-0.5 leading-5">{text}</span>
                    </button>
                  );
                })}
              </fieldset>

              <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                <Button
                  variant="secondary"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Previous</span>
                </Button>

                <span className="text-xs text-slate-400">
                  {savingId === currentQuestion.question_id
                    ? "Saving..."
                    : currentQuestion.selected_option
                      ? "Saved to server"
                      : "Not answered yet"}
                </span>

                <Button
                  variant="secondary"
                  disabled={currentIndex >= questions.length - 1}
                  onClick={() =>
                    setCurrentIndex((i) =>
                      Math.min(questions.length - 1, i + 1)
                    )
                  }
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          ) : null}
        </Card>

        {/* Navigator Sidebar */}
        <Card className="h-fit">
          <CardContent className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Question Navigator
            </h2>

            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = Boolean(q.selected_option);
                const isFlagged = q.is_marked_for_review;

                return (
                  <button
                    key={q.question_id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={cn(
                      "flex h-9 cursor-pointer items-center justify-center rounded-lg border text-xs font-semibold tabular-nums transition-colors",
                      isCurrent && "ring-2 ring-indigo-500 ring-offset-1",
                      isFlagged
                        ? "border-amber-300 bg-amber-50 text-amber-800"
                        : isAnswered
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    )}
                    aria-label={`Go to question ${idx + 1}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Answered
                </span>
                <span className="font-semibold tabular-nums">
                  {answeredCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Unanswered</span>
                <span className="font-semibold tabular-nums">
                  {unansweredCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <Flag className="h-3.5 w-3.5 text-amber-600" />
                  Marked for review
                </span>
                <span className="font-semibold tabular-nums">
                  {flaggedCount}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          submitAttempt(false);
        }}
        loading={submitting}
        title="Submit Assessment?"
        description={`You have answered ${answeredCount} of ${questions.length} question${questions.length === 1 ? "" : "s"}${unansweredCount > 0 ? ` (${unansweredCount} unanswered)` : ""}. Once submitted, you cannot change your answers.`}
        confirmLabel="Confirm & Submit"
        confirmVariant="primary"
      />
    </div>
  );
}
