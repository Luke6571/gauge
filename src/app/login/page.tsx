import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

async function LoginWithError({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <LoginForm initialError={error} />;
}

export default function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<LoginForm />}>
      <LoginWithError searchParams={searchParams} />
    </Suspense>
  );
}
