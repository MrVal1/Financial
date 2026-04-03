'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function TopNav() {
  const pathname = usePathname();

  return (
    <nav className="top-nav">
      <Link href="/" className={`nav-link ${pathname === '/' ? 'active' : ''}`}>
        🍿 Mon Portefeuille
      </Link>
      <Link href="/markets" className={`nav-link ${pathname === '/markets' ? 'active' : ''}`}>
        🌍 Marchés
      </Link>
    </nav>
  );
}
