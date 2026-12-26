export const siteConfig = {
  name: "Student Learning and Performance Analytics Platform",
  shortName: "EduAnalytics",
  description:
    "A scalable Next.js, Node.js, and Supabase platform for academic administration, course delivery, assessments, and performance analytics.",
  status: "Phase 4 — Full Platform & AI Intelligence Active",
};

export const adminNavItems = [
  { href: "/admin/dashboard", label: "Dashboard", icon: "LayoutDashboard" },
  { href: "/admin/students", label: "Students", icon: "GraduationCap" },
  { href: "/admin/instructors", label: "Instructors", icon: "Users" },
  { href: "/admin/courses", label: "Courses", icon: "BookOpen" },
  { href: "/admin/enrollments", label: "Enrollments", icon: "ClipboardList" },
  { href: "/admin/reports", label: "Reports", icon: "BarChart3" },
  { href: "/admin/settings", label: "Settings", icon: "Settings" },
];

export const instructorNavItems = [
  { href: "/instructor/dashboard", label: "Dashboard", icon: "LayoutDashboard" },
  { href: "/instructor/courses", label: "My Courses", icon: "BookOpen" },
  { href: "/instructor/materials", label: "Materials", icon: "FolderOpen" },
  { href: "/instructor/questions", label: "Question Bank", icon: "HelpCircle" },
  { href: "/instructor/ai-questions", label: "AI Generator", icon: "Sparkles" },
  { href: "/instructor/assessments", label: "Assessments", icon: "FileCheck2" },
  { href: "/instructor/students", label: "Students", icon: "GraduationCap" },
  { href: "/instructor/analytics", label: "Analytics", icon: "BarChart3" },
  { href: "/instructor/profile", label: "Profile", icon: "UserCircle" },
];

export const studentNavItems = [
  { href: "/student/dashboard", label: "Dashboard", icon: "LayoutDashboard" },
  { href: "/student/courses", label: "My Courses", icon: "BookOpen" },
  { href: "/student/materials", label: "Materials", icon: "FolderOpen" },
  { href: "/student/assessments", label: "Assessments", icon: "FileCheck2" },
  { href: "/student/results", label: "My Results", icon: "Award" },
  { href: "/student/recommendations", label: "Recommendations", icon: "Lightbulb" },
  { href: "/student/profile", label: "Profile", icon: "UserCircle" },
];
