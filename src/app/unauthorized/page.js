import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { siteConfig } from "@/config/site";

const REASON_MESSAGES = {
  suspended: {
    title: "Account Suspended",
    body: "Your account has been suspended and cannot access protected platform features. Contact an administrator for assistance.",
  },
  no_profile: {
    title: "Profile Not Provisioned",
    body: "Your sign-in succeeded, but no platform role profile is assigned to this account yet. Complete the first-admin bootstrap procedure or contact an administrator.",
  },
  forbidden: {
    title: "Access Restricted",
    body: "You do not have permission to access this area with your current account role.",
  },
  student_pending: {
    title: "Student Portal Coming Soon",
    body: "The Student dashboard and online assessment interface will be introduced in Phase 3.",
  },
};

export const metadata = {
  title: `Unauthorized | ${siteConfig.shortName}`,
};

export default async function UnauthorizedPage({ searchParams }) {
  const params = await searchParams;
  const reason = params?.reason || "forbidden";
  const content = REASON_MESSAGES[reason] || REASON_MESSAGES.forbidden;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-16">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-semibold text-slate-900">{content.title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{content.body}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <SignOutButton />
          <Link
            href="/"
            className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
