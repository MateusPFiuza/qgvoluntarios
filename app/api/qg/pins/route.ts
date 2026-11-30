import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/server/guard";
import { getRecordTime } from "@/lib/server/clock";
import { config } from "@/lib/config";
import { pinsLeftToAward, TRAIT_INFO, TRAITS } from "@/lib/rules/praise";
import { awardPin, listPinAwards, updatePinAward, writeAudit } from "@/lib/server/repo";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("award"), volunteerId: z.string().uuid(), trait: z.enum(TRAITS), deliverNow: z.boolean().optional() }),
  z.object({ action: z.enum(["deliver", "undeliver", "remove"]), awardId: z.string().uuid() }),
]);

export async function POST(request: Request) {
  const guard = await requireAdminApi(request, "adm");
  if (guard.error) return guard.error;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const at = await getRecordTime();

  if (parsed.data.action === "award") {
    const { volunteerId, trait, deliverNow } = parsed.data;
    // Não promete pin que não existe: estoque menos os já concedidos.
    if (pinsLeftToAward(config.pinStockPerTrait(), await listPinAwards(), trait) <= 0) {
      return NextResponse.json({ error: `Acabaram os pins ${TRAIT_INFO[trait].label}. Nada foi gravado.` }, { status: 409 });
    }
    const r = await awardPin({ volunteerId, trait, adminId: guard.admin.sub, at });
    if (!r.ok) return NextResponse.json({ error: "Esta pessoa já tem este pin." }, { status: 409 });
    await writeAudit({ actorId: guard.admin.sub, action: "pin.award", entity: "pin_awards", entityId: null, details: { trait, volunteer_id: volunteerId } });
    if (deliverNow) {
      const award = (await listPinAwards()).find((a) => a.volunteer_id === volunteerId && a.trait === trait);
      if (award && (await updatePinAward(award.id, "deliver", at))) {
        await writeAudit({ actorId: guard.admin.sub, action: "pin.deliver", entity: "pin_awards", entityId: award.id });
      }
    }
    return NextResponse.json({ ok: true });
  }
  const ok = await updatePinAward(parsed.data.awardId, parsed.data.action, at);
  if (!ok) return NextResponse.json({ error: "Este pin não existe mais. Outro ADM pode ter removido. A lista foi atualizada." }, { status: 404 });
  await writeAudit({ actorId: guard.admin.sub, action: `pin.${parsed.data.action}`, entity: "pin_awards", entityId: parsed.data.awardId });
  return NextResponse.json({ ok: true });
}
