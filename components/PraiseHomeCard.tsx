import Link from "next/link";
import { TRAITS } from "@/lib/rules/praise";
import { TraitIcon } from "./TraitIcon";

/**
 * Destaque dos elogios no Painel de missão. Com janela aberta é o card mais
 * chamativo da tela. Durante uma refeição em andamento fica logo abaixo dela,
 * com botão secundário (destaque=false) para não disputar com "Mostrar meu QR".
 * Fechado, vira um lembrete discreto que leva à área.
 */
export function PraiseHomeCard({ windowName, praisedCount, destaque = true }: { windowName: string | null; praisedCount: number; destaque?: boolean }) {
  if (!windowName) {
    return (
      <Link href="/elogios" className="painel anim-toque tap-target flex items-center gap-4 p-4 hover:border-nave-gold">
        <span className="flex shrink-0 gap-1 text-nave-gold-dim">
          {TRAITS.map((t) => (
            <TraitIcon key={t} trait={t} size={22} />
          ))}
        </span>
        <span className="min-w-0">
          <span className="block text-base text-nave-text">Elogios</span>
          <span className="block text-sm text-nave-text-secondary">Janela fechada. O QG avisa quando abrir.</span>
        </span>
      </Link>
    );
  }

  const status =
    praisedCount === 0
      ? "Você ainda não elogiou ninguém nesta janela."
      : praisedCount === 1
        ? "Você já elogiou 1 pessoa. Quem mais merece?"
        : `Você já elogiou ${praisedCount} pessoas. Quem mais merece?`;

  return (
    <section className={`${destaque ? "card-elogios" : "painel border-2 border-nave-gold-dim"} anim-entrada p-5`} aria-labelledby="elogios-home">
      <p className="flex items-center gap-2 text-sm font-medium text-nave-success">
        <span className="ponto-vivo" aria-hidden="true" />
        Janela de elogios aberta: {windowName}
      </p>
      <h2 id="elogios-home" className="mt-2 font-display text-2xl text-nave-text">
        Reconheça quem serve com você
      </h2>
      <div className="mt-3 flex gap-2" aria-hidden="true">
        {TRAITS.map((t, i) => (
          <span
            key={t}
            style={{ ["--i" as string]: i + 2 }}
            className="anim-entrada flex h-11 w-11 items-center justify-center rounded-full border-2 border-nave-gold bg-nave-gold/10 text-nave-gold"
          >
            <TraitIcon trait={t} size={22} />
          </span>
        ))}
      </div>
      <p className="mt-3 text-sm text-nave-text-secondary">{status} É anônimo.</p>
      <Link
        href="/elogios"
        className={`tap-target anim-toque relative z-10 mt-4 flex items-center justify-center gap-2 rounded-lg text-base font-semibold ${
          destaque ? "bg-nave-gold text-nave-bg" : "border-2 border-nave-gold text-nave-gold"
        }`}
      >
        Dar elogios agora
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </Link>
    </section>
  );
}
