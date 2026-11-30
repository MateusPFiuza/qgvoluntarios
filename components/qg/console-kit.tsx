"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

/**
 * Peças comuns dos balcões do QG (rádios, elogios e pins): chamada à API com
 * mensagem clara sem internet, vibração, tela cheia de confirmação que fecha
 * sozinha, folha de confirmação e caixa de erro.
 */

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function postJson(url: string, body: unknown) {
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

export const asApiError = (e: unknown) => (e instanceof ApiError ? e : new ApiError("Erro. Nada foi gravado.", 0));

/** Vibração curta para sucesso e dupla para erro: o operador olha para a pessoa, não para a tela. */
export function buzz(ok: boolean) {
  try {
    navigator.vibrate?.(ok ? 60 : [80, 60, 80]);
  } catch {}
}

export function ErrorBox({ error }: { error: ApiError | null }) {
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

export type Done = { title: string; detail: string; warn?: boolean; icon?: React.ReactNode };

const DONE_MS = 2600;

/** Tela cheia de confirmação. Fecha sozinha para o próximo da fila; tocar fecha na hora. */
export function DoneOverlay({ done, onClose }: { done: Done; onClose: () => void }) {
  // Ref: a tela recarrega dados periodicamente e recriaria onClose, reiniciando o tempo.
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
      {done.icon ? (
        <span className="relative">
          <span className="anim-pin-encaixe block">{done.icon}</span>
          <span aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((i) => {
              const a = (i / 6) * Math.PI * 2;
              return <span key={i} className="faisca" style={{ ["--dx" as string]: `${Math.cos(a) * 70}px`, ["--dy" as string]: `${Math.sin(a) * 70}px`, animationDelay: "300ms" }} />;
            })}
          </span>
        </span>
      ) : (
        <span className="anim-pop flex h-24 w-24 items-center justify-center rounded-full bg-white/15">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            {done.warn ? <path d="M12 8v5M12 16.5h.01" /> : <path d="M5 12.5l4.5 4.5L19 7.5" />}
          </svg>
        </span>
      )}
      <span className="font-display text-3xl text-white">{done.title}</span>
      <span className="max-w-sm text-lg text-white/90">{done.detail}</span>
      <span className="mt-4 rounded-xl border-2 border-white/70 px-6 py-3 text-lg font-semibold text-white">Próximo</span>
      <span className="absolute inset-x-0 bottom-0 h-1.5 bg-white/20" aria-hidden="true">
        <span className="block h-full origin-left bg-white/80" style={{ animation: `encolher ${DONE_MS}ms linear forwards` }} />
      </span>
    </button>
  );
}

/** Folha inferior de confirmação, no lugar do confirm() nativo. */
export function Sheet({ title, onClose, children, danger = false }: { title: string; onClose: () => void; children: React.ReactNode; danger?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[65] flex items-end justify-center" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <button type="button" aria-label="Fechar" onClick={onClose} className="anim-surgir absolute inset-0 bg-black/70" />
      <div
        className={`anim-entrada relative flex max-h-[90vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-t-2xl border-t-2 bg-nave-panel p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] ${
          danger ? "border-nave-danger" : "border-nave-gold"
        }`}
      >
        <h2 id="sheet-title" className="text-lg font-semibold">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

export function SheetButtons({
  confirmLabel,
  onConfirm,
  onCancel,
  busy,
  disabled = false,
  danger = false,
}: {
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy: boolean;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={onCancel} className="min-h-[60px] rounded-xl border-2 border-nave-gold-dim text-base font-semibold">
        Cancelar
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={busy || disabled}
        className={`min-h-[60px] rounded-xl px-2 text-base font-bold disabled:bg-nave-bezel disabled:text-nave-text-secondary ${
          danger ? "bg-nave-danger text-nave-bg" : "bg-nave-gold text-nave-bg"
        }`}
      >
        {busy ? "Gravando…" : confirmLabel}
      </button>
    </div>
  );
}
