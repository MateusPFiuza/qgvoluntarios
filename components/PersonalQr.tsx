"use client";

import { useCallback, useEffect, useState } from "react";

const WINDOW_S = 30;
// O QG aceita a janela atual e a anterior: um QR continua valendo 30 s depois de "vencer".
const GRACE_MS = 30_000;

export function PersonalQr({ mealStatus }: { mealStatus?: { text: string; tone: "ok" | "done" | "info" } | null }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [offline, setOffline] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(async () => {
    let res: Response;
    try {
      res = await fetch("/api/me/qr", { cache: "no-store" });
    } catch {
      // Sem rede: mantém o último QR na tela enquanto o QG ainda aceita.
      setOffline(true);
      return 3_000;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSvg(null);
      setExpiresAt(null);
      setSessionExpired(res.status === 401);
      setError(data.error ?? "Erro ao gerar o QR.");
      return 5_000;
    }
    setSvg(data.svg);
    setError(null);
    setOffline(false);
    setExpiresAt(Date.now() + (data.refreshInMs as number));
    return data.refreshInMs as number;
  }, []);

  // Mantém a tela acesa enquanto o QR está aberto (fila do refeitório).
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const request = () => nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    request();
    const onVisible = () => document.visibilityState === "visible" && request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const tick = async () => {
      const wait = await load();
      if (alive) timer = setTimeout(tick, Math.max(1_000, wait + 300));
    };
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [load]);

  const graceLeft = offline && expiresAt !== null ? Math.ceil((expiresAt + GRACE_MS - now) / 1000) : null;
  const offlineExpired = graceLeft !== null && graceLeft <= 0;
  const showQr = svg && !offlineExpired;
  const left = expiresAt === null || offline ? null : Math.max(0, Math.min(WINDOW_S, Math.ceil((expiresAt - now) / 1000)));
  const R = 20;
  const C = 2 * Math.PI * R;

  return (
    <div className="flex flex-col items-center gap-3">
      {mealStatus && (
        <p
          className={`w-full rounded-lg border-2 px-4 py-2 text-center text-lg font-semibold ${
            mealStatus.tone === "ok" ? "border-nave-success text-nave-success" : mealStatus.tone === "done" ? "border-nave-orange text-nave-orange" : "border-nave-bezel text-nave-text"
          }`}
        >
          {mealStatus.tone === "ok" ? "✓ " : mealStatus.tone === "done" ? "! " : ""}
          {mealStatus.text}
        </p>
      )}
      <div className="w-full max-w-[320px] rounded-lg bg-white p-3" aria-live="polite">
        {showQr ? (
          <div role="img" aria-label="Seu QR code pessoal" dangerouslySetInnerHTML={{ __html: svg }} />
        ) : (
          <div className="flex aspect-square items-center justify-center text-center text-sm text-black">
            {error || offlineExpired ? "QR indisponível" : "Gerando…"}
          </div>
        )}
      </div>
      {offline && !offlineExpired && graceLeft !== null && (
        <p role="status" className="w-full rounded-lg border-2 border-nave-warn px-4 py-2 text-center text-base text-nave-warn">
          Sem internet. Este QR ainda vale por {graceLeft} s. Tentando reconectar…
        </p>
      )}
      {offlineExpired && (
        <p role="alert" className="text-center text-base text-nave-danger">
          Sem internet. Procure um lugar com sinal ou fale com o QG, que pode registrar pelo seu nome.
        </p>
      )}
      {error && (
        <div role="alert" className="flex flex-col items-center gap-2 text-center text-base text-nave-danger">
          <p>{error}</p>
          {sessionExpired && (
            <a href="/entrar" className="tap-target flex items-center rounded-lg bg-nave-gold px-4 font-semibold text-nave-bg">
              Entrar de novo
            </a>
          )}
        </div>
      )}
      {left !== null && (
        <div className="flex items-center gap-3" aria-live="off">
          <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true" className="-rotate-90">
            <circle cx="24" cy="24" r={R} fill="none" stroke="#201811" strokeWidth="5" />
            <circle
              cx="24"
              cy="24"
              r={R}
              fill="none"
              stroke="#E8B85A"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - left / WINDOW_S)}
            />
          </svg>
          <p className="text-base text-nave-text">Atualiza sozinho</p>
        </div>
      )}
      <p className="text-center text-sm text-nave-text-secondary">
        O código muda a cada 30 segundos. Print não funciona. Aumente o brilho da tela.
      </p>
    </div>
  );
}
