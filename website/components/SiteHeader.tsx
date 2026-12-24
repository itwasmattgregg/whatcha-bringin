import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';

const LINKS = [
  { href: '/support', label: '🙋 Need Help?' },
  { href: '/donate', label: '☕ Support the developer' },
  { href: '/privacy', label: 'Privacy Policy' },
];

export default function SiteHeader() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <header className="site-header">
        <Link href="/" className="brand-lockup">
          <Image
            src="/favicon.png"
            alt=""
            width={42}
            height={42}
            className="brand-mark"
            priority
          />
          <span className="brand-name">Watcha Bringin?</span>
        </Link>
        <nav className="header-nav" aria-label="Site">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>
        <button
          type="button"
          className="menu-toggle"
          aria-expanded={open}
          aria-controls="mobile-drawer"
          onClick={() => setOpen((value) => !value)}
        >
          <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
          <span aria-hidden="true">{open ? '✕' : '☰'}</span>
        </button>
      </header>
      {open ? (
        <nav id="mobile-drawer" className="mobile-drawer" aria-label="Site">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </>
  );
}
