"use client";

import { usePathname } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { DemoNotice } from "@/components/DemoNotice";
import { SiteFooter } from "@/components/SiteFooter";
import type { ReactNode } from "react";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isDashboard = pathname === "/account" || pathname?.startsWith("/admin");

  if (isDashboard) {
    return (
      <div
        className="dashboard-shell-container"
        style={{
          display: "flex",
          flexDirection: "column",
          minHeight: "100vh",
          width: "100%",
          maxWidth: "100%",
          margin: 0,
          padding: 0,
          overflowX: "hidden",
        }}
      >
        <SiteHeader isDashboard={true} />
        <main
          style={{
            flex: 1,
            width: "100%",
            maxWidth: "100%",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {children}
        </main>
      </div>
    );
  }

  return (
    <>
      <SiteHeader isDashboard={false} />
      <DemoNotice />
      <main className="shell page">{children}</main>
      <SiteFooter />
    </>
  );
}
