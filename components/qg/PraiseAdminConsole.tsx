"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { competitionRanks, pinsLeftToAward, ranking, TRAIT_INFO, TRAITS, type PraiseTotal, type Trait } from "@/lib/rules/praise";
import { normalizeForSearch } from "@/lib/rules/name-search";
import { formatHM, weekdayName } from "@/lib/rules/time";
import { PinIcon } from "@/components/PinIcon";
import { TraitIcon } from "@/components/TraitIcon";
import { VolunteerPicker, type PickedVolunteer } from "@/components/VolunteerPicker";
import type { PraiseAdminData } from "@/lib/server/praise-admin";
import { ApiError, asApiError, buzz, DoneOverlay, ErrorBox, postJson, Sheet, SheetButtons, type Done } from "./console-kit";

export type AdminPerson = { id: string; name: string; team: string | null };
export type AdminAward = { id: string; volunteerId: string; trait: Trait; awardedAt: string; deliveredAt: string | null };
export type AdminWindow = { id: string; name: string; isOpen: boolean; openedAt: string | null };


type SheetState =
  | { kind: "close" }
  | { kind: "award"; person: AdminPerson; trait: Trait; count: number }
  | { kind: "other" }
  | { kind: "remove"; award: AdminAward };

const LOW_STOCK = 5;
const PAGE = 10;
const REFRESH_MS = 15_000;
const when = (iso: string) => `${weekdayName(iso).replace(/-feira$/i, "").slice(0, 3).toLowerCase()} ${formatHM(iso)}`;

/**
 * Área do ADM de elogios e pins. O ADM olha quem foi mais elogiado em cada
 * característica e decide quem ganha o pin, direto da linha do ranking.
 * A entrega é um passo separado, quando a pessoa passa no QG.
 */
