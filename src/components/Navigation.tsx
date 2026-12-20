"use client";
import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Target, ChartColumn, Users, Settings } from "lucide-react";

const tabs = [
  { href: "/", label: "Puan", Icon: Target },
  { href: "/hafta/guncel/rapor", label: "Rapor", Icon: ChartColumn },
  { href: "/ogrenciler", label: "Öğrenciler", Icon: Users },
  { href: "/ayarlar", label: "Ayarlar", Icon: Settings },
];

export function Navigation() {
  return (
    <Suspense fallback={<Tabs />}>
      <CurrentTabs />
    </Suspense>
  );
}

function CurrentTabs() {
  return <Tabs section={usePathname().split("/")[1]} />;
}

function Tabs({ section }: { section?: string }) {
  return (
    <nav className="app-tabs" aria-label="Ana menü">
      {tabs.map(({ href, label, Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={section === href.split("/")[1] ? "page" : undefined}
        >
          <Icon size={21} aria-hidden="true" />
          <span>
            {label}
            {href === "/" && <span className="desktop-label"> Girişi</span>}
          </span>
        </Link>
      ))}
    </nav>
  );
}
