import { AppShell } from "@/components/shell/AppShell";

/** Every screen of the application renders inside the shell (sidebar, top bar, status strip). */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
