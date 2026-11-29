"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { VolunteerPicker, type PickedVolunteer } from "@/components/VolunteerPicker";
import { normalizeForSearch } from "@/lib/rules/name-search";
import { SignatureField, type SignatureFieldHandle } from "./SignatureField";

type RadioRow = {
  id: string;
  number: number;
  status: "ok" | "defeito" | "perdido";
  notes: string | null;
  available: boolean;
  open: { checkoutId: string; holderName: string; holderTeam: string | null; since: string; overdue: boolean; hasSignature: boolean } | null;
  lastReturn: { at: string; battery: string | null; condition: string | null } | null;
};

type VolunteerDocs = {
  id: string;
  fullName: string;
  teamName: string | null;
  cpfMasked: string;
  rgMasked: string;
  openRadios: number[];
  requireTypedDocs: boolean;
};

type Tab = "retirar" | "devolver" | "painel";
const BATTERY_LABEL = { carregado: "cheia", parcial: "pela metade", descarregado: "vazia" } as const;
type Done = { title: string; detail: string; warn?: boolean };

const hm = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const firstName = (name: string) => name.split(" ")[0];

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function postJson(url: string, body: unknown) {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new ApiError("Sem internet. Nada foi gravado. Tente de novo.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "Não foi possível concluir. Nada foi gravado.", res.status);
  return data;
}

/** Vibração curta para sucesso e dupla para erro: o operador olha para o voluntário, não para a tela. */
function buzz(ok: boolean) {
  try {
    navigator.vibrate?.(ok ? 60 : [80, 60, 80]);
  } catch {}
}

/**
 * Balcão de rádios do QG. Feito para fila: cada fluxo cabe numa tela,
 * números em grade (um toque), confirmação em tela cheia que fecha sozinha.
 */
export function RadioConsole() {
  const [tab, setTab] = useState<Tab>("retirar");
  const [radios, setRadios] = useState<RadioRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [isAdm, setIsAdm] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [receive, setReceive] = useState<{ radioId: string; n: number } | null>(null);

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/qg/radios", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(data.error ?? "Não foi possível carregar os rádios.", res.status);
      setRadios(data.radios);
      setIsAdm(data.isAdm);
      setLoadError(null);
      setLoaded(true);
    } catch (e) {
      setLoadError(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Sem internet. Mostrando a última lista carregada.");
    }
  }, []);

  useEffect(() => {
    reload();
    const t = setInterval(() => !document.hidden && reload(), 10_000);
    return () => clearInterval(t);
  }, [reload]);

  const counts = useMemo(
    () => ({
      livres: radios.filter((r) => r.available).length,
      fora: radios.filter((r) => r.open).length,
      parados: radios.filter((r) => !r.open && r.status !== "ok").length,
      atrasados: radios.filter((r) => r.open?.overdue).length,
    }),
    [radios],
  );

  const finish = (d: Done) => {
    buzz(true);
    setDone(d);
    reload();
  };

  const startReceive = (radioId: string) => {
    setReceive((r) => ({ radioId, n: (r?.n ?? 0) + 1 }));
    setTab("devolver");
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="flex flex-col gap-4 text-base">
      {done && <DoneOverlay done={done} onClose={() => setDone(null)} />}

      <Summary counts={counts} loaded={loaded} onPick={(t) => setTab(t)} />

      {loadError && (
        <p role="alert" className="rounded-lg border-2 border-nave-danger p-3 text-nave-danger">
          {loadError}{" "}
          {loadError.includes("expirada") && (
            <Link href="/qg/entrar" className="font-semibold underline">
              Entrar de novo
            </Link>
          )}
        </p>
      )}

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
        {/* No notebook (1024 px ou mais): lista de rádios à esquerda, balcão à direita. */}
        <section className="hidden lg:block" aria-label="Todos os rádios">
          <RadioPanel radios={radios} isAdm={isAdm} onChange={reload} onReceive={startReceive} />
        </section>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-2 lg:grid-cols-2" role="tablist" aria-label="O que fazer">
            <TabButton active={tab === "retirar"} onClick={() => setTab("retirar")} label="Retirar" hint={`${counts.livres} livres`} icon="out" />
            <TabButton active={tab === "devolver"} onClick={() => setTab("devolver")} label="Devolver" hint={`${counts.fora} fora`} icon="in" />
            <TabButton active={tab === "painel"} onClick={() => setTab("painel")} label="Todos" hint={`${radios.length} rádios`} icon="list" className="lg:hidden" />
          </div>

          {tab === "retirar" && <CheckoutFlow radios={radios} onDone={finish} />}
          {tab === "devolver" && <ReturnFlow key={receive?.n ?? 0} radios={radios} preselectRadioId={receive?.radioId ?? null} onDone={finish} />}
          {tab === "painel" && (
            <div className="lg:hidden">
              <RadioPanel radios={radios} isAdm={isAdm} onChange={reload} onReceive={startReceive} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Summary({
  counts,
  loaded,
  onPick,
}: {
  counts: { livres: number; fora: number; parados: number; atrasados: number };
  loaded: boolean;
  onPick: (t: Tab) => void;
}) {
  const item = (n: number, label: string, tone: string, t: Tab) => (
    <button type="button" onClick={() => onPick(t)} className={`anim-toque flex flex-col items-center rounded-xl border px-2 py-2 ${tone}`}>
      <span className="font-mono text-2xl font-semibold leading-none">{loaded ? n : "–"}</span>
      <span className="mt-1 text-xs">{label}</span>
    </button>
  );
  return (
    <div className="grid grid-cols-3 gap-2" aria-label="Resumo dos rádios">
      {item(counts.livres, "livres", "border-nave-success text-nave-success", "retirar")}
      {item(counts.fora, counts.atrasados ? `fora · ${counts.atrasados} atrasado${counts.atrasados > 1 ? "s" : ""}` : "fora", counts.atrasados ? "border-nave-danger text-nave-danger" : "border-nave-gold-dim text-nave-text", "devolver")}
      {item(counts.parados, "parados", counts.parados ? "border-nave-orange text-nave-orange" : "border-nave-bezel text-nave-text-secondary", "painel")}
    </div>
  );
}

const TAB_ICONS = {
  out: <path d="M12 19V5M6 11l6-6 6 6" />,
  in: <path d="M12 5v14M6 13l6 6 6-6" />,
  list: <path d="M4 7h16M4 12h16M4 17h16" />,
};

function TabButton({
  active,
  onClick,
  label,
  hint,
  icon,
  className = "",
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  hint: string;
  icon: keyof typeof TAB_ICONS;
  className?: string;
}) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`anim-toque flex min-h-[64px] flex-col items-center justify-center gap-0.5 rounded-xl border-2 ${className} ${
        active ? "border-nave-gold bg-nave-gold text-nave-bg" : "border-nave-gold-dim text-nave-text"
      }`}
    >
      <span className="flex items-center gap-1.5 text-base font-semibold">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          {TAB_ICONS[icon]}
        </svg>
        {label}
      </span>
      <span className={`text-xs ${active ? "text-nave-bg/80" : "text-nave-text-secondary"}`}>{hint}</span>
    </button>
  );
}

