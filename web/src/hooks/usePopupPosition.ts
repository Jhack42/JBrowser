"use client";

import { useFloating, flip, shift, offset, autoUpdate, Placement } from "@floating-ui/react-dom";
import { FloatingPortal } from "@floating-ui/react";
import { useEffect, useState, RefObject, useCallback } from "react";

interface UsePopupPositionOptions {
  anchorRef?: RefObject<HTMLElement | null>;
  placement?: Placement;
  isOpen: boolean;
}

export function usePopupPosition({
  anchorRef,
  placement = "right-start",
  isOpen,
}: UsePopupPositionOptions) {
  const [mounted, setMounted] = useState(false);

  const {
    refs,
    floatingStyles,
    update,
  } = useFloating({
    placement,
    middleware: [
      offset(8), // espacio entre ancla y popup
      flip({
        fallbackPlacements: ["left-start", "bottom-start", "top-start"],
      }),
      shift({
        padding: 16, // padding del viewport
      }),
    ],
  });

  // Sync with external anchorRef
  useEffect(() => {
    if (anchorRef?.current) {
      refs.setReference(anchorRef.current);
    }
  }, [anchorRef, refs]);

  useEffect(() => {
    if (!isOpen || !refs.reference.current || !refs.floating.current) return;

    return autoUpdate(refs.reference.current, refs.floating.current, update, {
      ancestorScroll: true,
      ancestorResize: true,
      elementResize: true,
      animationFrame: true,
    });
  }, [isOpen, refs.reference, refs.floating, update]);

  // ResizeObserver para detectar cambios de tamaño del contenido
  useEffect(() => {
    if (!isOpen || !refs.floating.current) return;

    const resizeObserver = new ResizeObserver(() => {
      update();
    });

    resizeObserver.observe(refs.floating.current);

    return () => {
      resizeObserver.disconnect();
    };
  }, [isOpen, refs.floating, update]);

  // Mount animation
  useEffect(() => {
    if (isOpen) {
      setMounted(true);
    } else {
      const timer = setTimeout(() => setMounted(false), 100);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  return {
    refs,
    floatingStyles,
    mounted,
    FloatingPortal,
  };
}