export function PraiseAdminConsole({ initial }: { initial: PraiseAdminData }) {
  const [data, setData] = useState<PraiseAdminData>(initial);
  const { windows, totals, people, awards, stock, reciprocal, suggestedName } = data;
  const [done, setDone] = useState<Done | null>(null);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ where: string; e: ApiError } | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [deliverTab, setDeliverTab] = useState<"pendentes" | "entregues">("pendentes");

  const open = windows.find((w) => w.isOpen) ?? null;
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const pending = awards.filter((a) => !a.deliveredAt);
  const left = Object.fromEntries(TRAITS.map((t) => [t, pinsLeftToAward(stock, awards, t)])) as Record<Trait, number>;
  const totalLeft = TRAITS.reduce((s, t) => s + left[t], 0);
  const lowStock = TRAITS.some((t) => left[t] <= LOW_STOCK);
  const openTotal = open ? totals.filter((t) => t.window_id === open.id).reduce((s, t) => s + t.total, 0) : 0;

  // Busca dados novos pela API (como o balcão de rádios). router.refresh()
  // recriaria a tela e apagaria a aba escolhida e a confirmação na tela.
  const [offline, setOffline] = useState(false);
  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/qg/praise/admin", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setData(await res.json());
      setUpdatedAt(new Date());
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);
  useEffect(() => setUpdatedAt(new Date()), []);
  useEffect(() => {
    if (sheet || busy) return;
    const t = setInterval(() => !document.hidden && reload(), REFRESH_MS);
    return () => clearInterval(t);
  }, [reload, sheet, busy]);

  /** Executa uma ação; só limpa o formulário e mostra a tela verde se gravou. */
  const act = useCallback(
    async (where: string, body: unknown, url: string, ok: Done) => {
      if (busy) return false;
      setBusy(where);
      setError(null);
      try {
        await postJson(url, body);
        buzz(true);
        setSheet(null);
        setDone(ok);
        reload();
        return true;
      } catch (e) {
        buzz(false);
        setError({ where, e: asApiError(e) });
        if (asApiError(e).status === 404 || asApiError(e).status === 409) reload();
        return false;
      } finally {
        setBusy(null);
      }
    },
    [busy, reload],
  );

  const errorAt = (where: string) => (error?.where === where ? error.e : null);
  const closeSheet = () => {
    setSheet(null);
    setError(null);
  };
  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="flex flex-col gap-4">
      {done && <DoneOverlay done={done} onClose={() => setDone(null)} />}

      <p className="-mt-3 text-xs text-nave-text-secondary" aria-live="off">
        {offline ? (
          <span className="text-nave-warn">Sem internet. Mostrando os dados das {updatedAt ? formatHM(updatedAt) : "--:--"}.</span>
        ) : updatedAt ? (
          `Atualizado às ${formatHM(updatedAt)} · atualiza sozinho`
        ) : (
          " "
        )}
      </p>

      {/* Resumo */}
      <div className="grid grid-cols-3 gap-2" aria-label="Resumo">
        <SummaryTile
          onClick={() => goTo("janela")}
          value={open ? String(openTotal) : "–"}
          label={open ? "elogios na janela" : "janela fechada"}
          tone={open ? "border-nave-success text-nave-success" : "border-nave-bezel text-nave-text-secondary"}
        />
        <SummaryTile
          onClick={() => {
            setDeliverTab("pendentes");
            goTo("entrega");
          }}
          value={String(pending.length)}
          label="pins a entregar"
          tone={pending.length ? "border-nave-orange text-nave-orange" : "border-nave-gold-dim text-nave-text"}
        />
        <SummaryTile
          onClick={() => goTo("entrega")}
          value={String(totalLeft)}
          label={lowStock ? "pins livres · acabando" : "pins livres"}
          tone={lowStock ? "border-nave-danger text-nave-danger" : "border-nave-gold-dim text-nave-text"}
        />
      </div>

      <WindowCard
        open={open}
        openTotal={openTotal}
        suggestedName={suggestedName}
        busy={busy === "abrir"}
        error={errorAt("abrir")}
        onOpen={(name) => act("abrir", { action: "open", name }, "/api/qg/praise/window", { title: "Elogios abertos", detail: `Janela "${name}". Os voluntários já podem elogiar.` })}
        onAskClose={() => setSheet({ kind: "close" })}
      />

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
        <Ranking
          windows={windows}
          totals={totals}
          byId={byId}
          awards={awards}
          left={left}
          reciprocal={reciprocal}
          defaultWindowId={null}
          onGive={(person, trait, count) => setSheet({ kind: "award", person, trait, count })}
        />

        <Delivery
          tab={deliverTab}
          setTab={setDeliverTab}
          awards={awards}
          byId={byId}
          left={left}
          stock={stock}
          busy={busy}
          errorAt={errorAt}
          onDeliver={(a) => {
            const p = byId.get(a.volunteerId);
            act(`entregar:${a.id}`, { action: "deliver", awardId: a.id }, "/api/qg/pins", {
              title: "Pin entregue",
              detail: `${TRAIT_INFO[a.trait].label} · ${TRAIT_INFO[a.trait].pin} para ${p?.name ?? "?"}`,
              icon: <PinIcon trait={a.trait} size={110} />,
            });
          }}
          onUndo={(a) =>
            act(`desfazer:${a.id}`, { action: "undeliver", awardId: a.id }, "/api/qg/pins", {
              title: "Entrega desfeita",
              detail: `${byId.get(a.volunteerId)?.name ?? "?"} voltou para "A entregar".`,
              warn: true,
            })
          }
          onAskRemove={(a) => setSheet({ kind: "remove", award: a })}
          onOther={() => setSheet({ kind: "other" })}
        />
      </div>

      {/* Folhas de confirmação */}
      {sheet?.kind === "close" && open && (
        <Sheet title={`Fechar a janela "${open.name}"?`} onClose={closeSheet} danger>
          <p className="text-nave-text-secondary">Os voluntários não poderão mais elogiar até alguém abrir outra janela. Os elogios recebidos ficam guardados.</p>
          <ErrorBox error={errorAt("fechar")} />
          <SheetButtons
            danger
            confirmLabel="Fechar elogios"
            busy={busy === "fechar"}
            onCancel={closeSheet}
            onConfirm={() => act("fechar", { action: "close", windowId: open.id }, "/api/qg/praise/window", { title: "Elogios fechados", detail: `Janela "${open.name}" encerrada com ${openTotal} elogios.`, warn: true })}
          />
        </Sheet>
      )}

      {sheet?.kind === "award" && (
        <AwardSheet
          person={sheet.person}
          fixedTrait={sheet.trait}
          count={sheet.count}
          left={left}
          awards={awards}
          busy={busy === "dar"}
          error={errorAt("dar")}
          onClose={closeSheet}
          onConfirm={(person, trait, deliverNow) => giveAct(person, trait, deliverNow)}
        />
      )}

      {sheet?.kind === "other" && (
        <AwardSheet
          person={null}
          fixedTrait={null}
          count={null}
          left={left}
          awards={awards}
          busy={busy === "dar"}
          error={errorAt("dar")}
          onClose={closeSheet}
          onConfirm={(person, trait, deliverNow) => giveAct(person, trait, deliverNow)}
        />
      )}

      {sheet?.kind === "remove" && (
        <Sheet title="Remover este pin?" onClose={closeSheet} danger>
          <div className="flex items-center gap-3">
            <PinIcon trait={sheet.award.trait} size={56} />
            <p className="text-lg">
              {byId.get(sheet.award.volunteerId)?.name ?? "?"}
              <span className="block text-sm text-nave-text-secondary">
                {TRAIT_INFO[sheet.award.trait].label} · ainda não entregue
              </span>
            </p>
          </div>
          <p className="text-nave-text-secondary">O pin volta para o estoque e a pessoa deixa de aparecer em &quot;A entregar&quot;.</p>
          <ErrorBox error={errorAt("remover")} />
          <SheetButtons
            danger
            confirmLabel="Remover pin"
            busy={busy === "remover"}
            onCancel={closeSheet}
            onConfirm={() =>
              act("remover", { action: "remove", awardId: sheet.award.id }, "/api/qg/pins", {
                title: "Pin removido",
                detail: `${byId.get(sheet.award.volunteerId)?.name ?? "?"} · ${TRAIT_INFO[sheet.award.trait].label}. Voltou para o estoque.`,
                warn: true,
              })
            }
          />
        </Sheet>
      )}
    </div>
  );

  function giveAct(person: { id: string; name: string }, trait: Trait, deliverNow: boolean) {
    return act("dar", { action: "award", volunteerId: person.id, trait, deliverNow }, "/api/qg/pins", {
      title: deliverNow ? "Pin entregue" : "Pin reservado",
      detail: `${TRAIT_INFO[trait].label} · ${TRAIT_INFO[trait].pin} para ${person.name}${deliverNow ? "" : ". Entregue quando a pessoa passar no QG."}`,
      icon: <PinIcon trait={trait} size={110} />,
    });
  }
}

