"use client";

import { cn } from "@/utils/cn";

export function Label({ children, htmlFor, required = false, className }) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn("block text-sm font-medium text-slate-700", className)}
    >
      {children}
      {required && <span className="ml-0.5 text-rose-500">*</span>}
    </label>
  );
}

export function Input({ className, error = false, ...props }) {
  return (
    <input
      className={cn(
        "block h-9 w-full rounded-lg border bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-0 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500",
        error
          ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200"
          : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-100",
        className
      )}
      {...props}
    />
  );
}

export function Textarea({ className, error = false, rows = 3, ...props }) {
  return (
    <textarea
      rows={rows}
      className={cn(
        "block w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-0 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500",
        error
          ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200"
          : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-100",
        className
      )}
      {...props}
    />
  );
}

export function Select({ className, error = false, children, ...props }) {
  return (
    <select
      className={cn(
        "block h-9 w-full rounded-lg border bg-white px-3 text-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-0 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500",
        error
          ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200"
          : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-100",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function FieldError({ message }) {
  if (!message) return null;
  return (
    <p className="mt-1 text-xs text-rose-600" role="alert">
      {message}
    </p>
  );
}
