"use client";

import { useFloating, flip, shift, offset, autoUpdate, Placement } from "@floating-ui/react-dom";
import { FloatingPortal } from "@floating-ui/react";
import { useEffect, useState, useCallback, useRef } from "react";

// Evento global para cerrar otros menús cuando se abre uno nuevo
const MENU_OPEN_EVENT = "floating-menu-open";

interface UseFloatingMenuOptions {
  placement?: Placement;
  menuId?: string;
}

export function useFloatingMenu(options: UseFloatingMenuOptions = {}) {
  const { placement = "bottom", menuId } = options;
  const [isOpen, setIsOpen] = useState(false);

  const {
    refs,
    floatingStyles,
    placement: actualPlacement,
    update,
  } = useFloating({
    placement,
    middleware: [
      offset(4), // espacio entre botón y menú
      flip({
        fallbackPlacements: ["top", "bottom", "left", "right"],
      }),
      shift({
        padding: 8, // padding del viewport
      }),
    ],
  });

  // Mantener la posición sincronizada mientras el menú está abierto.
  useEffect(() => {
    if (!isOpen || !refs.reference.current || !refs.floating.current) return;

    return autoUpdate(refs.reference.current, refs.floating.current, update, {
      ancestorScroll: true,
      ancestorResize: true,
      elementResize: true,
      animationFrame: true,
    });
  }, [isOpen, refs.reference, refs.floating, update]);

  // Generar un ID único para este menú
  const currentMenuId = useRef(menuId || Math.random().toString(36).slice(2, 9)).current;

  // Escuchar eventos de apertura de otros menús para cerrarse
  useEffect(() => {
    const handleOtherMenuOpen = (e: CustomEvent<string>) => {
      // Si el evento viene de otro menú diferente, cerrarme
      if (e.detail !== currentMenuId && isOpen) {
        setIsOpen(false);
      }
    };

    window.addEventListener(MENU_OPEN_EVENT, handleOtherMenuOpen as EventListener);
    return () => {
      window.removeEventListener(MENU_OPEN_EVENT, handleOtherMenuOpen as EventListener);
    };
  }, [isOpen, currentMenuId]);

  const toggle = useCallback(() => {
    setIsOpen((prev) => {
      const newState = !prev;
      // Si estamos abriendo, notificar a otros menús
      if (newState) {
        window.dispatchEvent(new CustomEvent(MENU_OPEN_EVENT, { detail: currentMenuId }));
      }
      return newState;
    });
  }, [currentMenuId]);

  const close = useCallback(() => setIsOpen(false), []);
  const open = useCallback(() => {
    window.dispatchEvent(new CustomEvent(MENU_OPEN_EVENT, { detail: currentMenuId }));
    setIsOpen(true);
  }, [currentMenuId]);

  return {
    refs,
    floatingStyles,
    actualPlacement,
    isOpen,
    toggle,
    close,
    open,
    FloatingPortal,
  };
}
