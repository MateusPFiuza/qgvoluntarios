import { config } from "@/lib/config";
import { getNow } from "./clock";
import { countReciprocalPairs, listActiveVolunteersWithDiet, listPinAwards, listPraiseTotals, listPraiseWindows, listTeams } from "./repo";
import { suggestWindowName } from "@/lib/rules/praise";
import { formatHM, weekdayName } from "@/lib/rules/time";

/**
 * Dados da área do ADM de elogios e pins. Só totais agregados: nada aqui
 * identifica quem enviou um elogio (seção 8). Usado pela página e pela
 * rota que a tela consulta a cada 15 s.
 */
export async function loadPraiseAdminData() {
  const [windows, totals, volunteers, teams, awards, now] = await Promise.all([
    listPraiseWindows(),
    listPraiseTotals(),
    listActiveVolunteersWithDiet(),
    listTeams(),
    listPinAwards(),
    getNow(),
  ]);
  const open = windows.find((w) => w.is_open) ?? null;
  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  return {
    windows: windows.map((w) => ({ id: w.id, name: w.name, isOpen: w.is_open, openedAt: w.opened_at })),
    totals,
    people: volunteers.map((v) => ({ id: v.id, name: v.full_name, team: v.team_id ? teamName.get(v.team_id) ?? null : null })),
    awards: awards.map((a) => ({ id: a.id, volunteerId: a.volunteer_id, trait: a.trait, awardedAt: a.awarded_at, deliveredAt: a.delivered_at })),
    stock: config.pinStockPerTrait(),
    reciprocal: open ? await countReciprocalPairs(open.id) : null,
    suggestedName: suggestWindowName(weekdayName(now), formatHM(now)),
  };
}

export type PraiseAdminData = Awaited<ReturnType<typeof loadPraiseAdminData>>;
