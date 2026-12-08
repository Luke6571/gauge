import { Suspense, type ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { SidebarDrawer } from "./SidebarDrawer";
import { UndoHost } from "./UndoHost";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[calc(100vh-64px)]">
      <SidebarDrawer
        sidebar={
          <Suspense fallback={<aside className="gauge-side" />}>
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
