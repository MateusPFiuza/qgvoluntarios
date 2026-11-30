import type { Trait } from "@/lib/rules/praise";

/** Desenho provisório dos 3 pins do kit (imagens oficiais pendentes). */
export function PinIcon({ trait, size = 40, className = "" }: { trait: Trait; size?: number; className?: string }) {
  // shrink-0: dentro de linhas flex o ícone não pode encolher quando o nome quebra.
  const common = { width: size, height: size, viewBox: "0 0 40 40", "aria-hidden": true as const, className: `shrink-0 ${className}` };
  if (trait === "feliz")
    return (
      <svg {...common}>
        <circle cx="20" cy="20" r="19" fill="#15100B" stroke="#E8B85A" />
        <path d="M6 30 A14 6 0 0 1 34 30" fill="#8A7245" stroke="#E8B85A" strokeWidth="1" />
        <circle cx="20" cy="17" r="6" fill="#F3E6CC" />
        <rect x="16" y="22" width="8" height="7" rx="2" fill="#F3E6CC" />
      </svg>
    );
  if (trait === "facilitador")
    return (
      <svg {...common}>
        <circle cx="20" cy="20" r="19" fill="#15100B" stroke="#E8B85A" />
        <path d="M20 6 C26 12 26 22 23 28 H17 C14 22 14 12 20 6Z" fill="#F3E6CC" />
        <path d="M17 28 L14 33 M23 28 L26 33" stroke="#E5672F" strokeWidth="2" />
        <circle cx="20" cy="16" r="2.5" fill="#C8232C" />
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="20" cy="20" r="19" fill="#15100B" stroke="#E8B85A" />
      <circle cx="20" cy="19" r="11" fill="#F3E6CC" />
      <rect x="13" y="14" width="14" height="9" rx="4" fill="#5b45a8" />
      <circle cx="17" cy="17" r="1.2" fill="#fff" />
      <circle cx="23" cy="19.5" r="1" fill="#fff" />
      <circle cx="20.5" cy="16.5" r="0.7" fill="#fff" />
    </svg>
  );
}
