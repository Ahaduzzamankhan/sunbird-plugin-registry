import type { Metadata } from "next";
import { MaintainerOnly } from "@/components/maintainer-only";
import { getSessionUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Maintainers only",
};

export default async function UnauthorizedPage() {
  const user = await getSessionUser();
  return <MaintainerOnly user={user} />;
}
