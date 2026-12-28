import type { ReactNode } from "react";
import PersistentSeriePlayerProvider from "@/components/modulos/test/view_transitions_api/PersistentSeriePlayerProvider";

export default function ViewTransitionsApiLayout({ children }: { children: ReactNode }) {
  return <PersistentSeriePlayerProvider>{children}</PersistentSeriePlayerProvider>;
}
