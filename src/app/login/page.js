import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getCurrentUserWithProfile, getDashboardPathForRole } from "@/lib/auth";
import { siteConfig } from "@/config/site";
import { LoginForm } from "@/components/auth/login-form";

export const metadata = {
  title: `Sign In | ${siteConfig.shortName}`,
};

export default async function LoginPage() {
  const { user, profile } = await getCurrentUserWithProfile();

  if (
    user &&
    profile?.status === "active" &&
    (profile.role === "admin" ||
      profile.role === "instructor" ||
      profile.role === "student")
  ) {
    redirect(getDashboardPathForRole(profile.role));
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              Platform Sign In
            </h1>
            <p className="text-xs text-slate-500">
              Admin, Instructor &amp; Student Portal
            </p>
          </div>
        </div>

        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>

        <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
          Public registration is disabled. Accounts are provisioned by platform
          administrators only.
        </div>
      </div>

      <Link
        href="/"
        className="mt-5 text-xs font-medium text-slate-500 hover:text-slate-800"
      >
        ← Back to platform overview
      </Link>
    </main>
  );
}
