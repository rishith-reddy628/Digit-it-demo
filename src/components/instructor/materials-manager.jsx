"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Search,
  Trash2,
  Upload,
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
import { formatDate, formatFileSize } from "@/utils/format";

const MIME_LABELS = {
  "application/pdf": "PDF",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "DOCX",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    "PPTX",
};

export function MaterialsManager() {
  const toast = useToast();

  const [materials, setMaterials] = useState([]);
  const [courses, setCourses] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [form, setForm] = useState({
    courseId: "",
    title: "",
    topic: "",
    description: "",
  });
  const [file, setFile] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [uploading, setUploading] = useState(false);

  // Delete dialog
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
    });
    if (courseFilter) params.set("courseId", courseFilter);
    if (search) params.set("search", search);

    fetch(`/api/instructor/materials?${params.toString()}`, {
      cache: "no-store",
    })
      .then((r) => r.json().then((json) => ({ ok: r.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok || !json?.ok) {
          throw new Error(json?.error || "Failed to load materials.");
        }
        setMaterials(json.data.items || []);
        setPagination(json.data.pagination || null);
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
  }, [courseFilter, page, reloadTick, search]);

  async function handleUpload(event) {
    event.preventDefault();
    setFormErrors({});

    const nextErrors = {};
    if (!form.courseId) nextErrors.courseId = "Select an assigned course.";
    if (form.title.trim().length < 2)
      nextErrors.title = "Title must be at least 2 characters.";
    if (form.topic.trim().length < 2)
      nextErrors.topic = "Topic/module must be at least 2 characters.";
    if (!file) nextErrors.file = "Choose a PDF, DOCX, or PPTX file.";
    if (file && file.size > 20 * 1024 * 1024) {
      nextErrors.file = "File must be 20 MB or smaller.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("courseId", form.courseId);
      fd.append("title", form.title.trim());
      fd.append("topic", form.topic.trim());
      fd.append("description", form.description.trim());
      fd.append("file", file);

      const response = await fetch("/api/instructor/materials", {
        method: "POST",
        body: fd,
      });
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        if (result?.details && typeof result.details === "object") {
          setFormErrors(result.details);
        }
        toast.error(result?.error || "Failed to upload material.");
        return;
      }

      toast.success("Learning material uploaded securely.");
      setUploadOpen(false);
      setForm({ courseId: "", title: "", topic: "", description: "" });
      setFile(null);
      reload();
    } catch {
      toast.error("Network error while uploading file.");
    } finally {
      setUploading(false);
    }
  }

  async function handleOpenFile(material, download = false) {
    try {
      const url = `/api/instructor/materials/${material.id}${download ? "?download=1" : ""}`;
      const response = await fetch(url, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result?.ok || !result.data?.signedUrl) {
        toast.error(result?.error || "Unable to open material.");
        return;
      }
      window.open(result.data.signedUrl, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Network error while generating secure file link.");
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const response = await fetch(
        `/api/instructor/materials/${deleteTarget.id}`,
        { method: "DELETE" }
      );
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        toast.error(result?.error || "Failed to delete material.");
        return;
      }
      toast.success("Learning material deleted.");
      setDeleteTarget(null);
      reload();
    } catch {
      toast.error("Network error while deleting material.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Learning Materials"
        description="Upload and share private PDF, DOCX, and PPTX resources for your assigned courses."
        breadcrumbs={[
          { label: "Instructor", href: "/instructor/dashboard" },
          { label: "Materials" },
        ]}
        actions={
          <Button
            onClick={() => {
              setFormErrors({});
              setUploadOpen(true);
            }}
            disabled={courses.length === 0}
          >
            <Upload className="h-4 w-4" />
            <span>Upload Material</span>
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              aria-label="Search materials"
              placeholder="Search title, topic, or filename..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>
          <div>
            <Label htmlFor="mat-course-filter" className="sr-only">
              Filter by course
            </Label>
            <Select
              id="mat-course-filter"
              value={courseFilter}
              onChange={(e) => {
                setCourseFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-56"
            >
              <option value="">All assigned courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.course_code} — {c.title}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading materials..." />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : materials.length === 0 ? (
          <EmptyState
            icon={FolderOpen}
            title="No learning materials found"
            description={
              courses.length === 0
                ? "You need at least one assigned course before uploading materials."
                : "Upload your first PDF, DOCX, or PPTX resource."
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Material</th>
                    <th className="px-5 py-3">Course</th>
                    <th className="px-5 py-3">Topic</th>
                    <th className="px-5 py-3">File</th>
                    <th className="px-5 py-3">Uploaded</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {materials.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <div className="flex items-start gap-2.5">
                          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                          <div className="min-w-0">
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
                      <td className="px-5 py-3.5 text-slate-600">
                        {item.topic}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600">
                        <p className="max-w-[180px] truncate font-medium text-slate-700">
                          {item.file_name}
                        </p>
                        <p className="text-slate-500 tabular-nums">
                          {MIME_LABELS[item.mime_type] || "FILE"} ·{" "}
                          {formatFileSize(item.file_size)}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums">
                        {formatDate(item.created_at)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenFile(item, false)}
                            aria-label={`Preview ${item.title}`}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span className="hidden xl:inline">View</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenFile(item, true)}
                            aria-label={`Download ${item.title}`}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="dangerOutline"
                            size="sm"
                            onClick={() => setDeleteTarget(item)}
                            aria-label={`Delete ${item.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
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

      {/* Upload Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Learning Material"
        description="Files are stored privately and validated server-side (PDF, DOCX, PPTX up to 20 MB)."
      >
        <form onSubmit={handleUpload} className="space-y-4" noValidate>
          <div>
            <Label htmlFor="mat-course" required>
              Assigned course
            </Label>
            <Select
              id="mat-course"
              value={form.courseId}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, courseId: e.target.value }))
              }
              error={Boolean(formErrors.courseId)}
              className="mt-1.5"
            >
              <option value="">Select a course...</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.course_code} — {c.title}
                </option>
              ))}
            </Select>
            <FieldError message={formErrors.courseId} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="mat-title" required>
                Title
              </Label>
              <Input
                id="mat-title"
                placeholder="e.g., Week 1 Lecture Slides"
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
              <Label htmlFor="mat-topic" required>
                Topic / Module
              </Label>
              <Input
                id="mat-topic"
                placeholder="e.g., Arrays & Linked Lists"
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
            <Label htmlFor="mat-description">Description</Label>
            <Textarea
              id="mat-description"
              placeholder="Optional notes or reading instructions..."
              value={form.description}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, description: e.target.value }))
              }
              className="mt-1.5"
            />
          </div>

          <div>
            <Label htmlFor="mat-file" required>
              File (PDF, DOCX, or PPTX, max 20 MB)
            </Label>
            <Input
              id="mat-file"
              type="file"
              accept=".pdf,.docx,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              error={Boolean(formErrors.file)}
              className="mt-1.5 py-1.5"
            />
            <FieldError message={formErrors.file} />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              variant="secondary"
              onClick={() => setUploadOpen(false)}
              disabled={uploading}
            >
              Cancel
            </Button>
            <Button type="submit" loading={uploading}>
              <Upload className="h-4 w-4" />
              <span>Upload</span>
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete Learning Material?"
        description={`Permanently delete "${deleteTarget?.title}" (${deleteTarget?.file_name}) from private storage?`}
        confirmLabel="Delete"
        confirmVariant="danger"
      />
    </div>
  );
}
