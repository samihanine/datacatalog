import { RouterProvider } from "@tanstack/react-router";
import { CatalogProvider } from "@/catalog/catalog-context";
import { Toaster } from "@/components/ui/sonner";
import { router } from "@/router";

export function App() {
  return (
    <CatalogProvider>
      <RouterProvider router={router} />
      <Toaster richColors position="bottom-right" />
    </CatalogProvider>
  );
}
