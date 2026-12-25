"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Ban,
  BookOpen,
  CheckCircle2,
  Eye,
  GraduationCap,
  Pencil,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Select } from "@/components/ui/input";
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

export function UserManager({ role, secretKeyConfigured = true }) {
  const isStudent = role === "student";
  const singular = isStudent ? "Student" : "Instructor";
  const plural = isStudent ? "Students" : "Instructors";
  const apiBase = isStudent ? "/api/admin/students" : "/api/admin/instructors";
  const Icon = isStudent ? GraduationCap : Users;

  const toast = useToast();

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Invite modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({ fullName: "", email: "" });
  const [inviteErrors, setInviteErrors] = useState({});
  const [inviting, setInviting] = useState(false);

  // Edit modal
  const [editTarget, setEditTarget] = useState(null);
  const [editName, setEditName] = useState("");
  const [editErrors, setEditErrors] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);

  // View details modal
  const [detailTarget, setDetailTarget] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  // Status confirm dialog
  const [statusTarget, setStatusTarget] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);
  const triggerReload = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  const fetchUsers = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "10",
      status: statusFilter,
    });
    if (search) params.set("search", search);

    const response = await fetch(`${apiBase}?${params.toString()}`, {
      cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok || !result?.ok) {
      throw new Error(result?.error || `Failed to load ${plural.toLowerCase()}.`);
    }
    return result.data;
  }, [apiBase, page, plural, search, statusFilter]);

  const loadUsers = triggerReload;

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
    fetchUsers()
      .then((data) => {
        if (!active) return;
        setItems(data.items || []);
        setPagination(data.pagination || null);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || `Unable to load ${plural.toLowerCase()}.`);
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchUsers, plural, reloadTick]);

  async function handleInviteSubmit(event) {
    event.preventDefault();
    setInviteErrors({});

    const nextErrors = {};
    if (inviteForm.fullName.trim().length < 2) {
      nextErrors.fullName = "Full name must be at least 2 characters.";
    }
    if (!inviteForm.email.trim()) {
      nextErrors.email = "Email address is required.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setInviteErrors(nextErrors);
      return;
    }

    setInviting(true);
    try {
      const response = await fetch(apiBase, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: inviteForm.fullName.trim(),
          email: inviteForm.email.trim(),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        if (result?.details && typeof result.details === "object") {
          setInviteErrors(result.details);
        }
        toast.error(result?.error || `Failed to invite ${singular.toLowerCase()}.`);
        return;
      }

      toast.success(`${singular} invitation sent to ${result.data.email}.`);
      setInviteOpen(false);
      setInviteForm({ fullName: "", email: "" });
      loadUsers();
    } catch {
      toast.error("Network error while sending invitation.");
    } finally {
      setInviting(false);
    }
  }

  async function handleEditSubmit(event) {
    event.preventDefault();
    if (!editTarget) return;
    setEditErrors({});

    if (editName.trim().length < 2) {
      setEditErrors({ fullName: "Full name must be at least 2 characters." });
      return;
    }

    setSavingEdit(true);
    try {
      const response = await fetch(`${apiBase}/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: editName.trim() }),
      });
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        if (result?.details && typeof result.details === "object") {
          setEditErrors(result.details);
        }
        toast.error(result?.error || `Failed to update ${singular.toLowerCase()}.`);
        return;
      }

      toast.success(`${singular} profile updated.`);
      setEditTarget(null);
      loadUsers();
    } catch {
      toast.error("Network error while updating profile.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function openDetails(user) {
    setDetailTarget(user);
    setDetailData(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      const response = await fetch(`${apiBase}/${user.id}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        throw new Error(result?.error || "Failed to load details.");
      }
      setDetailData(result.data);
    } catch (err) {
      setDetailError(err.message || "Unable to load profile details.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleConfirmStatus() {
    if (!statusTarget) return;
    const nextStatus = statusTarget.status === "active" ? "suspended" : "active";
    setUpdatingStatus(true);
    try {
      const response = await fetch(`${apiBase}/${statusTarget.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        toast.error(result?.error || "Failed to update account status.");
        return;
      }

      toast.success(
        `${singular} account ${nextStatus === "active" ? "activated" : "suspended"}.`
      );
      setStatusTarget(null);
      loadUsers();
    } catch {
      toast.error("Network error while updating status.");
    } finally {
      setUpdatingStatus(false);
    }
  }

  return (
    <div>
      <PageHeader
        title={plural}
        description={`Invite, edit, and manage ${plural.toLowerCase()} across the platform.`}
        breadcrumbs={[
          { label: "Admin", href: "/admin/dashboard" },
          { label: plural },
        ]}
        actions={
          <Button onClick={() => setInviteOpen(true)}>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Invite {singular}</span>
          </Button>
        }
      />

      {!secretKeyConfigured && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800">
          <span className="font-semibold">Configuration required for invitations:</span>{" "}
          Add <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">SUPABASE_SECRET_KEY</code>{" "}
          to <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">.env.local</code>{" "}
          (server-side only) and restart the server before inviting new {plural.toLowerCase()}.
          Existing records can still be viewed and updated.
        </div>
      )}

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              aria-label={`Search ${plural.toLowerCase()} by name or email`}
              placeholder="Search by name or email..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="flex items-center gap-2">
            <Label htmlFor={`${role}-status-filter`} className="sr-only">
              Filter by status
            </Label>
            <Select
              id={`${role}-status-filter`}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-40"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </Select>
          </div>
        </div>

        {loading ? (
          <LoadingState label={`Loading ${plural.toLowerCase()}...`} />
        ) : error ? (
          <ErrorState message={error} onRetry={loadUsers} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Icon}
            title={`No ${plural.toLowerCase()} found`}
            description={
              search || statusFilter !== "all"
                ? "Try adjusting your search or status filter."
                : `Invite your first ${singular.toLowerCase()} to get started.`
            }
            action={
              !search && statusFilter === "all" ? (
                <Button size="sm" onClick={() => setInviteOpen(true)}>
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Invite {singular}</span>
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Name</th>
                    <th className="px-5 py-3">Email</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Created</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((user) => (
                    <tr key={user.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        {user.full_name}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">{user.email}</td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={user.status} />
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 tabular-nums">
                        {formatDate(user.created_at)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openDetails(user)}
                            aria-label={`View ${user.full_name}`}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span className="hidden xl:inline">View</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditTarget(user);
                              setEditName(user.full_name);
                              setEditErrors({});
                            }}
                            aria-label={`Edit ${user.full_name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span className="hidden xl:inline">Edit</span>
                          </Button>
                          {user.status === "active" ? (
                            <Button
                              variant="dangerOutline"
                              size="sm"
                              onClick={() => setStatusTarget(user)}
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Suspend</span>
                            </Button>
                          ) : (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setStatusTarget(user)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              <span>Activate</span>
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

      {/* Invite Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => {
          setInviteOpen(false);
          setInviteErrors({});
        }}
        title={`Invite ${singular}`}
        description={`Sends a Supabase Auth invitation email and creates a ${role} profile.`}
      >
        <form onSubmit={handleInviteSubmit} className="space-y-4" noValidate>
          <div>
            <Label htmlFor={`invite-${role}-name`} required>
              Full name
            </Label>
            <Input
              id={`invite-${role}-name`}
              placeholder={`e.g., ${isStudent ? "Priya Sharma" : "Dr. Anil Kumar"}`}
              value={inviteForm.fullName}
              onChange={(e) =>
                setInviteForm((prev) => ({ ...prev, fullName: e.target.value }))
              }
              error={Boolean(inviteErrors.fullName)}
              className="mt-1.5"
            />
            <FieldError message={inviteErrors.fullName} />
          </div>

          <div>
            <Label htmlFor={`invite-${role}-email`} required>
              Email address
            </Label>
            <Input
              id={`invite-${role}-email`}
              type="email"
              placeholder={`${role}@institution.edu`}
              value={inviteForm.email}
              onChange={(e) =>
                setInviteForm((prev) => ({ ...prev, email: e.target.value }))
              }
              error={Boolean(inviteErrors.email)}
              className="mt-1.5"
            />
            <FieldError message={inviteErrors.email} />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              variant="secondary"
              onClick={() => setInviteOpen(false)}
              disabled={inviting}
            >
              Cancel
            </Button>
            <Button type="submit" loading={inviting}>
              <UserPlus className="h-4 w-4" />
              <span>Send Invitation</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit ${singular}`}
        description={editTarget?.email}
      >
        <form onSubmit={handleEditSubmit} className="space-y-4" noValidate>
          <div>
            <Label htmlFor={`edit-${role}-name`} required>
              Full name
            </Label>
            <Input
              id={`edit-${role}-name`}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              error={Boolean(editErrors.fullName)}
              className="mt-1.5"
            />
            <FieldError message={editErrors.fullName} />
          </div>

          <p className="text-xs text-slate-500">
            Email and account role cannot be changed through this form.
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              variant="secondary"
              onClick={() => setEditTarget(null)}
              disabled={savingEdit}
            >
              Cancel
            </Button>
            <Button type="submit" loading={savingEdit}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={`${singular} Details`}
        description={detailTarget?.email}
        maxWidth="max-w-xl"
      >
        {detailLoading ? (
          <LoadingState label="Loading profile details..." />
        ) : detailError ? (
          <ErrorState
            message={detailError}
            onRetry={() => openDetails(detailTarget)}
          />
        ) : detailData ? (
          <div className="space-y-5">
            <dl className="grid grid-cols-1 gap-4 rounded-lg border border-slate-100 bg-slate-50/60 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">Full Name</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {detailData.full_name}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Status</dt>
                <dd className="mt-1">
                  <StatusBadge status={detailData.status} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Email</dt>
                <dd className="mt-0.5 text-slate-700">{detailData.email}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Joined</dt>
                <dd className="mt-0.5 text-slate-700 tabular-nums">
                  {formatDate(detailData.created_at)}
                </dd>
              </div>
            </dl>

            <div>
              <h3 className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-slate-900">
                <BookOpen className="h-4 w-4 text-slate-400" />
                <span>{isStudent ? "Course Enrollments" : "Assigned Courses"}</span>
              </h3>
              {(isStudent
                ? detailData.enrollments
                : detailData.assignments
              )?.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                  {isStudent
                    ? "Not enrolled in any courses yet."
                    : "Not assigned to any courses yet."}
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {(isStudent
                    ? detailData.enrollments
                    : detailData.assignments
                  )?.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">
                          {entry.course?.title || "Untitled course"}
                        </p>
                        <p className="text-xs text-slate-500">
                          {entry.course?.course_code} ·{" "}
                          {formatDate(entry.enrolled_at || entry.created_at)}
                        </p>
                      </div>
                      <StatusBadge
                        status={isStudent ? entry.status : entry.course?.status}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Status Confirmation */}
      <ConfirmDialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleConfirmStatus}
        loading={updatingStatus}
        title={
          statusTarget?.status === "active"
            ? `Suspend ${singular}?`
            : `Activate ${singular}?`
        }
        description={
          statusTarget?.status === "active"
            ? `${statusTarget?.full_name} will be prevented from accessing protected platform features until reactivated. Their historical records will be preserved.`
            : `${statusTarget?.full_name} will regain active account status.`
        }
        confirmLabel={
          statusTarget?.status === "active" ? "Suspend Account" : "Activate Account"
        }
        confirmVariant={statusTarget?.status === "active" ? "danger" : "primary"}
      />
    </div>
  );
}