function SummaryTile({ value, label, tone, onClick }: { value: string; label: string; tone: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`anim-toque flex flex-col items-center rounded-xl border px-2 py-2 ${tone}`}>
      <span key={value} className="anim-pop inline-block font-mono text-2xl font-semibold leading-none">
        {value}
      </span>
      <span className="mt-1 text-center text-xs leading-tight">{label}</span>
    </button>
  );
}

function WindowCard({
  open,
  openTotal,
  suggestedName,
  busy,
  error,
  onOpen,
  onAskClose,
}: {
  open: AdminWindow | null;
  openTotal: number;
  suggestedName: string;
  busy: boolean;
  error: ApiError | null;
  onOpen: (name: string) => Promise<boolean>;
  onAskClose: () => void;
}) {
  const [name, setName] = useState(suggestedName);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setName(suggestedName);
  }, [suggestedName, editing]);

  if (open) {
    return (
      <section id="janela" className="anim-entrada flex scroll-mt-4 flex-col gap-3 rounded-xl border-2 border-nave-success p-4" aria-label="Janela de elogios">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-medium text-nave-success">
              <span className="ponto-vivo" aria-hidden="true" />
              Elogios abertos
            </p>
            <p className="mt-1 text-lg font-semibold">{open.name}</p>
            <p className="text-sm text-nave-text-secondary">
              {open.openedAt ? `Desde ${when(open.openedAt)} · ` : ""}
              <span className="font-mono">{openTotal}</span> elogios
            </p>
          </div>
        </div>
        <button onClick={onAskClose} className="min-h-[52px] rounded-xl border-2 border-nave-danger text-base font-semibold text-nave-danger">
          Fechar elogios
        </button>
      </section>
    );
  }

  const valid = name.trim().length >= 2;
  return (
    <section id="janela" className="painel flex scroll-mt-4 flex-col gap-3 p-4" aria-label="Janela de elogios">
      <p className="text-nave-text-secondary">Elogios fechados para os voluntários.</p>
      {editing ? (
        <label className="flex flex-col gap-1">
          <span className="text-sm">Nome da janela</span>
          <input value={name} onChange={(e) => setName(e.target.value)} className="campo" autoFocus maxLength={60} />
        </label>
      ) : (
        <p>
          Nome: <strong>{name}</strong>{" "}
          <button onClick={() => setEditing(true)} className="tap-target -my-3 rounded-lg px-2 text-sm text-nave-gold underline underline-offset-4">
            mudar
          </button>
        </p>
      )}
      <ErrorBox error={error} />
      <button
        disabled={!valid || busy}
        onClick={async () => {
          if (await onOpen(name.trim())) setEditing(false);
        }}
        className="min-h-[60px] rounded-xl bg-nave-gold text-lg font-bold text-nave-bg disabled:bg-nave-bezel disabled:text-nave-text-secondary"
      >
        {busy ? "Gravando…" : "Abrir elogios"}
      </button>
    </section>
  );
}

