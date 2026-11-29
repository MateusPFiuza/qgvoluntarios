"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { TRAIT_INFO, TRAITS, type Trait } from "@/lib/rules/praise";
import { normalizeForSearch } from "@/lib/rules/name-search";
import { loadDirectory, type DirectoryEntry } from "./VolunteerPicker";
import { ExplainerModal } from "./ExplainerModal";
import { TraitIcon } from "./TraitIcon";

const TRAIT_SHORT: Record<Trait, string> = { feliz: "alegria de servir", facilitador: "resolve, é proativo", por_inteiro: "dá o seu melhor" };

type Person = { id: string; name: string; team: string | null; traits: Trait[] };

const seenKey = (windowId: string) => `qg26:elogios-explicado:${windowId}`;

export function PraiseArea({
  selfId,
  myTeamId,
  windowId,
  windowName,
  windowOpen,
  initial,
  videoUrl,
}: {
  selfId: string;
  myTeamId: string | null;
  windowId: string | null;
  windowName: string | null;
  windowOpen: boolean;
  initial: Person[];
  videoUrl: string | null;
}) {
  // null: fechado; "obrigatorio": 1ª visita da janela; "livre": aberto por "Como funciona?".
  const [video, setVideo] = useState<null | "obrigatorio" | "livre">(null);
  const [sent, setSent] = useState<Record<string, Trait[]>>(() => Object.fromEntries(initial.map((p) => [p.id, p.traits])));
  const [all, setAll] = useState<DirectoryEntry[] | null>(null);
  const [query, setQuery] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cardError, setCardError] = useState<{ id: string; msg: string } | null>(null);
  const [pending, setPending] = useState<Record<string, boolean>>({});
  // Chave do último elogio aceso + contador para reiniciar a animação a cada toque.
  const [burst, setBurst] = useState<{ key: string; n: number } | null>(null);
  const praisedCount = Object.values(sent).filter((t) => t.length > 0).length;

  useEffect(() => {
    if (!windowOpen || !windowId) return;
    let seen = false;
    try {
      seen = window.localStorage.getItem(seenKey(windowId)) === "1";
    } catch {}
    if (!seen) setVideo("obrigatorio");
  }, [windowOpen, windowId]);

  const closeVideo = () => {
    if (video === "obrigatorio" && windowId) {
      try {
        window.localStorage.setItem(seenKey(windowId), "1");
      } catch {}
    }
    setVideo(null);
  };

  useEffect(() => {
    if (!windowOpen) return;
    loadDirectory()
      .then(setAll)
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Falha de conexão."));
  }, [windowOpen]);

  const q = normalizeForSearch(query);
  const people = useMemo(() => {
    if (!all) return [];
    const list = all.filter((v) => v.id !== selfId && (!q || normalizeForSearch(v.searchName || v.fullName).includes(q)));
    // Quem trabalha junto vem primeiro: é quem o voluntário mais elogia.
    const mine = myTeamId ? list.filter((v) => v.teamId === myTeamId) : [];
    const rest = myTeamId ? list.filter((v) => v.teamId !== myTeamId) : list;
    return [...mine, ...rest].map((v, i) => ({ ...v, firstOther: Boolean(myTeamId) && mine.length > 0 && i === mine.length }));
  }, [all, q, selfId, myTeamId]);
  const myTeamCount = myTeamId && people.length ? people.filter((v) => v.teamId === myTeamId).length : 0;

  const toggle = async (personId: string, trait: Trait) => {
    const key = `${personId}:${trait}`;
    if (pending[key]) return;
    const on = !(sent[personId] ?? []).includes(trait);
    const apply = (state: boolean) =>
      setSent((s) => {
        const list = (s[personId] ?? []).filter((t) => t !== trait);
        return { ...s, [personId]: state ? [...list, trait] : list };
      });
    apply(on);
    if (on) setBurst((b) => ({ key, n: (b?.n ?? 0) + 1 }));
    setPending((p) => ({ ...p, [key]: true }));
    try {
      const res = await fetch("/api/praise", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ receiverId: personId, trait, on }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Não foi possível gravar.");
      setCardError((e) => (e?.id === personId ? null : e));
    } catch (e) {
      apply(!on);
      setCardError({ id: personId, msg: e instanceof Error ? e.message : "Falha de conexão. O elogio não foi gravado." });
    } finally {
      setPending((p) => ({ ...p, [key]: false }));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {video && <ExplainerModal videoUrl={videoUrl} skippable={video === "livre"} onClose={closeVideo} />}

      <div className="flex items-start justify-between gap-3 rounded-xl border border-nave-bezel p-4 text-sm">
        <p>
          Elogio anônimo: <strong>ninguém da organização vê quem elogiou pelo app.</strong>
        </p>
        <button type="button" onClick={() => setVideo("livre")} className="tap-target -my-3 shrink-0 rounded-lg px-2 text-nave-gold underline underline-offset-4">
          Como funciona?
        </button>
      </div>

      {!windowOpen ? (
        <p className="painel p-4 text-lg">Janela fechada. O QG avisa quando abrir a próxima.</p>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-medium text-nave-success">
              <span className="ponto-vivo" aria-hidden="true" />
              Janela aberta: {windowName}
            </p>
            <p className="shrink-0 rounded-full border border-nave-gold px-3 py-1 text-sm text-nave-gold" aria-live="polite">
              <span key={praisedCount} className="anim-pop inline-block font-mono font-semibold">{praisedCount}</span> {praisedCount === 1 ? "elogiado" : "elogiados"}
            </p>
          </div>
          <div className="sticky top-0 z-10 -mx-1 bg-nave-bg px-1 py-2">
            <label htmlFor="busca-elogio" className="sr-only">
              Buscar voluntário
            </label>
            <input
              id="busca-elogio"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar pelo nome"
              autoComplete="off"
              className="campo h-12 text-lg"
            />
          </div>
          <ul className="grid grid-cols-3 gap-2 text-center text-xs text-nave-text-secondary" aria-label="O que significa cada elogio">
            {TRAITS.map((t) => (
              <li key={t} className="rounded-lg border border-nave-bezel px-2 py-2">
                <span className="block font-semibold text-nave-text">{TRAIT_INFO[t].label}</span>
                {TRAIT_SHORT[t]}
              </li>
            ))}
          </ul>
          <p className="text-sm text-nave-text-secondary">Toque no ícone para enviar. Toque de novo para retirar.</p>

          {loadError ? (
            <p role="alert" className="rounded border-2 border-nave-danger p-3 text-nave-danger">
              Erro: {loadError}
            </p>
          ) : !all ? (
            <p className="text-sm text-nave-text-secondary">Carregando lista…</p>
          ) : people.length === 0 ? (
            <p className="text-nave-text-secondary">Ninguém com esse nome.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {people.map((p, idx) => {
                const mine = sent[p.id] ?? [];
                return (
                  <Fragment key={p.id}>
                  {idx === 0 && myTeamCount > 0 && <li className="label-mono pt-1">Sua equipe</li>}
                  {p.firstOther && <li className="label-mono pt-3">Outras equipes</li>}
                  <li
                    style={{ ["--i" as string]: Math.min(idx, 8) }}
                    className={`anim-entrada rounded-xl border px-4 py-4 transition-colors ${mine.length ? "border-nave-gold-dim bg-nave-gold/5" : "border-nave-bezel"}`}
                  >
                    <p className="text-base font-semibold text-nave-text">{p.fullName}</p>
                    <p className="mb-3 text-sm text-nave-text-secondary">{p.teamName ?? "Sem equipe"}</p>
                    <div className="grid grid-cols-3 gap-3">
                      {TRAITS.map((t) => {
                        const on = mine.includes(t);
                        const burstHere = on && burst?.key === `${p.id}:${t}`;
                        return (
                          <button
                            key={t}
                            type="button"
                            aria-pressed={on}
                            aria-label={`${TRAIT_INFO[t].label} para ${p.fullName}: ${on ? "enviado" : "não enviado"}`}
                            onClick={() => toggle(p.id, t)}
                            className={`anim-toque relative flex min-h-[80px] flex-col items-center justify-center gap-2 rounded-lg border-2 px-2 py-3 text-xs ${
                              on ? "border-nave-gold bg-nave-gold text-nave-bg shadow-[0_0_0_2px_rgba(232,184,90,0.35)]" : "border-nave-gold-dim text-nave-text"
                            }`}
                          >
                            <span key={burstHere ? burst!.n : 0} className={burstHere ? "anim-pop inline-block" : "inline-block"}>
                              <TraitIcon trait={t} size={24} />
                            </span>
                            {burstHere && <Sparks key={`s${burst!.n}`} />}
                            <span className="text-sm font-semibold leading-tight">{TRAIT_INFO[t].label}</span>
                          </button>
                        );
                      })}
                    </div>
                    {cardError?.id === p.id && (
                      <p role="alert" className="mt-2 rounded border-2 border-nave-danger p-2 text-sm text-nave-danger">
                        Erro: {cardError.msg}
                      </p>
                    )}
                  </li>
                  </Fragment>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/** Pequena explosão de faíscas douradas ao acender um elogio. */
const SPARK_DIRS = [
  [0, -30],
  [26, -16],
  [26, 16],
  [0, 30],
  [-26, 16],
  [-26, -16],
];
function Sparks() {
  return (
    <span aria-hidden="true">
      {SPARK_DIRS.map(([dx, dy], i) => (
        <span key={i} className="faisca" style={{ ["--dx" as string]: `${dx}px`, ["--dy" as string]: `${dy}px` }} />
      ))}
    </span>
  );
}
