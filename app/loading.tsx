/**
 * Aparece na hora em que o voluntário toca numa aba, enquanto o servidor
 * monta a próxima tela. Sem isso, com internet lenta, o toque parecia não
 * fazer nada.
 */
export default function Loading() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-5 px-5 pb-32 pt-6" aria-busy="true">
      <p className="label-mono" role="status">
        Carregando…
      </p>
      <div className="h-8 w-48 animate-pulse rounded-lg bg-nave-bezel" />
      <div className="h-36 animate-pulse rounded-2xl bg-nave-panel" />
      <div className="h-24 animate-pulse rounded-2xl bg-nave-panel" />
      <div className="h-24 animate-pulse rounded-2xl bg-nave-panel" />
    </div>
  );
}
