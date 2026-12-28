import { ViewTransitions } from "next-view-transitions";
import PersistentSeriePlayerProvider from "@/components/modulos/test/next-view-transitions/PersistentSeriePlayerProvider";

export default function NextViewTransitionsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ViewTransitions>
      <PersistentSeriePlayerProvider>{children}</PersistentSeriePlayerProvider>
    </ViewTransitions>
  );
}
