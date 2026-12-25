import { CheckCircle2, Shield, XCircle } from "lucide-react";
import { requireAdminPage } from "@/lib/auth";
import { hasAdminSecretKey } from "@/lib/supabase/admin";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/states";
import { formatDate } from "@/utils/format";

function ConfigRow({ label, configured, hint }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5">
      <div>
        <p className="text-sm font-medium text-slate-900">{label}</p>
        <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
      </div>
      {configured ? (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Configured
        </span>
      ) : (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          Missing
        </span>
      )}
    </div>
  );
}

export const metadata = {
  title: "Settings | Admin",
};

export default async function SettingsPage() {
  const { profile } = await requireAdminPage();

  const checks = [
    {
      label: "NEXT_PUBLIC_SUPABASE_URL",
      configured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
      hint: "Supabase project API endpoint.",
    },
    {
      label: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      configured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
      hint: "Public client key protected by PostgreSQL Row Level Security.",
    },
    {
      label: "SUPABASE_SECRET_KEY (Server-only)",
      configured: hasAdminSecretKey(),
      hint: "Required for server-side Auth Admin API student and instructor invitations.",
    },
    {
      label: "NEXT_PUBLIC_SITE_URL",
      configured: Boolean(process.env.NEXT_PUBLIC_SITE_URL),
      hint: "Base URL used for invitation redirect links (falls back to request origin).",
    },
  ];

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Administrator profile information and server environment readiness."
        breadcrumbs={[
          { label: "Admin", href: "/admin/dashboard" },
          { label: "Settings" },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Admin Account</CardTitle>
              <CardDescription>
                Authenticated administrator profile details.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <dl className="space-y-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Full Name</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {profile.full_name}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Email</dt>
                <dd className="mt-0.5 text-slate-700">{profile.email}</dd>
              </div>
              <div className="flex flex-wrap gap-6">
                <div>
                  <dt className="text-xs text-slate-500">Role</dt>
                  <dd className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                    <Shield className="h-3 w-3" aria-hidden="true" />
                    Admin
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Status</dt>
                  <dd className="mt-1">
                    <StatusBadge status={profile.status} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Member Since</dt>
                  <dd className="mt-1 text-slate-700 tabular-nums">
                    {formatDate(profile.created_at)}
                  </dd>
                </div>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Environment Readiness</CardTitle>
              <CardDescription>
                Boolean status only — secret values are never displayed.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 py-1">
            {checks.map((item) => (
              <ConfigRow key={item.label} {...item} />
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
