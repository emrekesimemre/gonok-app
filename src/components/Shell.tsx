import { PullToRefresh } from "./PullToRefresh";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { Brand } from "./Brand";
import { Navigation } from "./Navigation";
import { getLogo } from "@/lib/logo";

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell">
      <div className="app-scroll">
        <header className="app-header">
          <div className="header-inner">
            <Link className="brand" href="/">
              <Brand logo={getLogo()} />
              GÖNOK
            </Link>
            <Navigation />
            <form action="/api/auth/logout" method="post">
              <button className="btn-ghost">
                <LogOut size={17} />
                Çıkış
              </button>
            </form>
          </div>
        </header>
        <PullToRefresh>{children}</PullToRefresh>
      </div>
      <Navigation />
    </div>
  );
}
