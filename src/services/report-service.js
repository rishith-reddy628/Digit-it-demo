import { sanitizeSearchQuery } from "@/utils/format";

export async function getDashboardSummary(supabase) {
  const [
    totalStudentsRes,
    activeStudentsRes,
    totalInstructorsRes,
    activeInstructorsRes,
    totalCoursesRes,
    activeCoursesRes,
    activeEnrollmentsRes,
    recentStudentsRes,
    recentCoursesRes,
    recentLogsRes,
    allCoursesRes,
    allActiveEnrollmentsRes,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "student"),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "student")
      .eq("status", "active"),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "instructor"),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "instructor")
      .eq("status", "active"),
    supabase.from("courses").select("id", { count: "exact", head: true }),
    supabase
      .from("courses")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
    supabase
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
    supabase
      .from("profiles")
      .select("id, full_name, email, status, created_at")
      .eq("role", "student")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("courses")
      .select("id, course_code, title, status, created_at")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("audit_logs")
      .select(
        "id, action, entity_type, entity_id, metadata, created_at, actor:profiles!audit_logs_actor_id_fkey(id, full_name, email)"
      )
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("courses")
      .select("id, course_code, title, status")
      .order("created_at", { ascending: false }),
    supabase.from("enrollments").select("course_id").eq("status", "active"),
  ]);

  const countsByCourse = {};
  for (const row of allActiveEnrollmentsRes.data || []) {
    countsByCourse[row.course_id] = (countsByCourse[row.course_id] || 0) + 1;
  }

  const courseOverview = (allCoursesRes.data || [])
    .map((course) => ({
      ...course,
      activeEnrollments: countsByCourse[course.id] || 0,
    }))
    .sort((a, b) => b.activeEnrollments - a.activeEnrollments)
    .slice(0, 6);

  return {
    stats: {
      totalStudents: totalStudentsRes.count || 0,
      activeStudents: activeStudentsRes.count || 0,
      totalInstructors: totalInstructorsRes.count || 0,
      activeInstructors: activeInstructorsRes.count || 0,
      totalCourses: totalCoursesRes.count || 0,
      activeCourses: activeCoursesRes.count || 0,
      activeEnrollments: activeEnrollmentsRes.count || 0,
    },
    recentStudents: recentStudentsRes.data || [],
    recentCourses: recentCoursesRes.data || [],
    recentActivity: recentLogsRes.data || [],
    courseOverview,
  };
}

export async function getReportsData(
  supabase,
  { search = "", status = "all" } = {}
) {
  const [
    studentsRes,
    instructorsRes,
    coursesRes,
    enrollmentsRes,
    logsRes,
  ] = await Promise.all([
    supabase.from("profiles").select("status").eq("role", "student"),
    supabase.from("profiles").select("status").eq("role", "instructor"),
    supabase
      .from("courses")
      .select("id, course_code, title, status, created_at")
      .order("title", { ascending: true }),
    supabase.from("enrollments").select("course_id, status"),
    supabase
      .from("audit_logs")
      .select(
        "id, action, entity_type, entity_id, metadata, created_at, actor:profiles!audit_logs_actor_id_fkey(full_name, email)"
      )
      .order("created_at", { ascending: false })
      .limit(25),
  ]);

  const students = studentsRes.data || [];
  const instructors = instructorsRes.data || [];
  const courses = coursesRes.data || [];
  const enrollments = enrollmentsRes.data || [];

  const studentSummary = {
    total: students.length,
    active: students.filter((s) => s.status === "active").length,
    suspended: students.filter((s) => s.status === "suspended").length,
  };

  const instructorSummary = {
    total: instructors.length,
    active: instructors.filter((i) => i.status === "active").length,
    suspended: instructors.filter((i) => i.status === "suspended").length,
  };

  const courseSummary = {
    total: courses.length,
    active: courses.filter((c) => c.status === "active").length,
    draft: courses.filter((c) => c.status === "draft").length,
    archived: courses.filter((c) => c.status === "archived").length,
  };

  const enrollmentMap = {};
  for (const row of enrollments) {
    if (!enrollmentMap[row.course_id]) {
      enrollmentMap[row.course_id] = { active: 0, withdrawn: 0, total: 0 };
    }
    enrollmentMap[row.course_id].total += 1;
    if (row.status === "active") enrollmentMap[row.course_id].active += 1;
    if (row.status === "withdrawn") enrollmentMap[row.course_id].withdrawn += 1;
  }

  const cleanSearch = sanitizeSearchQuery(search).toLowerCase();

  const courseEnrollments = courses
    .filter((c) => {
      if (status && status !== "all" && c.status !== status) return false;
      if (cleanSearch) {
        return (
          c.course_code.toLowerCase().includes(cleanSearch) ||
          c.title.toLowerCase().includes(cleanSearch)
        );
      }
      return true;
    })
    .map((c) => ({
      ...c,
      activeEnrollments: enrollmentMap[c.id]?.active || 0,
      withdrawnEnrollments: enrollmentMap[c.id]?.withdrawn || 0,
      totalEnrollments: enrollmentMap[c.id]?.total || 0,
    }))
    .sort((a, b) => b.activeEnrollments - a.activeEnrollments);

  const topCourses = [...courses]
    .map((c) => ({
      ...c,
      activeEnrollments: enrollmentMap[c.id]?.active || 0,
    }))
    .sort((a, b) => b.activeEnrollments - a.activeEnrollments)
    .slice(0, 5);

  return {
    studentSummary,
    instructorSummary,
    courseSummary,
    courseEnrollments,
    topCourses,
    recentActivity: logsRes.data || [],
  };
}
