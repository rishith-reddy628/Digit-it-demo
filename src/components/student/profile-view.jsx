"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, LogOut, UserCircle } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/utils/format";

export function StudentProfileView({ initialProfile }) {
  const router = useRouter();
  const toast = useToast();

  const [profile, setProfile] = useState(initialProfile);
  const [fullName, setFullName] = useState(initialProfile?.full_name || "");
  const [nameError, setNameError] = useState("");
  const [savingName, setSavingName] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [pwErrors, setPwErrors] = useState({});
  const [savingPw, setSavingPw] = useState(false);

  async function handleSaveProfile(event) {
    event.preventDefault();
    setNameError("");
    if (fullName.trim().length < 2) {
      setNameError("Full name must be at least 2 characters.");
      return;
    }

    setSavingName(true);
    try {
      const response = await fetch("/api/student/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: fullName.trim() }),
      });
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        toast.error(result?.error || "Failed to update profile.");
        return;
      }
      setProfile(result.data);
      setFullName(result.data.full_name);
      toast.success("Profile updated.");
      router.refresh();
    } catch {
      toast.error("Network error while updating profile.");
    } finally {
      setSavingName(false);
    }
  }

  async function handleChangePassword(event) {
    event.preventDefault();
    setPwErrors({});
    const errs = {};
    if (!passwordForm.currentPassword)
      errs.currentPassword = "Current password is required.";
    if (passwordForm.newPassword.length < 8)
      errs.newPassword = "New password must be at least 8 characters.";
    if (passwordForm.newPassword !== passwordForm.confirmPassword)
      errs.confirmPassword = "Passwords do not match.";
    if (Object.keys(errs).length > 0) {
      setPwErrors(errs);
      return;
    }

    setSavingPw(true);
    try {
      const response = await fetch("/api/student/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        toast.error(result?.error || "Failed to change password.");
        return;
      }
      setPasswordForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
      toast.success("Password updated successfully.");
    } catch {
      toast.error("Network error while updating password.");
    } finally {
      setSavingPw(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div>
      <PageHeader
        title="My Profile"
        description="Manage your personal information and account password."
        breadcrumbs={[
          { label: "Student", href: "/student/dashboard" },
          { label: "Profile" },
        ]}
        actions={
          <Button variant="secondary" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <UserCircle className="h-4 w-4 text-slate-500" />
              <div>
                <CardTitle>Personal Details</CardTitle>
                <CardDescription>
                  Role and account status are controlled by Admin only.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4" noValidate>
              <div>
                <Label htmlFor="stu-prof-name" required>
                  Full name
                </Label>
                <Input
                  id="stu-prof-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  error={Boolean(nameError)}
                  className="mt-1.5"
                />
                <FieldError message={nameError} />
              </div>

              <div>
                <Label htmlFor="stu-prof-email">Registered email</Label>
                <Input
                  id="stu-prof-email"
                  value={profile?.email || ""}
                  disabled
                  className="mt-1.5"
                />
              </div>

              <div className="flex flex-wrap gap-6 pt-1 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Role</p>
                  <p className="mt-1 font-medium capitalize text-slate-900">
                    {profile?.role}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Status</p>
                  <div className="mt-1">
                    <StatusBadge status={profile?.status} />
                  </div>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Joined</p>
                  <p className="mt-1 text-slate-700 tabular-nums">
                    {formatDate(profile?.created_at)}
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <Button type="submit" loading={savingName}>
                  Save Profile
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-slate-500" />
              <div>
                <CardTitle>Change Password</CardTitle>
                <CardDescription>
                  Verified securely through Supabase Auth.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleChangePassword}
              className="space-y-4"
              noValidate
            >
              <div>
                <Label htmlFor="stu-pw-current" required>
                  Current password
                </Label>
                <Input
                  id="stu-pw-current"
                  type="password"
                  autoComplete="current-password"
                  value={passwordForm.currentPassword}
                  onChange={(e) =>
                    setPasswordForm((p) => ({
                      ...p,
                      currentPassword: e.target.value,
                    }))
                  }
                  error={Boolean(pwErrors.currentPassword)}
                  className="mt-1.5"
                />
                <FieldError message={pwErrors.currentPassword} />
              </div>

              <div>
                <Label htmlFor="stu-pw-new" required>
                  New password
                </Label>
                <Input
                  id="stu-pw-new"
                  type="password"
                  autoComplete="new-password"
                  value={passwordForm.newPassword}
                  onChange={(e) =>
                    setPasswordForm((p) => ({
                      ...p,
                      newPassword: e.target.value,
                    }))
                  }
                  error={Boolean(pwErrors.newPassword)}
                  className="mt-1.5"
                />
                <FieldError message={pwErrors.newPassword} />
              </div>

              <div>
                <Label htmlFor="stu-pw-confirm" required>
                  Confirm new password
                </Label>
                <Input
                  id="stu-pw-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={passwordForm.confirmPassword}
                  onChange={(e) =>
                    setPasswordForm((p) => ({
                      ...p,
                      confirmPassword: e.target.value,
                    }))
                  }
                  error={Boolean(pwErrors.confirmPassword)}
                  className="mt-1.5"
                />
                <FieldError message={pwErrors.confirmPassword} />
              </div>

              <div className="pt-2">
                <Button type="submit" loading={savingPw}>
                  Update Password
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
