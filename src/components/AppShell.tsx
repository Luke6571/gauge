import { Suspense, type ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { SidebarDrawer } from "./SidebarDrawer";
import { UndoHost } from "./UndoHost";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[calc(100vh-56px)]">
      <SidebarDrawer
        sidebar={
          <Suspense fallback={<aside className="w-64 shrink-0 border-r border-[var(--border)] bg-[var(--bg)]" />}>
            <Sidebar />
          </Suspense>
        }
      >
        {children}
      </SidebarDrawer>
      <UndoHost />
    </div>
  );
}
