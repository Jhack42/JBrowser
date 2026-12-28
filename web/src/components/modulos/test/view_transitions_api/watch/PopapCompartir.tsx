"use client";

import { useEffect, useMemo, useState } from "react";

type PopapCompartirProps = {
  isOpen: boolean;
  onClose: () => void;
  videoId: string;
  currentTimeParam?: string;
  title?: string;
};

export default function PopapCompartir({
  isOpen,
  onClose,
  videoId,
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
    const path = `/compartido/watch/${videoId}${currentTimeParam ? `?t=${encodeURIComponent(currentTimeParam)}` : ""}`;
    if (typeof window === "undefined") return path;
    return `${window.location.origin}${path}`;
  }, [videoId, currentTimeParam]);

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
        className="w-full max-w-lg rounded-2xl border border-border bg-surface p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Compartir video</h2>
            <p className="mt-1 text-sm text-text-secondary">
              {title ? `Comparte "${title}" con este enlace.` : "Comparte este video con este enlace."}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full bg-surface-hover px-3 py-1 text-sm text-text-secondary transition-colors hover:brightness-90 hover:text-foreground"
          >
            Cerrar
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-border bg-surface-hover p-3">
          <p className="mb-2 text-xs uppercase tracking-wide text-text-secondary">Enlace</p>
          <p className="break-all text-sm text-foreground">{shareUrl}</p>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={handleCopy}
            className="rounded-full bg-white px-4 py-2 text-sm font-medium text-black transition-colors hover:bg-gray-200"
          >
            {copied ? "Copiado" : "Copiar enlace"}
          </button>
          <a
            href={shareUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-full bg-surface-hover px-4 py-2 text-sm font-medium text-foreground transition-colors hover:brightness-90"
          >
            Abrir enlace
          </a>
        </div>
      </div>
    </div>
  );
}
