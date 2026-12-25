"use client";

import { useEffect, useState } from "react";
import { Download, ExternalLink, FileText, FolderOpen, Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { formatDate, formatFileSize } from "@/utils/format";

const MIME_LABELS = {
  "application/pdf": "PDF",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PPTX",
};

export function StudentMaterialsView() {
  const toast = useToast();

  const [materials, setMaterials] = useState([]);
  const [courses, setCourses] = useState([]);
  const [courseFilter, setCourseFilter] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/student/courses", { cache: "no-store" })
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
    const timer = setTimeout(() => setSearch(trimmed), 300);
    return () => clearTimeout(timer);
  }, [search, searchInput]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (courseFilter) params.set("courseId", courseFilter);
    if (topicFilter.trim()) params.set("topic", topicFilter.trim());
    if (search) params.set("search", search);

    fetch(`/api/student/materials?${params.toString()}`, { cache: "no-store" })
      .then((r) => r.json().then((json) => ({ ok: r.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok || !json?.ok) {
          throw new Error(json?.error || "Failed to load materials.");
        }
        setMaterials(json.data.items || []);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Unable to load materials.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [courseFilter, reloadTick, search, topicFilter]);

  async function openMaterial(material, download = false) {
    try {
      const url = `/api/student/materials/${material.id}${download ? "?download=1" : ""}`;
      const res = await fetch(url, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json?.ok || !json.data?.signedUrl) {
        toast.error(json?.error || "Unable to access material.");
        return;
      }
      window.open(json.data.signedUrl, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Network error while opening file.");
    }
  }

  return (
    <div>
      <PageHeader
        title="Learning Materials"
        description="Read-only study resources uploaded for your enrolled courses."
        breadcrumbs={[
          { label: "Student", href: "/student/dashboard" },
          { label: "Materials" },
        ]}
      />

      <Card>
        <div className="grid grid-cols-1 gap-3 border-b border-slate-100 p-4 md:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              aria-label="Search materials"
              placeholder="Search titles or descriptions..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select
            aria-label="Filter by course"
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
          >
            <option value="">All enrolled courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.course_code} — {c.title}
              </option>
            ))}
          </Select>
          <Input
            aria-label="Filter by topic"
            placeholder="Filter by topic..."
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
          />
        </div>

        {loading ? (
          <LoadingState label="Loading materials..." />
        ) : error ? (
          <ErrorState
            message={error}
            onRetry={() => setReloadTick((t) => t + 1)}
          />
        ) : materials.length === 0 ? (
          <EmptyState
            icon={FolderOpen}
            title="No learning materials found"
            description="Only materials from your actively enrolled courses appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Material</th>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3">Topic</th>
                  <th className="px-5 py-3">File</th>
                  <th className="px-5 py-3">Uploaded</th>
                  <th className="px-5 py-3 text-right">Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {materials.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <div className="flex items-start gap-2.5">
                        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                        <div>
                          <p className="font-medium text-slate-900">
                            {item.title}
                          </p>
                          {item.description && (
                            <p className="line-clamp-1 text-xs text-slate-500">
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-indigo-700">
                      {item.course?.course_code}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{item.topic}</td>
                    <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums">
                      {MIME_LABELS[item.mime_type] || "FILE"} ·{" "}
                      {formatFileSize(item.file_size)}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums">
                      {formatDate(item.created_at)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openMaterial(item, false)}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Open</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openMaterial(item, true)}
                          aria-label={`Download ${item.title}`}
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