function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-base font-semibold">
        <span
          aria-hidden="true"
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 font-mono text-sm ${
            done ? "border-nave-success bg-nave-success text-nave-bg" : "border-nave-gold text-nave-gold"
          }`}
        >
          {done ? "✓" : n}
        </span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function ErrorBox({ error }: { error: ApiError | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="anim-entrada rounded-lg border-2 border-nave-danger p-3 text-base text-nave-danger">
      {error.message}{" "}
      {error.status === 401 && (
        <Link href="/qg/entrar" className="font-semibold underline">
          Entrar de novo
        </Link>
      )}
    </p>
  );
}

function CheckoutFlow({ radios, onDone }: { radios: RadioRow[]; onDone: (d: Done) => void }) {
  const [vol, setVol] = useState<VolunteerDocs | null>(null);
  const [loadingVol, setLoadingVol] = useState(false);
  const [radioId, setRadioId] = useState("");
  const [typedCpf, setTypedCpf] = useState("");
  const [signed, setSigned] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const sigRef = useRef<SignatureFieldHandle>(null);
  const available = radios.filter((r) => r.available).sort((a, b) => a.number - b.number);
  const radio = radios.find((r) => r.id === radioId);

  // Se outro operador entregou o rádio escolhido, desmarca.
  useEffect(() => {
    if (radioId && radios.length && !radios.find((r) => r.id === radioId)?.available) setRadioId("");
  }, [radios, radioId]);

  const pick = async (p: PickedVolunteer) => {
    setError(null);
    setLoadingVol(true);
    try {
      const res = await fetch(`/api/qg/radios/volunteer/${p.id}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(data.error ?? "Não foi possível carregar o voluntário.", res.status);
      setVol(data);
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError("Sem internet. Tente de novo.", 0));
    } finally {
      setLoadingVol(false);
    }
  };

  const missing = !vol
    ? "Escolha quem vai retirar"
    : !radioId
      ? "Toque no número do rádio"
      : vol.requireTypedDocs && typedCpf.length < 4
        ? "Peça os 4 últimos dígitos do CPF"
        : !signed
          ? "Falta a assinatura"
          : null;

  const confirm = async () => {
    if (missing || !vol || busy) return;
    if (sigRef.current?.isEmpty()) {
      setSigned(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await postJson("/api/qg/radios/checkout", {
        radioId,
        volunteerId: vol.id,
        signature: sigRef.current!.toDataURL(),
        ...(vol.requireTypedDocs ? { typedCpfLast4: typedCpf } : {}),
      });
      onDone({ title: `Rádio ${data.radioNumber} retirado`, detail: `Com ${vol.fullName}${vol.teamName ? ` (${vol.teamName})` : ""}` });
      setVol(null);
      setRadioId("");
      setTypedCpf("");
      setSigned(false);
      sigRef.current?.clear();
    } catch (e) {
      buzz(false);
      setError(e instanceof ApiError ? e : new ApiError("Erro. Nada foi gravado.", 0));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <Step n={1} title="Quem vai retirar" done={Boolean(vol)}>
        {!vol ? (
          loadingVol ? (
            <p className="text-nave-text-secondary">Carregando…</p>
          ) : (
            <VolunteerPicker label="Buscar pelo nome" onPick={pick} maxHeight="15rem" />
          )
        ) : (
          <div className="painel flex flex-col gap-1 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xl">{vol.fullName}</p>
                <p className="text-nave-text-secondary">{vol.teamName ?? "Sem equipe"}</p>
              </div>
              <button onClick={() => setVol(null)} className="tap-target shrink-0 rounded-lg border border-nave-gold-dim px-3 text-sm">
                Trocar
              </button>
            </div>
            <p className="mt-1 text-sm text-nave-text-secondary">Confira o documento:</p>
            <p className="font-mono">CPF {vol.cpfMasked}</p>
            <p className="font-mono">RG {vol.rgMasked}</p>
            {vol.openRadios.length > 0 && (
              <p className="mt-2 rounded-lg border-2 border-nave-warn p-2 text-nave-warn">
                Já está com o rádio {vol.openRadios.join(", ")}. Confirme se é para levar outro.
              </p>
            )}
            {vol.requireTypedDocs && (
              <label className="mt-2 flex flex-col gap-1">
                <span className="text-sm">4 últimos dígitos do CPF (o voluntário fala)</span>
                <input
                  inputMode="numeric"
                  maxLength={4}
                  value={typedCpf}
                  onChange={(e) => setTypedCpf(e.target.value.replace(/\D/g, ""))}
                  className="campo font-mono text-lg"
                />
              </label>
            )}
          </div>
        )}
      </Step>

      <Step n={2} title={radio ? `Rádio ${radio.number}` : "Qual rádio"} done={Boolean(radio)}>
        {available.length === 0 ? (
          <p className="rounded-lg border-2 border-nave-warn p-3 text-nave-warn">Nenhum rádio livre agora.</p>
        ) : (
          <NumberGrid
            items={available.map((r) => ({ id: r.id, number: r.number }))}
            selected={radioId}
            onSelect={(id) => setRadioId((cur) => (cur === id ? "" : id))}
            label="Rádios livres"
          />
        )}
      </Step>

      {/* scroll-mb: ao rolar até a assinatura, a barra fixa do botão não cobre o campo. */}
      <div className="scroll-mb-32">
        <Step n={3} title="Assinatura do voluntário" done={signed}>
          <SignatureField ref={sigRef} onChange={setSigned} />
        </Step>
      </div>

      <ErrorBox error={error} />

      <ConfirmButton busy={busy} disabled={Boolean(missing)} hint={missing} onClick={confirm}>
        {radio && vol ? `Entregar rádio ${radio.number} para ${firstName(vol.fullName)}` : "Confirmar retirada"}
      </ConfirmButton>
    </div>
  );
}

function ReturnFlow({ radios, preselectRadioId, onDone }: { radios: RadioRow[]; preselectRadioId: string | null; onDone: (d: Done) => void }) {
  const out = radios.filter((r) => r.open).sort((a, b) => a.number - b.number);
  const [radioId, setRadioId] = useState(preselectRadioId ?? "");
  const [battery, setBattery] = useState<"carregado" | "parcial" | "descarregado" | "">("");
  const [condition, setCondition] = useState<"ok" | "defeito">("ok");
  const [other, setOther] = useState<PickedVolunteer | null>(null);
  const [askOther, setAskOther] = useState(false);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const selected = out.find((r) => r.id === radioId);

  const q = normalizeForSearch(filter);
  const shown = q ? out.filter((r) => String(r.number).startsWith(filter.trim()) || normalizeForSearch(r.open!.holderName).includes(q)) : out;

  const missing = !selected ? "Toque no número do rádio" : !battery ? "Toque na bateria" : null;

  const reset = () => {
    setRadioId("");
    setBattery("");
    setCondition("ok");
    setOther(null);
    setAskOther(false);
    setFilter("");
  };

  const submit = async () => {
    if (missing || !selected || busy) return;
    setBusy(true);
    setError(null);
    try {
      await postJson("/api/qg/radios/return", {
        checkoutId: selected.open!.checkoutId,
        battery,
        condition,
        returnedByVolunteerId: other?.id ?? null,
      });
      onDone({
        title: `Rádio ${selected.number} devolvido`,
        detail: condition === "defeito" ? "Ficou bloqueado por defeito até um ADM liberar." : `Bateria ${BATTERY_LABEL[battery as keyof typeof BATTERY_LABEL]}. Entregue por ${other?.fullName ?? selected.open!.holderName}.`,
        warn: condition === "defeito",
      });
      reset();
    } catch (e) {
      buzz(false);
      setError(e instanceof ApiError ? e : new ApiError("Erro. Nada foi gravado.", 0));
    } finally {
      setBusy(false);
    }
  };

  const choice = (active: boolean, danger = false) =>
    `anim-toque min-h-[56px] rounded-xl border-2 px-2 text-base font-semibold ${
      active ? (danger ? "border-nave-danger bg-nave-danger text-nave-bg" : "border-nave-gold bg-nave-gold text-nave-bg") : "border-nave-gold-dim text-nave-text"
    }`;

  return (
    <div className="flex flex-col gap-5">
      <Step n={1} title={selected ? `Rádio ${selected.number}` : "Qual rádio voltou"} done={Boolean(selected)}>
        {out.length === 0 ? (
          <p className="rounded-lg border border-nave-bezel p-3 text-nave-text-secondary">Nenhum rádio fora agora.</p>
        ) : selected ? (
          <div className="painel flex items-start justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-lg">Com {selected.open!.holderName}</p>
              <p className="text-sm text-nave-text-secondary">
                {selected.open!.holderTeam ? `${selected.open!.holderTeam} · ` : ""}desde {hm(selected.open!.since)}
                {selected.open!.overdue && <strong className="ml-2 text-nave-danger">ATRASADO</strong>}
              </p>
            </div>
            <button onClick={() => setRadioId("")} className="tap-target shrink-0 rounded-lg border border-nave-gold-dim px-3 text-sm">
              Trocar
            </button>
          </div>
        ) : (
          <>
            {out.length > 12 && (
              <input
                type="search"
                inputMode="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Número ou nome de quem está com ele"
                aria-label="Filtrar rádios fora"
                className="campo"
              />
            )}
            <NumberGrid
              items={shown.map((r) => ({ id: r.id, number: r.number, sub: firstName(r.open!.holderName), danger: r.open!.overdue }))}
              selected={radioId}
              onSelect={setRadioId}
              label="Rádios fora"
            />
            {shown.length === 0 && <p className="text-sm text-nave-text-secondary">Nenhum rádio com esse número ou nome.</p>}
          </>
        )}
      </Step>

      {selected && (
        <>
          <Step n={2} title="Bateria" done={Boolean(battery)}>
            <div className="grid grid-cols-3 gap-2">
              {(["carregado", "parcial", "descarregado"] as const).map((b) => (
                <button key={b} type="button" aria-pressed={battery === b} onClick={() => setBattery(b)} className={choice(battery === b)}>
                  {b === "carregado" ? "Cheia" : b === "parcial" ? "Metade" : "Vazia"}
                </button>
              ))}
            </div>
          </Step>

          <Step n={3} title="Estado" done>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={condition === "ok"} onClick={() => setCondition("ok")} className={choice(condition === "ok")}>
                Funcionando
              </button>
              <button type="button" aria-pressed={condition === "defeito"} onClick={() => setCondition("defeito")} className={choice(condition === "defeito", true)}>
                Com defeito
              </button>
            </div>
          </Step>

          <div className="flex flex-col gap-2 text-sm">
            <p className="text-nave-text-secondary">
              Quem trouxe: <strong className="text-nave-text">{other?.fullName ?? `${selected.open!.holderName} (quem retirou)`}</strong>
            </p>
            {other ? (
              <button onClick={() => setOther(null)} className="self-start text-nave-gold underline underline-offset-4">
                Voltar para quem retirou
              </button>
            ) : askOther ? (
              <VolunteerPicker label="Quem trouxe o rádio" onPick={(p) => { setOther(p); setAskOther(false); }} maxHeight="12rem" autoFocus />
            ) : (
              <button onClick={() => setAskOther(true)} className="tap-target self-start text-nave-gold underline underline-offset-4">
                Outra pessoa trouxe?
              </button>
            )}
          </div>
        </>
      )}

      <ErrorBox error={error} />

      <ConfirmButton busy={busy} disabled={Boolean(missing)} hint={missing} onClick={submit}>
        {selected ? `Receber rádio ${selected.number}` : "Confirmar devolução"}
      </ConfirmButton>
    </div>
  );
}

function NumberGrid({
  items,
  selected,
  onSelect,
  label,
}: {
  items: { id: string; number: number; sub?: string; danger?: boolean }[];
  selected: string;
  onSelect: (id: string) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-4 gap-2 sm:grid-cols-6">
      {items.map((it) => {
        const on = it.id === selected;
        return (
          <button
            key={it.id}
            type="button"
            aria-pressed={on}
            aria-label={`Rádio ${it.number}${it.sub ? `, com ${it.sub}` : ""}${it.danger ? ", atrasado" : ""}`}
            onClick={() => onSelect(it.id)}
            className={`anim-toque flex min-h-[60px] flex-col items-center justify-center rounded-xl border-2 px-1 ${
              on
                ? "border-nave-gold bg-nave-gold text-nave-bg"
                : it.danger
                  ? "border-nave-danger text-nave-danger"
                  : "border-nave-gold-dim text-nave-text"
            }`}
          >
            <span className="font-mono text-2xl font-semibold leading-none">{it.number}</span>
            {it.sub && <span className={`mt-1 w-full truncate text-center text-xs ${on ? "text-nave-bg/80" : "text-nave-text-secondary"}`}>{it.sub}</span>}
          </button>
        );
      })}
    </div>
  );
}

function ConfirmButton({
  busy,
  disabled,
  hint,
  onClick,
  children,
}: {
  busy: boolean;
  disabled: boolean;
  hint: string | null;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="sticky bottom-0 -mx-1 flex flex-col gap-1 bg-nave-bg/95 px-1 pb-3 pt-2 backdrop-blur">
      {hint && !busy && (
        <p className="text-center text-sm text-nave-text-secondary" aria-live="polite">
          {hint}
        </p>
      )}
      <button
        onClick={onClick}
        disabled={disabled || busy}
        className="min-h-[60px] rounded-xl bg-nave-gold px-3 text-lg font-bold text-nave-bg disabled:bg-nave-bezel disabled:text-nave-text-secondary"
      >
        {busy ? "Registrando…" : children}
      </button>
    </div>
  );
}

const DONE_MS = 2600;

/** Tela cheia de confirmação. Fecha sozinha para o próximo da fila; tocar fecha na hora. */
function DoneOverlay({ done, onClose }: { done: Done; onClose: () => void }) {
  // Ref: a lista recarrega a cada 10 s e recriaria onClose, reiniciando o tempo.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const t = setTimeout(() => closeRef.current(), DONE_MS);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <button
      type="button"
      onClick={onClose}
      aria-live="assertive"
      className={`anim-surgir fixed inset-0 z-[70] flex flex-col items-center justify-center gap-4 p-6 text-center ${done.warn ? "bg-[#5a3d0a]" : "bg-[#0f5a2c]"}`}
    >
      <span className="anim-pop flex h-24 w-24 items-center justify-center rounded-full bg-white/15">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          {done.warn ? <path d="M12 8v5M12 16.5h.01" /> : <path d="M5 12.5l4.5 4.5L19 7.5" />}
        </svg>
      </span>
      <span className="font-display text-3xl text-white">{done.title}</span>
      <span className="max-w-sm text-lg text-white/90">{done.detail}</span>
      <span className="mt-4 rounded-xl border-2 border-white/70 px-6 py-3 text-lg font-semibold text-white">Próximo</span>
      <span className="absolute inset-x-0 bottom-0 h-1.5 bg-white/20" aria-hidden="true">
        <span className="block h-full origin-left bg-white/80" style={{ animation: `encolher ${DONE_MS}ms linear forwards` }} />
      </span>
    </button>
  );
}

