import { isAuthenticatedRequest } from "@/lib/auth";
import { PosApp } from "@/components/PosApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authenticated = await isAuthenticatedRequest();
  return <PosApp initialAuthenticated={authenticated} />;
}
