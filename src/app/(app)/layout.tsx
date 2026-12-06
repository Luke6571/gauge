import { AppShell } from "@/components/AppShell";

/** The pages beside the particle sidebar. A layout stays mounted between them, so the sidebar loads once instead of on every click. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>;
}
