"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MIN_QUERY_LENGTH, shouldShowResults } from "@/lib/rules/name-search";

type SearchResult = {
  id: string;
  fullName: string;
  teamName: string | null;
  isLeader: boolean;
  isMock: boolean;
};

export function VolunteerLoginForm() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selected, setSelected] = useState<SearchResult | null>(null);
  const [cpfLast4, setCpfLast4] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const birthDigits = birthDate.replace(/\D/g, "");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // "idle": nada digitado; "buscando"; "pronto": resposta chegou; "erro": rede ou limite.
  const [searchState, setSearchState] = useState<"idle" | "buscando" | "pronto" | "erro">("idle");
  const [searchError, setSearchError] = useState<string | null>(null);
  const cpfRef = useRef<HTMLInputElement>(null);
  const birthRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!shouldShowResults(query) || selected) {
      setResults([]);
      setSearchState("idle");
      return;
    }

    setSearchState("buscando");
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/volunteers/search?q=${encodeURIComponent(query)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? "Não foi possível buscar agora. Tente de novo.");
        setResults(data.results ?? []);
        setSearchState("pronto");
        setSearchError(null);
      } catch (e) {
        setResults([]);
        setSearchState("erro");
        setSearchError(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Sem internet. Verifique a conexão e tente de novo.");
      }
    }, 250);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, selected]);

  useEffect(() => {
    if (selected) cpfRef.current?.focus();
  }, [selected]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) {
      setError("Escolha seu nome na lista.");
      return;
    }
    if (!isRealBirthDate(birthDigits)) {
      setError("Data de nascimento inválida. Use DD/MM/AAAA.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/volunteer/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ volunteerId: selected.id, cpfLast4, birthDate }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Não foi possível entrar.");
        setLoading(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Falha de conexão. Verifique sua internet e tente novamente.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div>
        <label htmlFor="nome" className="block label-mono">
          Seu nome
        </label>
        <input
          id="nome"
          type="text"
          autoComplete="off"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelected(null);
          }}
          placeholder={`Digite ${MIN_QUERY_LENGTH}+ letras...`}
          className="tap-target mt-1 w-full rounded border border-nave-gold-dim bg-nave-panel px-3 py-3 text-base text-nave-text outline-none placeholder:text-nave-text-secondary focus-visible:border-nave-gold focus-visible:ring-2 focus-visible:ring-nave-gold/50"
        />
        {query.length > 0 && !shouldShowResults(query) && (
          <p className="mt-1 text-xs text-nave-text-secondary">
            Digite pelo menos {MIN_QUERY_LENGTH} letras para ver a lista.
          </p>
        )}
        {!selected && searchState === "buscando" && results.length === 0 && (
          <p className="mt-2 text-sm text-nave-text-secondary" aria-live="polite">
            Procurando…
          </p>
        )}
        {!selected && searchState === "pronto" && results.length === 0 && (
          <p className="mt-2 rounded border border-nave-gold-dim px-3 py-2 text-sm" aria-live="polite">
            Nenhum nome encontrado. Tente só o primeiro nome ou o sobrenome. Se não aparecer, procure o QG dos Voluntários.
          </p>
        )}
        {!selected && searchState === "erro" && (
          <p role="alert" className="mt-2 rounded border border-nave-danger px-3 py-2 text-sm text-nave-danger">
            {searchError}
          </p>
        )}
        {results.length > 0 && !selected && (
          <ul className="mt-2 max-h-56 overflow-y-auto rounded border border-nave-gold-dim bg-nave-panel">
            {results.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(r);
                    setQuery(r.fullName);
                    setResults([]);
                  }}
                  className="tap-target flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left hover:bg-nave-bezel"
                >
                  <span className="text-sm text-nave-text">
                    {r.fullName} {r.isLeader && <span className="text-nave-gold">líder</span>}
                  </span>
                  <span className="flex items-center gap-2 text-xs text-nave-text-secondary">
                    {r.teamName ?? "Sem equipe"}
                    {r.isMock && <span className="selo-exemplo">exemplo</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {selected && (
        <>
          <div>
            <label htmlFor="cpf" className="block label-mono">
              4 últimos dígitos do CPF
            </label>
            <input
              id="cpf"
              ref={cpfRef}
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={cpfLast4}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 4);
                setCpfLast4(v);
                if (v.length === 4) birthRef.current?.focus();
              }}
              className="tap-target mt-1 w-full rounded border border-nave-gold-dim bg-nave-panel px-3 py-3 text-base font-mono text-nave-text outline-none placeholder:text-nave-text-secondary focus-visible:border-nave-gold focus-visible:ring-2 focus-visible:ring-nave-gold/50"
            />
          </div>
          <div>
            <label htmlFor="nasc" className="block label-mono">
              Data de nascimento
            </label>
            <input
              id="nasc"
              ref={birthRef}
              type="text"
              inputMode="numeric"
              autoComplete="bday"
              maxLength={10}
              placeholder="Ex.: 25/12/2000"
              value={birthDate}
              onChange={(e) => setBirthDate(maskBirthDate(e.target.value))}
              className="tap-target mt-1 w-full rounded border border-nave-gold-dim bg-nave-panel px-3 py-3 text-base font-mono text-nave-text outline-none placeholder:text-nave-text-secondary focus-visible:border-nave-gold focus-visible:ring-2 focus-visible:ring-nave-gold/50"
            />
          </div>
        </>
      )}

      {error && (
        <p role="alert" className="rounded border border-nave-danger bg-nave-danger/10 px-3 py-2 text-sm text-nave-danger">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={!selected || cpfLast4.length < 4 || birthDigits.length < 8 || loading}
        className="tap-target rounded-lg bg-nave-gold px-4 py-3 text-base font-semibold text-nave-bg disabled:bg-nave-bezel disabled:text-nave-text-secondary"
      >
        {loading ? "Entrando..." : "Entrar"}
      </button>
    </form>
  );
}

function maskBirthDate(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

function isRealBirthDate(digits: string): boolean {
  if (!/^\d{8}$/.test(digits)) return false;
  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4));
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day && year >= 1900 && dt.getTime() <= Date.now();
}
