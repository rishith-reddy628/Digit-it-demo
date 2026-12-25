"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function StartAssessmentButton({ assessmentId, hasActiveAttempt = false, disabled = false }) {
  const router = useRouter();
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  async function handleStart() {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/student/assessments/${assessmentId}/start`,
        { method: "POST" }
      );
      const result = await response.json();
      if (!response.ok || !result?.ok || !result.data?.attempt?.id) {
        toast.error(result?.error || "Unable to start assessment.");
        return;
      }

      if (result.data.resumed) {
        toast.info("Resumed your existing in-progress attempt.");
      }
      router.push(`/student/attempts/${result.data.attempt.id}`);
    } catch {
      toast.error("Network error while starting assessment.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      onClick={handleStart}
      loading={loading}
      disabled={disabled}
      size="lg"
    >
      <PlayCircle className="h-4 w-4" />
      <span>{hasActiveAttempt ? "Resume Assessment" : "Start Assessment"}</span>
    </Button>
  );
}
