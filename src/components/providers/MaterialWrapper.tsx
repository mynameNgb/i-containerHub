'use client';

import { useEffect } from 'react';

export function MaterialWrapper({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Check if Material Design Lite is loaded
    if (typeof window !== 'undefined' && (window as any).componentHandler) {
      (window as any).componentHandler.upgradeDom();
    }
  }, []);

  return <>{children}</>;
}
