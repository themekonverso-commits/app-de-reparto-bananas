"use client"; // Los límites de error tienen que ser componentes de cliente.

import { useEffect } from "react";
import { ErrorCard } from "@/components/ErrorPanel";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1">
      <ErrorCard error={error} onRetry={retry} />
    </main>
  );
}