function Ranking({
  windows,
  totals,
  byId,
  awards,
  left,
  reciprocal,
  defaultWindowId,
  onGive,
}: {
  windows: AdminWindow[];
  totals: PraiseTotal[];
  byId: Map<string, AdminPerson>;
  awards: AdminAward[];
  left: Record<Trait, number>;
  reciprocal: number | null;
  defaultWindowId: string | null;
  onGive: (person: AdminPerson, trait: Trait, count: number) => void;
}) {
  const [trait, setTrait] = useState<Trait>("feliz");
  const [windowId, setWindowId] = useState<string | null>(defaultWindowId);
  const [team, setTeam] = useState<string>("");
  const [shown, setShown] = useState(PAGE);

  const teams = useMemo(() => [...new Set([...byId.values()].map((p) => p.team).filter((t): t is string => Boolean(t)))].sort(), [byId]);
  const receiverIds = useMemo(() => (team ? new Set([...byId.values()].filter((p) => p.team === team).map((p) => p.id)) : null), [team, byId]);
  const rows = useMemo(() => ranking(totals, { windowId, trait, receiverIds }), [totals, windowId, trait, receiverIds]);
  const ranks = competitionRanks(rows.map((r) => r.byTrait[trait]));
  const awardOf = (id: string) => awards.find((a) => a.volunteerId === id && a.trait === trait);

  useEffect(() => setShown(PAGE), [trait, windowId, team]);

  return (
    <section className="painel flex flex-col gap-3 p-4" aria-labelledby="ranking-titulo">
      <div>
        <h2 id="ranking-titulo" className="text-base font-semibold">
          Mais elogiados
        </h2>
        <p className="text-xs text-nave-text-secondary">Só totais. Ninguém vê quem enviou.</p>
      </div>

      <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Característica">
        {TRAITS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={trait === t}
            onClick={() => setTrait(t)}
            className={`anim-toque flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl border-2 px-1 text-sm font-semibold ${
              trait === t ? "border-nave-gold bg-nave-gold text-nave-bg" : "border-nave-gold-dim text-nave-text"
            }`}
          >
            <TraitIcon trait={t} size={22} />
            {TRAIT_INFO[t].label}
          </button>
        ))}
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Período">
        {[{ id: null as string | null, name: "Evento todo", isOpen: false, openedAt: null as string | null }, ...windows].map((w) => (
          <button
            key={w.id ?? "todas"}
            type="button"
            aria-pressed={windowId === w.id}
            onClick={() => setWindowId(w.id)}
            className={`min-h-[40px] shrink-0 rounded-full border px-3 text-sm ${
              windowId === w.id ? "border-nave-gold bg-nave-gold text-nave-bg" : "border-nave-gold-dim text-nave-text"
            }`}
          >
            {w.name}
            {/* Nomes repetidos ganham o horário de abertura para não confundir. */}
            {"openedAt" in w && w.openedAt && windows.filter((x) => x.name === w.name).length > 1 && <span className="ml-1 font-mono text-xs">{when(w.openedAt)}</span>}
            {w.isOpen && <span className="ml-1" aria-label="aberta">●</span>}
          </button>
        ))}
      </div>

      <label className="flex items-center gap-2 text-sm">
        <span className="shrink-0 text-nave-text-secondary">Equipe</span>
        <select value={team} onChange={(e) => setTeam(e.target.value)} className="campo">
          <option value="">Todas</option>
          {teams.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-nave-bezel p-3 text-nave-text-secondary">
          Ninguém recebeu elogio {TRAIT_INFO[trait].label} {windowId ? "nesta janela" : "ainda"}.
        </p>
      ) : (
        <ol className="flex flex-col divide-y divide-nave-bezel">
          {rows.slice(0, shown).map((r, i) => {
            const p = byId.get(r.receiverId) ?? { id: r.receiverId, name: "?", team: null };
            const award = awardOf(r.receiverId);
            const n = r.byTrait[trait];
            return (
              <li key={`${trait}:${r.receiverId}`} style={{ ["--i" as string]: Math.min(i, 8) }} className="anim-entrada flex items-center gap-3 py-2.5">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 font-mono text-sm ${
                    ranks[i] <= 3 ? "border-nave-gold text-nave-gold" : "border-nave-bezel text-nave-text-secondary"
                  }`}
                  aria-label={`${ranks[i]}º lugar`}
                >
                  {ranks[i]}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base">{p.name}</span>
                  <span className="block truncate text-xs text-nave-text-secondary">{p.team ?? "Sem equipe"}</span>
                </span>
                <span className="w-10 shrink-0 text-center">
                  <span className="block font-mono text-2xl font-semibold leading-none text-nave-gold">{n}</span>
                  <span className="sr-only">elogios {TRAIT_INFO[trait].label}</span>
                </span>
                {award ? (
                  <span
                    className={`flex min-h-[44px] w-[92px] shrink-0 items-center justify-center gap-1 rounded-xl border text-xs ${
                      award.deliveredAt ? "border-nave-success text-nave-success" : "border-nave-orange text-nave-orange"
                    }`}
                  >
                    <PinIcon trait={trait} size={20} />
                    {award.deliveredAt ? "Entregue" : "A entregar"}
                  </span>
                ) : (
                  <button
                    onClick={() => onGive(p, trait, n)}
                    disabled={left[trait] <= 0}
                    aria-label={`Dar pin ${TRAIT_INFO[trait].label} para ${p.name}`}
                    className="anim-toque flex min-h-[44px] w-[92px] shrink-0 items-center justify-center gap-1 rounded-xl border-2 border-nave-gold text-sm font-semibold text-nave-gold disabled:border-nave-bezel disabled:text-nave-text-secondary"
                  >
                    <PinIcon trait={trait} size={22} />
                    {left[trait] <= 0 ? "Esgotado" : "Dar pin"}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {rows.length > shown && (
        <button onClick={() => setShown((s) => s + PAGE * 2)} className="tap-target rounded-xl border border-nave-gold-dim text-sm">
          Ver mais ({rows.length - shown})
        </button>
      )}

      {reciprocal !== null && reciprocal > 0 && (
        <details className="text-sm text-nave-text-secondary">
          <summary className="tap-target flex cursor-pointer items-center">Mais detalhes</summary>
          <p>Na janela aberta, {reciprocal === 1 ? "1 dupla se elogiou" : `${reciprocal} duplas se elogiaram`} uma à outra. Só para informação.</p>
        </details>
      )}
    </section>
  );
}

function Delivery({
  tab,
  setTab,
  awards,
  byId,
  left,
  stock,
  busy,
  errorAt,
  onDeliver,
  onUndo,
  onAskRemove,
  onOther,
}: {
  tab: "pendentes" | "entregues";
  setTab: (t: "pendentes" | "entregues") => void;
  awards: AdminAward[];
  byId: Map<string, AdminPerson>;
  left: Record<Trait, number>;
  stock: number;
  busy: string | null;
  errorAt: (where: string) => ApiError | null;
  onDeliver: (a: AdminAward) => void;
  onUndo: (a: AdminAward) => void;
  onAskRemove: (a: AdminAward) => void;
  onOther: () => void;
}) {
  const [q, setQ] = useState("");
  const pending = awards.filter((a) => !a.deliveredAt);
  const delivered = awards.filter((a) => a.deliveredAt).sort((a, b) => b.deliveredAt!.localeCompare(a.deliveredAt!));
  const nq = normalizeForSearch(q);
  const list = (tab === "pendentes" ? pending : delivered).filter((a) => !nq || normalizeForSearch(byId.get(a.volunteerId)?.name ?? "").includes(nq));

  return (
    <section id="entrega" className="painel flex scroll-mt-4 flex-col gap-3 p-4" aria-labelledby="entrega-titulo">
      <h2 id="entrega-titulo" className="text-base font-semibold">
        Entrega de pins
      </h2>

      <ul className="grid grid-cols-3 gap-2 text-center" aria-label="Estoque">
        {TRAITS.map((t) => {
          const low = left[t] <= LOW_STOCK;
          const given = awards.filter((a) => a.trait === t && a.deliveredAt).length;
          return (
            <li key={t} className={`flex flex-col items-center gap-1 rounded-xl border p-2 ${low ? "border-nave-danger" : "border-nave-bezel"}`}>
              <PinIcon trait={t} size={36} />
              <span className="text-xs font-semibold">{TRAIT_INFO[t].label}</span>
              <span className={`font-mono text-lg leading-none ${low ? "text-nave-danger" : "text-nave-text"}`}>{left[t]}</span>
              <span className="text-[11px] leading-tight text-nave-text-secondary">
                {low ? "acabando · " : ""}livres de {stock}
                <br />
                {given} {given === 1 ? "entregue" : "entregues"}
              </span>
            </li>
          );
        })}
      </ul>

      <div className="grid grid-cols-2 gap-2" role="tablist">
        {(
          [
            ["pendentes", `A entregar (${pending.length})`],
            ["entregues", `Entregues (${delivered.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`min-h-[48px] rounded-xl border-2 text-sm font-semibold ${tab === k ? "border-nave-gold bg-nave-gold text-nave-bg" : "border-nave-gold-dim text-nave-text"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {(tab === "pendentes" ? pending : delivered).length > 5 && (
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Quem chegou? Buscar pelo nome" aria-label="Buscar pelo nome" className="campo" />
      )}

      <ul className="flex flex-col gap-2">
        {list.map((a) => {
          const p = byId.get(a.volunteerId);
          const err = errorAt(`entregar:${a.id}`) ?? errorAt(`desfazer:${a.id}`);
          return (
            <li key={a.id} className={`anim-entrada flex flex-col gap-2 rounded-xl border p-3 ${a.deliveredAt ? "border-nave-bezel" : "border-nave-orange/60"}`}>
              <div className="flex items-center gap-3">
                <span className="relative">
                  <PinIcon trait={a.trait} size={40} />
                  {a.deliveredAt && (
                    <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-nave-success text-xs text-nave-bg" aria-hidden="true">
                      ✓
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg">{p?.name ?? "?"}</span>
                  <span className="block truncate text-sm text-nave-text-secondary">
                    {TRAIT_INFO[a.trait].label}
                    {p?.team ? ` · ${p.team}` : ""}
                    {a.deliveredAt ? ` · entregue ${when(a.deliveredAt)}` : ""}
                  </span>
                </span>
                {a.deliveredAt && (
                  <button
                    onClick={() => onUndo(a)}
                    disabled={busy !== null}
                    className="tap-target shrink-0 rounded-lg px-2 text-sm text-nave-gold underline underline-offset-4 disabled:opacity-50"
                  >
                    {busy === `desfazer:${a.id}` ? "Gravando…" : "Desfazer"}
                  </button>
                )}
              </div>
              {/* Ações numa linha própria: o nome fica inteiro e "Entregar" ganha a largura toda. */}
              {!a.deliveredAt && (
                <div className="flex gap-2">
                  <button
                    onClick={() => onDeliver(a)}
                    disabled={busy !== null}
                    className="anim-toque min-h-[52px] flex-1 rounded-xl bg-nave-gold px-4 text-base font-semibold text-nave-bg disabled:bg-nave-bezel disabled:text-nave-text-secondary"
                  >
                    {busy === `entregar:${a.id}` ? "Gravando…" : `Entregar pin ${TRAIT_INFO[a.trait].label}`}
                  </button>
                  <button
                    onClick={() => onAskRemove(a)}
                    aria-label={`Remover pin de ${p?.name ?? "?"}`}
                    className="flex min-h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border border-nave-danger/50 text-nave-danger"
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                    </svg>
                  </button>
                </div>
              )}
              <ErrorBox error={err} />
            </li>
          );
        })}
        {list.length === 0 && (
          <li className="rounded-lg border border-nave-bezel p-3 text-nave-text-secondary">
            {q ? "Ninguém com esse nome." : tab === "pendentes" ? "Nenhum pin esperando entrega. Use \"Dar pin\" no ranking." : "Nenhum pin entregue ainda."}
          </li>
        )}
      </ul>

      <button onClick={onOther} className="tap-target self-start text-sm text-nave-gold underline underline-offset-4">
        Dar pin para alguém fora do ranking
      </button>
      <span className="selo-exemplo self-start">pins e desenhos provisórios</span>
    </section>
  );
}

function AwardSheet({
  person,
  fixedTrait,
  count,
  left,
  awards,
  busy,
  error,
  onClose,
  onConfirm,
}: {
  person: AdminPerson | null;
  fixedTrait: Trait | null;
  count: number | null;
  left: Record<Trait, number>;
  awards: AdminAward[];
  busy: boolean;
  error: ApiError | null;
  onClose: () => void;
  onConfirm: (person: { id: string; name: string }, trait: Trait, deliverNow: boolean) => void;
}) {
  const [who, setWho] = useState<{ id: string; name: string; team: string | null } | null>(person);
  const [trait, setTrait] = useState<Trait | null>(fixedTrait);
  const [deliverNow, setDeliverNow] = useState(false);
  const already = who && trait ? awards.some((a) => a.volunteerId === who.id && a.trait === trait) : false;
  const missing = !who ? "Escolha a pessoa" : !trait ? "Escolha o pin" : already ? "Esta pessoa já tem este pin" : left[trait] <= 0 ? "Acabou este pin" : null;

  return (
    <Sheet title={fixedTrait && person ? `Dar pin ${TRAIT_INFO[fixedTrait].label}?` : "Dar pin"} onClose={onClose}>
      {fixedTrait && person ? (
        <div className="flex items-center gap-4">
          <span className="anim-pop">
            <PinIcon trait={fixedTrait} size={72} />
          </span>
          <div className="min-w-0">
            <p className="text-xl">{person.name}</p>
            <p className="text-sm text-nave-text-secondary">
              {person.team ?? "Sem equipe"}
              {count !== null ? ` · ${count} elogios ${TRAIT_INFO[fixedTrait].label}` : ""}
            </p>
            <p className="text-sm text-nave-text-secondary">Pin: {TRAIT_INFO[fixedTrait].pin}</p>
          </div>
        </div>
      ) : (
        <>
          {who ? (
            <div className="painel flex items-center justify-between gap-3 p-3">
              <span className="min-w-0">
                <span className="block truncate text-lg">{who.name}</span>
                <span className="block text-sm text-nave-text-secondary">{who.team ?? "Sem equipe"}</span>
              </span>
              <button onClick={() => setWho(null)} className="tap-target shrink-0 rounded-lg border border-nave-gold-dim px-3 text-sm">
                Trocar
              </button>
            </div>
          ) : (
            <VolunteerPicker label="Para quem" onPick={(p: PickedVolunteer) => setWho({ id: p.id, name: p.fullName, team: p.teamName })} maxHeight="12rem" />
          )}
          <div role="group" aria-label="Qual pin" className="grid grid-cols-3 gap-2">
            {TRAITS.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={trait === t}
                disabled={left[t] <= 0}
                onClick={() => setTrait(t)}
                className={`anim-toque flex min-h-[104px] flex-col items-center justify-center gap-1 rounded-xl border-2 px-1 disabled:opacity-40 ${
                  trait === t ? "border-nave-gold bg-nave-gold/15" : "border-nave-gold-dim"
                }`}
              >
                <span key={trait === t ? "on" : "off"} className={trait === t ? "anim-pop" : ""}>
                  <PinIcon trait={t} size={40} />
                </span>
                <span className="text-sm font-semibold">{TRAIT_INFO[t].label}</span>
                <span className="text-[11px] leading-tight text-nave-text-secondary">{left[t] <= 0 ? "esgotado" : TRAIT_INFO[t].pin}</span>
              </button>
            ))}
          </div>
        </>
      )}

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Entrega">
        <button
          type="button"
          aria-pressed={!deliverNow}
          onClick={() => setDeliverNow(false)}
          className={`min-h-[56px] rounded-xl border-2 px-2 text-sm font-semibold ${!deliverNow ? "border-nave-gold bg-nave-gold/15 text-nave-text" : "border-nave-gold-dim text-nave-text-secondary"}`}
        >
          Entregar depois
          <span className="block text-[11px] font-normal text-nave-text-secondary">vai para &quot;A entregar&quot;</span>
        </button>
        <button
          type="button"
          aria-pressed={deliverNow}
          onClick={() => setDeliverNow(true)}
          className={`min-h-[56px] rounded-xl border-2 px-2 text-sm font-semibold ${deliverNow ? "border-nave-gold bg-nave-gold/15 text-nave-text" : "border-nave-gold-dim text-nave-text-secondary"}`}
        >
          Já entreguei em mãos
          <span className="block text-[11px] font-normal text-nave-text-secondary">fica como entregue</span>
        </button>
      </div>

      {missing && !busy && (
        <p className="text-center text-sm text-nave-text-secondary" aria-live="polite">
          {missing}
        </p>
      )}
      <ErrorBox error={error} />
      <SheetButtons
        confirmLabel={deliverNow ? "Dar e entregar" : "Dar pin"}
        busy={busy}
        disabled={Boolean(missing)}
        onCancel={onClose}
        onConfirm={() => who && trait && onConfirm(who, trait, deliverNow)}
      />
    </Sheet>
  );
}
