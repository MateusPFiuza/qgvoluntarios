import { requireAdminPage } from "@/lib/server/guard";
import { loadPraiseAdminData } from "@/lib/server/praise-admin";
import { QgShell } from "@/components/AppShell";
import { PraiseAdminConsole } from "@/components/qg/PraiseAdminConsole";

export const dynamic = "force-dynamic";

/** Área do ADM de elogios e pins. Só totais agregados chegam ao navegador (seção 8). */
export default async function QgElogiosPage() {
  await requireAdminPage("adm");
  return (
    <QgShell title="Elogios e pins">
      <PraiseAdminConsole initial={await loadPraiseAdminData()} />
    </QgShell>
  );
}
