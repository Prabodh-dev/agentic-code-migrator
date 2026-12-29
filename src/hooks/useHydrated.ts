"use client";

import { useEffect, useState } from "react";
import { useMigrationStore } from "@/store/migrationStore";

/**
 * Restores the saved session once and reports when it is safe to read it.
 */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const restore = async () => {
      if (!useMigrationStore.persist.hasHydrated()) {
        await useMigrationStore.persist.rehydrate();
      }
      setHydrated(true);
    };
    void restore();
  }, []);

  return hydrated;
}
