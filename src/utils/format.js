export function formatDate(value) {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(new Date(value));
  } catch {
    return "—";
  }
}

export function formatDateTime(value) {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return "—";
  }
}

export function getInitials(name, fallback = "AD") {
  if (!name || typeof name !== "string") return fallback;
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  if (parts.length === 0) return fallback;
  return parts.map((p) => p[0].toUpperCase()).join("");
}

/**
 * Ensures post-login redirect targets only safe relative internal paths allowed for the role.
 */
export function getSafeRedirectPath(value, role = null) {
  const fallback =
    role === "instructor"
      ? "/instructor/dashboard"
      : role === "student"
        ? "/student/dashboard"
        : "/admin/dashboard";
  if (!value || typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (role === "admin" && value.startsWith("/admin")) return value;
  if (role === "instructor" && value.startsWith("/instructor")) return value;
  if (role === "student" && value.startsWith("/student")) return value;
  if (
    !role &&
    (value.startsWith("/admin") ||
      value.startsWith("/instructor") ||
      value.startsWith("/student"))
  ) {
    return value;
  }
  return fallback;
}

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value >= 10 || index === 0 ? Math.round(value) : value.toFixed(1)} ${units[index]}`;
}

export function sanitizeSearchQuery(value) {
  if (!value || typeof value !== "string") return "";
  // Strip PostgREST filter syntax characters so .or() ilike queries stay safe
  return value.replace(/[%_,()]/g, "").trim().slice(0, 100);
}

export function humanizeAction(action) {
  if (!action || typeof action !== "string") return "Action";
  return action
    .replace(/[._-]/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}
