import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/server/guard";
import { loadPraiseAdminData } from "@/lib/server/praise-admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const guard = await requireAdminApi(request, "adm");
  if (guard.error) return guard.error;
  return NextResponse.json(await loadPraiseAdminData(), { headers: { "Cache-Control": "no-store" } });
}
