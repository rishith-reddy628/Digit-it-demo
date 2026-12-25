"use client";

import { ExternalLink, FileText, Lightbulb, Sparkles } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { formatFileSize } from "@/utils/format";

export function RecommendationsView({ data }) {
  const toast = useToast();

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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personalized Recommendations"
        description={`Topics scoring below ${data.thresholdPercentage}% are matched to uploaded materials from your enrolled courses.`}
        breadcrumbs={[
          { label: "Student", href: "/student/dashboard" },
          { label: "Recommendations" },
        ]}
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
            icon={Sparkles}
            title="All evaluated topics are above 50%"
            description={`Great work — across ${data.totalTopicsEvaluated} evaluated topic${data.totalTopicsEvaluated === 1 ? "" : "s"}, none scored below ${data.thresholdPercentage}%.`}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {data.recommendations.map((rec) => (
            <Card key={`${rec.courseId}-${rec.topic}`}>
              <CardHeader>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-indigo-700">
                      {rec.courseCode}
                    </span>
                    <CardTitle>{rec.topic}</CardTitle>
                  </div>
                  <CardDescription className="mt-1">{rec.reason}</CardDescription>
                </div>
                <Badge tone="rose">{rec.percentage}% Score</Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Recommended Actions
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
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

      {data.strongTopics.length > 0 && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Strong Topics (≥ 75%)</CardTitle>
              <CardDescription>
                Topics where you have demonstrated strong mastery.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {data.strongTopics.map((topic) => (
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
