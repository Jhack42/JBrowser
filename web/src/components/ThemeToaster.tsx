"use client";

import { Toaster } from "sonner";
import { Toaster as SileoToaster } from "sileo";
import { useTheme } from "next-themes";

export function ThemeToaster() {
  const { theme, resolvedTheme } = useTheme();
  // Sileo maps "light" to a dark fill and "dark" to a light fill.
  const sileoTheme = resolvedTheme === "light" ? "dark" : "light";

  return (
    <>
    <Toaster
      position="top-right"
      richColors
      closeButton
      expand={true}
      visibleToasts={10}
      theme={theme as "light" | "dark" | "system"}
    />
      <SileoToaster position="top-right" theme={sileoTheme} />
    </>
  );
}
