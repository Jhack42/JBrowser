"use client";

import { useEffect, useMemo, useState } from "react";

type PopapCompartirProps = {
  isOpen: boolean;
  onClose: () => void;
  shortId: string;
  currentTimeParam?: string | null;
  title?: string;
};

export default function PopapCompartir({
  isOpen,
  onClose,
  shortId,
  currentTimeParam,
  title,
}: PopapCompartirProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) setCopied(false);
  }, [isOpen]);

  const shareUrl = useMemo(() => {
    const path = `/compartido/shorts/${shortId}${currentTimeParam ? `?t=${encodeURIComponent(currentTimeParam)}` : ""}`;
    if (typeof window === "undefined") return path;
    return `${window.location.origin}${path}`;
  }, [shortId, currentTimeParam]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error("Error copiando enlace:", error);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-border bg-studio-card p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">Compartir short</h2>
            <p className="mt-1 text-sm text-white/65">
              {title ? `Comparte "${title}" con este enlace.` : "Comparte este short con este enlace."}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full bg-white/10 px-3 py-1 text-sm text-white/75 transition-colors hover:bg-white/15 hover:text-white"
          >
            Cerrar
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3">
          <p className="mb-2 text-xs uppercase tracking-wide text-white/50">Enlace</p>
          <p className="break-all text-sm text-white">{shareUrl}</p>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={handleCopy}
            className="rounded-full bg-white px-4 py-2 text-sm font-medium text-black transition-colors hover:bg-white/85"
          >
            {copied ? "Copiado" : "Copiar enlace"}
          </button>
          <a
            href={shareUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/15"
          >
            Abrir enlace
          </a>
        </div>
      </div>
    </div>
  );
}
