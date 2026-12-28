"use client";

import {
  sileo as baseSileo,
  type SileoOptions,
} from "sileo";

type IdentifiedSileoOptions = SileoOptions & { id?: string };

let notificationSequence = 0;

function withUniqueId(options: SileoOptions): IdentifiedSileoOptions {
  notificationSequence += 1;
  return {
    ...options,
    id: `notification-${Date.now()}-${notificationSequence}`,
  };
}

async function copyErrorDetails(details: string) {
  try {
    await navigator.clipboard.writeText(details);
    baseSileo.success(withUniqueId({ title: "Error copiado" }));
  } catch (error: unknown) {
    console.error("Error copiando el detalle de la notificación:", error);
    baseSileo.error(withUniqueId({
      title: "No se pudo copiar el error",
      description: error instanceof Error ? error.message : "El portapapeles no está disponible",
    }));
  }
}

export const sileo = {
  show: (options: SileoOptions) => baseSileo.show(withUniqueId(options)),
  success: (options: SileoOptions) => baseSileo.success(withUniqueId(options)),
  error: (options: SileoOptions) => baseSileo.error(withUniqueId(options)),
  errorWithCopy: (title: string, details: string, description = details) => baseSileo.error(withUniqueId({
    title,
    description,
    button: {
      title: "Copiar error",
      onClick: () => {
        void copyErrorDetails(details);
      },
    },
  })),
  warning: (options: SileoOptions) => baseSileo.warning(withUniqueId(options)),
  info: (options: SileoOptions) => baseSileo.info(withUniqueId(options)),
  action: (options: SileoOptions) => baseSileo.action(withUniqueId(options)),
  dismiss: baseSileo.dismiss,
  clear: baseSileo.clear,
};
