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
    <div className="flex h-dvh flex-col">
      <AppHeader onSearch={() => setSearchOpen(true)} />
      <Outlet />
      <CommandMenu open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
