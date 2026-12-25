import { notFound, redirect } from "next/navigation";
import { requireStudentPage } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { getAttemptSession } from "@/services/student-service";
import { AttemptExamView } from "@/components/student/attempt-exam-view";

export const metadata = {
  title: "Assessment Attempt | Student",
};

export default async function AttemptExamPage({ params }) {
  const { supabase, user } = await requireStudentPage();
  const { attemptId } = await params;

  const parsedId = uuidSchema.safeParse(attemptId);
  if (!parsedId.success) notFound();

  let session;
  try {
    session = await getAttemptSession(supabase, user.id, parsedId.data);
  } catch (err) {
    if (err instanceof AppError && err.status === 403) {
      redirect("/unauthorized?reason=forbidden");
    }
    if (err instanceof AppError && err.status === 404) notFound();
    throw err;
  }

  if (session.finalized) {
    redirect(`/student/results/${parsedId.data}`);
  }

  return (
    <AttemptExamView
      initialAttempt={session.attempt}
      initialQuestions={session.questions}
      serverNow={session.serverNow}
    />
  );
}
