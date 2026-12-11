import { Suspense } from "react";
import RoutePlanner from "@/components/RoutePlanner";

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex w-full max-w-md flex-1 items-center justify-center p-6 text-sm text-neutral-500">
          Cargando tu ruta…
        </main>
      }
    >
      <RoutePlanner />
    </Suspense>
  );
}
