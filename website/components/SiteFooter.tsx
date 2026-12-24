import Link from 'next/link';
import DownloadCtas from './DownloadCtas';

export default function SiteFooter() {
  return (
    <footer className="close-band">
      <div className="close-panel">
        <h2>Watcha Bringin? 🎉</h2>
        <p className="hero-sub">
          Coordinate who&apos;s bringing what, send invites via text, and make
          every gathering a delicious success!
        </p>
        <DownloadCtas />
        <div className="hero-links">
          <Link href="/support">🙋 Need Help?</Link>
          <Link href="/donate">☕ Support the developer</Link>
          <Link href="/privacy">Privacy Policy</Link>
        </div>
      </div>
    </footer>
  );
}
