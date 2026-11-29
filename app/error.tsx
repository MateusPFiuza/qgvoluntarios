"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** Falha ao montar uma tela (quase sempre falta de internet no evento). */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-4 px-5">
      <p className="label-mono text-nave-orange">Algo deu errado</p>
      <h1 className="font-display text-2xl">{online ? "Não deu para abrir esta tela" : "Sem internet"}</h1>
      <p className="text-nave-text-secondary">
        {online ? "Pode ser a conexão. Tente de novo em alguns segundos." : "Procure um lugar com sinal ou ligue o Wi-Fi do evento e tente de novo."}
      </p>
      <button onClick={reset} className="tap-target rounded-lg bg-nave-gold text-base font-semibold text-nave-bg">
        Tentar de novo
      </button>
      <Link href="/" className="tap-target flex items-center justify-center rounded-lg border border-nave-gold-dim text-nave-text">
        Ir para o início
      </Link>
    </div>
  );
}
