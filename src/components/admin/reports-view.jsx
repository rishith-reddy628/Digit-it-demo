"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3, BookOpen, GraduationCap, Search, Users } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/ui/states";
import { formatDateTime, humanizeAction } from "@/utils/format";

function BreakdownCard({ icon: Icon, title, rows }) {
  return (
    <Card>
      <CardContent>
        <div className="mb-3 flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        </div>
        <dl className="space-y-2 text-sm">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between">
              <dt className="text-slate-500">{row.label}</dt>
              <dd className="font-semibold text-slate-900 tabular-nums">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

export function ReportsView() {
  const [data, setData] = useState(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [reloadTick, setReloadTick] = useState(0);
  const loadReports = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  const fetchReports = useCallback(async () => {
    const params = new URLSearchParams({ status: statusFilter });
    if (search) params.set("search", search);

    const response = await fetch(`/api/admin/reports?${params.toString()}`, {
      cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok || !result?.ok) {
      throw new Error(result?.error || "Failed to load reports.");
    }
    return result.data;
  }, [search, statusFilter]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === search) return;
    const timer = setTimeout(() => {
      setSearch(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, searchInput]);

  useEffect(() => {
    let active = true;
    fetchReports()
      .then((reportData) => {
        if (!active) return;
        setData(reportData);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Unable to load reports.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchReports, reloadTick]);

  const maxEnrollment = Math.max(
    1,
    ...(data?.topCourses || []).map((c) => c.activeEnrollments || 0)
  );

  return (
    <div>
      <PageHeader
        title="Administrative Reports"
        description="Live database-driven summaries of users, courses, enrollments, and audit activity."
        breadcrumbs={[
          { label: "Admin", href: "/admin/dashboard" },
          { label: "Reports" },
        ]}
      />

      {loading && !data ? (
        <Card>
          <LoadingState label="Generating reports..." />
        </Card>
      ) : error ? (
        <Card>
          <ErrorState message={error} onRetry={loadReports} />
        </Card>
      ) : data ? (
        <div className="space-y-6">
          {/* Status breakdowns */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <BreakdownCard
              icon={GraduationCap}
              title="Students by Status"
              rows={[
                { label: "Total Students", value: data.studentSummary.total },
                { label: "Active", value: data.studentSummary.active },
                { label: "Suspended", value: data.studentSummary.suspended },
              ]}
            />
            <BreakdownCard
              icon={Users}
              title="Instructors by Status"
              rows={[
                {
                  label: "Total Instructors",
                  value: data.instructorSummary.total,
                },
                { label: "Active", value: data.instructorSummary.active },
                {
                  label: "Suspended",
                  value: data.instructorSummary.suspended,
                },
              ]}
            />
            <BreakdownCard
              icon={BookOpen}
              title="Courses by Status"
              rows={[
                { label: "Total Courses", value: data.courseSummary.total },
                { label: "Active", value: data.courseSummary.active },
                { label: "Draft", value: data.courseSummary.draft },
                { label: "Archived", value: data.courseSummary.archived },
              ]}
            />
          </div>

          {/* Top Courses */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Courses with Highest Enrollment</CardTitle>
                <CardDescription>
                  Ranked by current active student enrollments.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {data.topCourses.length === 0 ? (
                <EmptyState
                  icon={BarChart3}
                  title="No course enrollment data yet"
                  description="Create courses and enroll students to view enrollment rankings."
                />
              ) : (
                <div className="space-y-4">
                  {data.topCourses.map((course) => {
                    const pct = Math.round(
                      (course.activeEnrollments / maxEnrollment) * 100
                    );
                    return (
                      <div key={course.id}>
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                          <div className="min-w-0 truncate">
                            <span className="font-mono text-xs font-semibold text-indigo-700">
                              {course.course_code}
                            </span>{" "}
                            <span className="font-medium text-slate-900">
                              {course.title}
                            </span>
                          </div>
                          <span className="shrink-0 text-xs font-semibold text-slate-700 tabular-nums">
                            {course.activeEnrollments} active
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-indigo-600 transition-all"
                            style={{ width: `${course.activeEnrollments === 0 ? 0 : Math.max(4, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Course-wise enrollment breakdown */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Course-wise Enrollment Report</CardTitle>
                <CardDescription>
                  Filter and search course enrollment counts.
                </CardDescription>
              </div>
            </CardHeader>
            <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-sm">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  aria-label="Filter courses in report"
                  placeholder="Search course code or title..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="pl-9"
                />
              </div>
              <div>
                <Label htmlFor="report-status-filter" className="sr-only">
                  Filter by course status
                </Label>
                <Select
                  id="report-status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full sm:w-40"
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </Select>
              </div>
            </div>

            {data.courseEnrollments.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No matching courses"
                description="Adjust your search or status filter to see courses."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Course Code</th>
                      <th className="px-5 py-3">Title</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Active</th>
                      <th className="px-5 py-3 text-right">Withdrawn</th>
                      <th className="px-5 py-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.courseEnrollments.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3 font-mono text-xs font-semibold text-indigo-700">
                          {row.course_code}
                        </td>
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {row.title}
                        </td>
                        <td className="px-5 py-3">
                          <StatusBadge status={row.status} />
                        </td>
                        <td className="px-5 py-3 text-right font-medium text-slate-900 tabular-nums">
                          {row.activeEnrollments}
                        </td>
                        <td className="px-5 py-3 text-right text-slate-500 tabular-nums">
                          {row.withdrawnEnrollments}
                        </td>
                        <td className="px-5 py-3 text-right text-slate-700 tabular-nums">
                          {row.totalEnrollments}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Recent audit logs */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recent Administrative Activity</CardTitle>
                <CardDescription>
                  Append-only audit trail (latest 25 events).
                </CardDescription>
              </div>
            </CardHeader>
            {data.recentActivity.length === 0 ? (
              <EmptyState
                icon={BarChart3}
                title="No activity recorded yet"
                description="Administrative actions will appear here automatically."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Action</th>
                      <th className="px-5 py-3">Actor</th>
                      <th className="px-5 py-3">Entity</th>
                      <th className="px-5 py-3">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentActivity.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {humanizeAction(log.action)}
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          {log.actor?.full_name || log.actor?.email || "System"}
                        </td>
                        <td className="px-5 py-3 text-xs uppercase tracking-wide text-slate-500">
                          {log.entity_type}
                        </td>
                        <td className="px-5 py-3 text-slate-500 tabular-nums">
                          {formatDateTime(log.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}
