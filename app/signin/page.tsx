import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInGate } from "@/components/sign-in-gate";
import { getSessionUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to the Sunbird plugin registry with GitHub.",
};

interface PageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function SignInPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const error = (params.error ?? "").slice(0, 40);
  const requested = params.next ?? "";
  const next = requested.startsWith("/") && !requested.startsWith("//") ? requested : "/dashboard";

  const user = await getSessionUser();
  if (user) redirect(next);

  return (
    <SignInGate
      next={next}
      error={error || undefined}
      title="Sign in"
      description="GitHub is used to identify you and to verify repositories you submit."
    />
  );
}
