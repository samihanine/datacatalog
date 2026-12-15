import { Outlet } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { AppHeader } from "@/components/catalog/app-header";
import { CommandMenu } from "@/components/catalog/command-menu";
import { StartScreen } from "@/components/catalog/start-screen";

export function RootLayout() {
  const { status } = useCatalog();
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (status !== "ready") return <StartScreen />;

  return (
    <div className="flex h-dvh flex-col p-2 sm:p-3 lg:p-4">
      <div className="bg-background flex min-h-0 flex-1 flex-col overflow-hidden rounded-[28px] border shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_40px_-12px_rgba(0,0,0,0.12)]">
        <AppHeader onSearch={() => setSearchOpen(true)} />
        <Outlet />
      </div>
      <CommandMenu open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
