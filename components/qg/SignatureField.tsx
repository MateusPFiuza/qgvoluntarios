"use client";

import { useEffect, useImperativeHandle, useRef, forwardRef } from "react";
import type SignaturePadType from "signature_pad";

export type SignatureFieldHandle = { isEmpty: () => boolean; toDataURL: () => string; clear: () => void };

/** Campo de assinatura com o dedo (canvas). */
export const SignatureField = forwardRef<SignatureFieldHandle, { onChange?: (signed: boolean) => void }>(function SignatureField({ onChange }, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePadType | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    let disposed = false;
    const canvas = canvasRef.current!;
    const resize = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const w = Math.round(canvas.offsetWidth * ratio);
      const h = Math.round(canvas.offsetHeight * ratio);
      // No Android a barra de endereço some ao rolar e dispara "resize" sem
      // mudar o tamanho do campo. Antes isso apagava a assinatura.
      if (w === canvas.width && h === canvas.height) return;
      const strokes = padRef.current?.toData();
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d")!.scale(ratio, ratio);
      padRef.current?.clear();
      if (strokes?.length) padRef.current?.fromData(strokes);
    };
    import("signature_pad").then(({ default: SignaturePad }) => {
      if (disposed) return;
      resize();
      padRef.current = new SignaturePad(canvas, { penColor: "#000", backgroundColor: "#fff", minWidth: 1, maxWidth: 2.5 });
      padRef.current.addEventListener("endStroke", () => onChangeRef.current?.(true));
    });
    window.addEventListener("resize", resize);
    return () => {
      disposed = true;
      window.removeEventListener("resize", resize);
      padRef.current?.off();
    };
  }, []);

  useImperativeHandle(ref, () => ({
    isEmpty: () => padRef.current?.isEmpty() ?? true,
    toDataURL: () => padRef.current?.toDataURL("image/png") ?? "",
    clear: () => {
      padRef.current?.clear();
      onChangeRef.current?.(false);
    },
  }));

  return (
    <div className="flex flex-col gap-2">
      <canvas
        ref={canvasRef}
        aria-label="Campo de assinatura: assine com o dedo"
        className="h-44 w-full touch-none rounded border-2 border-nave-gold bg-white"
      />
      <button
        type="button"
        onClick={() => {
          padRef.current?.clear();
          onChangeRef.current?.(false);
        }}
        className="tap-target self-end rounded-lg border border-nave-gold-dim px-3 text-sm"
      >
        Apagar e assinar de novo
      </button>
    </div>
  );
});
