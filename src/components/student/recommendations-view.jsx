"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Lightbulb,
  Sparkles,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/input";
import { EmptyState, PageHeader } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { formatDate, formatFileSize } from "@/utils/format";

const PRIORITY_TONES = {
  high: "rose",
  medium: "amber",
  low: "neutral",
};

export function RecommendationsView({ data: initialData }) {
  const toast = useToast();
  const [data, setData] = useState(initialData);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  async function openMaterial(materialId) {
    try {
      const res = await fetch(`/api/student/materials/${materialId}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json?.ok || !json.data?.signedUrl) {
        toast.error(json?.error || "Unable to open material.");
        return;
      }
      window.open(json.data.signedUrl, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Network error while opening material.");
    }
  }

  async function handleGenerateAiGuidance() {
    setGeneratingAi(true);
    try {
      const res = await fetch("/api/student/recommendations?ai=1", {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        toast.error(json?.error || "Unable to generate AI study guidance.");
        return;
      }
      setData(json.data);
      if (json.data.aiEnhanced) {
        toast.success("Personalized AI study guidance updated.");
      } else {
        toast.info(
          "Local AI guidance service is unavailable right now. Deterministic study plans are shown."
        );
      }
    } catch {
      toast.error("Network error while contacting AI guidance service.");
    } finally {
      setGeneratingAi(false);
    }
  }

  async function handleStatusChange(recId, nextStatus) {
    if (!recId) return;
    setUpdatingId(recId);
    try {
      const res = await fetch(`/api/student/recommendations/${recId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        toast.error(json?.error || "Unable to update recommendation status.");
        return;
      }
      setData((prev) => ({
        ...prev,
        recommendations: prev.recommendations.map((rec) =>
          rec.id === recId ? { ...rec, status: json.data.status } : rec
        ),
      }));
      toast.success("Progress status updated.");
    } catch {
      toast.error("Network error while updating status.");
    } finally {
      setUpdatingId(null);
    }
  }

  const goodTopics = data.goodTopics || [];
  const needsImprovementTopics = data.needsImprovementTopics || [];
  const strongTopics = data.strongTopics || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personalized Recommendations"
        description={`Topics scoring below ${data.thresholdPercentage}% are flagged deterministically and matched to uploaded materials from your enrolled courses.`}
        breadcrumbs={[
          { label: "Student", href: "/student/dashboard" },
          { label: "Recommendations" },
        ]}
        actions={
          data.recommendations.length > 0 ? (
            <Button
              onClick={handleGenerateAiGuidance}
              loading={generatingAi}
              variant="secondary"
            >
              <Sparkles className="h-4 w-4 text-indigo-600" />
              <span>Generate AI Study Guidance</span>
            </Button>
          ) : null
        }
      />

      {data.totalTopicsEvaluated === 0 ? (
        <Card>
          <EmptyState
            icon={Lightbulb}
            title="No performance data yet"
            description="Complete and submit an assessment to receive tailored topic recommendations."
          />
        </Card>
      ) : data.recommendations.length === 0 ? (
        <Card>
          <EmptyState
            icon={CheckCircle2}
            title="All evaluated topics are at or above 50%"
            description={`Great work — across ${data.totalTopicsEvaluated} evaluated topic${data.totalTopicsEvaluated === 1 ? "" : "s"}, none scored below ${data.thresholdPercentage}%.`}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {data.recommendations.map((rec) => (
            <Card key={`${rec.courseId}-${rec.topic}`}>
              <CardHeader className="flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-indigo-700">
                      {rec.courseCode}
                    </span>
                    <CardTitle>{rec.topic}</CardTitle>
                    <Badge tone={PRIORITY_TONES[rec.priority] || "neutral"}>
                      {rec.priority === "high"
                        ? "High Priority"
                        : "Medium Priority"}
                    </Badge>
                    <Badge tone="rose">{rec.percentage}% Score</Badge>
                  </div>
                  <CardDescription className="mt-1">
                    {rec.reason} · Added {formatDate(rec.createdAt)}
                  </CardDescription>
                </div>

                {rec.id && (
                  <div className="flex shrink-0 items-center gap-2">
                    <Select
                      aria-label={`Status for ${rec.topic}`}
                      value={rec.status || "pending"}
                      disabled={updatingId === rec.id}
                      onChange={(e) =>
                        handleStatusChange(rec.id, e.target.value)
                      }
                      className="w-36"
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </Select>
                  </div>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                {rec.aiGuidance && (
                  <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-4">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-indigo-800">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        AI Study Coach Guidance
                        {rec.aiModel ? ` (${rec.aiModel})` : ""}
                      </span>
                    </div>
                    <p className="whitespace-pre-line text-sm text-indigo-950">
                      {rec.aiGuidance}
                    </p>
                  </div>
                )}

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Suggested Revision Sequence
                  </p>
                  <ul className="space-y-1.5 text-sm text-slate-700">
                    {rec.suggestions.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Matched Learning Materials
                  </p>
                  {rec.hasMatchingMaterial ? (
                    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {rec.recommendedMaterials.map((mat) => (
                        <li
                          key={mat.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-900">
                                {mat.title}
                              </p>
                              <p className="truncate text-xs text-slate-500">
                                {mat.topic} · {mat.file_name} ·{" "}
                                {formatFileSize(mat.file_size)}
                              </p>
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openMaterial(mat.id)}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Open Material</span>
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-lg border border-dashed border-slate-200 px-4 py-4 text-xs text-slate-500">
                      No suitable uploaded learning material currently matches{" "}
                      <strong>{rec.topic}</strong> in {rec.courseCode}.
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {needsImprovementTopics.length > 0 && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Needs Improvement (50–59%)</CardTitle>
              <CardDescription>
                Topics just above the weak threshold worth reinforcing.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {needsImprovementTopics.map((topic) => (
              <Badge key={`${topic.courseId}-${topic.topic}`} tone="amber">
                {topic.topic} ({topic.courseCode}) — {topic.percentage}%
              </Badge>
            ))}
          </CardContent>
        </Card>
      )}

      {goodTopics.length > 0 && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Good Topics (60–79%)</CardTitle>
              <CardDescription>
                Solid understanding with room to reach mastery.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {goodTopics.map((topic) => (
              <Badge key={`${topic.courseId}-${topic.topic}`} tone="indigo">
                {topic.topic} ({topic.courseCode}) — {topic.percentage}%
              </Badge>
            ))}
          </CardContent>
        </Card>
      )}

      {strongTopics.length > 0 && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Strong Topics (80–100%)</CardTitle>
              <CardDescription>
                Topics where you have demonstrated strong mastery.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {strongTopics.map((topic) => (
              <Badge key={`${topic.courseId}-${topic.topic}`} tone="emerald">
                {topic.topic} ({topic.courseCode}) — {topic.percentage}%
              </Badge>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
