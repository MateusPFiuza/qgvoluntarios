import Link from "next/link";
import { LogoG26 } from "@/components/brand/Logo";
import { StripeDivider } from "@/components/brand/StripeDivider";
import { getOpenPraiseWindow } from "@/lib/server/repo";

export type TabKey = "inicio" | "agenda" | "qr" | "elogios" | "mais";

const ICONS: Record<TabKey, React.ReactNode> = {
  inicio: <path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  agenda: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  elogios: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  qr: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2" />,
  mais: <path d="M4 7h16M4 12h16M4 17h16" />,
};

const TABS: { key: TabKey; href: string; label: string }[] = [
  { key: "inicio", href: "/", label: "Início" },
  { key: "agenda", href: "/cronograma", label: "Agenda" },
  { key: "qr", href: "/minha-identificacao", label: "Meu QR" },
  { key: "elogios", href: "/elogios", label: "Elogios" },
  { key: "mais", href: "/mais", label: "Mais" },
];

/**
 * Layout do voluntário no celular: uma tela por vez, barra de abas inferior.
 * Elogios tem aba própria (é um dos principais motivos de acesso) e ganha
 * um ponto verde pulsando enquanto há janela aberta.
 */
export async function AppShell({
  title,
  active,
  children,
  right,
  brand = false,
}: {
  title: string;
  active: TabKey;
  children: React.ReactNode;
  right?: React.ReactNode;
  brand?: boolean;
}) {
  const praiseOpen = Boolean(await getOpenPraiseWindow().catch(() => null));
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col px-5 pb-32 pt-6">
      <header className={`flex items-center justify-between gap-3 ${brand ? "mb-3" : "mb-6"}`}>
        <div className="min-w-0">
          {brand ? <LogoG26 priority className="mb-3 h-9 w-auto" /> : <p className="label-mono">G&apos;26 Voluntários</p>}
          <h1 className="font-display text-2xl text-nave-text">{title}</h1>
        </div>
        {right}
      </header>
      {brand && <StripeDivider className="mb-6 w-40" />}
      {/* Só opacidade: transform aqui deslocaria modais position:fixed dentro da página. */}
      <div className="anim-surgir flex flex-col gap-5">{children}</div>
      <nav aria-label="Navegação principal" className="fixed inset-x-0 bottom-0 z-40 border-t border-nave-bezel bg-nave-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <ul className="mx-auto grid max-w-md grid-cols-5 md:max-w-2xl">
          {TABS.map((t) => {
            const isActive = t.key === active;
            if (t.key === "qr") {
              return (
                <li key={t.key} className="flex justify-center">
                  <Link
                    href={t.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`-mt-4 flex min-h-[64px] w-[72px] flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold shadow-lg ${
                      isActive ? "bg-nave-text text-nave-bg ring-2 ring-nave-gold" : "bg-nave-gold text-nave-bg"
                    }`}
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      {ICONS[t.key]}
                    </svg>
                    {t.label}
                  </Link>
                </li>
              );
            }
            return (
              <li key={t.key}>
                <Link
                  href={t.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`anim-toque relative flex min-h-[60px] flex-col items-center justify-center gap-1 text-xs ${isActive ? "text-nave-gold after:absolute after:top-0 after:h-0.5 after:w-8 after:rounded-full after:bg-nave-gold" : "text-nave-text-secondary"}`}
                >
                  <span className="relative block h-[22px] w-[22px]">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      width="22"
                      height="22"
                      fill={t.key === "elogios" && isActive ? "currentColor" : "none"}
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      {ICONS[t.key]}
                    </svg>
                    {t.key === "elogios" && praiseOpen && <span className="ponto-vivo absolute -right-1.5 -top-1" aria-hidden="true" />}
                  </span>
                  {t.label}
                  {t.key === "elogios" && praiseOpen && <span className="sr-only">(janela aberta)</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

export function QgShell({ title, children, back = "/qg" }: { title: string; children: React.ReactNode; back?: string }) {
  return (
    <div className="flex min-h-screen flex-col gap-5 px-5 py-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="label-mono text-nave-orange">Área do QG</p>
          <h1 className="font-display text-2xl text-nave-text">{title}</h1>
        </div>
        <Link href={back} className="tap-target flex items-center rounded-lg px-3 text-sm text-nave-text-secondary hover:text-nave-gold">
          ← Voltar
        </Link>
      </header>
      {children}
    </div>
  );
}
