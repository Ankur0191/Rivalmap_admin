import type { Metadata } from "next";
import { requireSuperAdmin } from "@/lib/auth/require-super-admin";
import { getIntelligenceInjectionOptions } from "@/lib/data/intelligence-injection";
import { IntelligenceInjectionConsole } from "./inject-client";

export const metadata: Metadata = { title: "Intelligence Injection" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function IntelligenceInjectionPage({ searchParams }: { searchParams: SearchParams }) {
  await requireSuperAdmin();
  const params = await searchParams;
  const options = await getIntelligenceInjectionOptions(first(params.organization));
  return <IntelligenceInjectionConsole options={options} />;
}