type Filter = "todos" | "fora" | "livres" | "parados";

function RadioPanel({
  radios,
  isAdm,
  onChange,
  onReceive,
}: {
  radios: RadioRow[];
  isAdm: boolean;
  onChange: () => void;
  onReceive: (radioId: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("todos");
  const overdue = radios.filter((r) => r.open?.overdue);
  const setStatus = async (radioId: string, status: "ok" | "perdido") => {
    if (!window.confirm(status === "ok" ? "Liberar este rádio para uso?" : "Marcar como perdido?")) return;
    try {
      await postJson("/api/qg/radios/release", { radioId, status });
      onChange();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Erro.");
    }
  };

  const list = radios
    .filter((r) =>
      filter === "fora" ? r.open : filter === "livres" ? r.available : filter === "parados" ? !r.open && r.status !== "ok" : true,
    )
    .sort((a, b) => Number(Boolean(b.open?.overdue)) - Number(Boolean(a.open?.overdue)) || a.number - b.number);

  const chip = (f: Filter, label: string) => (
    <button
      key={f}
      type="button"
      aria-pressed={filter === f}
      onClick={() => setFilter(f)}
      className={`min-h-[40px] rounded-full border px-3 text-sm ${filter === f ? "border-nave-gold bg-nave-gold text-nave-bg" : "border-nave-gold-dim text-nave-text"}`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex flex-col gap-3">
      {overdue.length > 0 && (
        <div role="alert" className="rounded-xl border-2 border-nave-danger p-3">
          <p className="font-bold text-nave-danger">
            {overdue.length} rádio{overdue.length > 1 ? "s" : ""} não devolvido{overdue.length > 1 ? "s" : ""} no fim do dia
          </p>
          <ul className="text-sm">
            {overdue.map((r) => (
              <li key={r.id}>
                Rádio {r.number} · {r.open!.holderName} · desde {hm(r.open!.since)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2" aria-label="Filtrar">
        {chip("todos", "Todos")}
        {chip("fora", "Fora")}
        {chip("livres", "Livres")}
        {chip("parados", "Parados")}
      </div>
      <ul className="flex flex-col gap-2">
        {list.map((r) => (
          <li key={r.id} className={`painel flex items-center justify-between gap-3 p-3 ${r.open?.overdue ? "border-nave-danger" : ""}`}>
            <Link href={`/qg/radios/${r.id}`} className="flex min-w-0 items-center gap-3" aria-label={`Histórico do rádio ${r.number}`}>
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border-2 font-mono text-xl font-semibold ${
                  r.open?.overdue
                    ? "border-nave-danger text-nave-danger"
                    : r.open
                      ? "border-nave-gold-dim text-nave-text"
                      : r.status === "ok"
                        ? "border-nave-success text-nave-success"
                        : "border-nave-orange text-nave-orange"
                }`}
              >
                {r.number}
              </span>
              <span className="min-w-0">
                {r.open ? (
                  <>
                    <span className="block truncate text-base">{r.open.holderName}</span>
                    <span className="block truncate text-sm text-nave-text-secondary">
                      {r.open.holderTeam ? `${r.open.holderTeam} · ` : ""}desde {hm(r.open.since)}
                      {r.open.overdue && <strong className="ml-1 text-nave-danger">ATRASADO</strong>}
                    </span>
                  </>
                ) : r.status === "ok" ? (
                  <>
                    <span className="block text-base text-nave-success">Livre</span>
                    {r.lastReturn && <span className="block text-sm text-nave-text-secondary">Voltou com bateria {BATTERY_LABEL[r.lastReturn.battery as keyof typeof BATTERY_LABEL] ?? r.lastReturn.battery}</span>}
                  </>
                ) : (
                  <>
                    <span className="block text-base text-nave-orange">{r.status === "defeito" ? "Com defeito" : "Perdido"}</span>
                    {r.notes && <span className="block truncate text-sm text-nave-text-secondary">{r.notes}</span>}
                  </>
                )}
              </span>
            </Link>
            <div className="flex shrink-0 gap-2">
              {r.open && (
                <button onClick={() => onReceive(r.id)} className="tap-target rounded-lg border-2 border-nave-gold px-3 text-sm font-semibold text-nave-gold">
                  Receber
                </button>
              )}
              {isAdm && !r.open && r.status !== "ok" && (
                <button onClick={() => setStatus(r.id, "ok")} className="tap-target rounded-lg border border-nave-gold px-3 text-sm">
                  Liberar
                </button>
              )}
              {isAdm && r.open?.overdue && (
                <button onClick={() => setStatus(r.id, "perdido")} className="tap-target rounded-lg border border-nave-danger px-3 text-sm text-nave-danger">
                  Perdido
                </button>
              )}
            </div>
          </li>
        ))}
        {list.length === 0 && <li className="p-3 text-nave-text-secondary">Nenhum rádio neste filtro.</li>}
      </ul>
    </div>
  );
}
