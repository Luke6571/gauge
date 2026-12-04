import { Suspense, type ReactNode } from "react";
import { Sidebar } from "./Sidebar";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="light-surface flex min-h-[calc(100vh-56px)]">
      <Suspense fallback={<aside className="w-64 shrink-0 border-r bg-neutral-50" />}>
        <Sidebar />
      </Suspense>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
