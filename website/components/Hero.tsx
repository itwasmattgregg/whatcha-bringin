import Image from 'next/image';
import Link from 'next/link';
import DownloadCtas from './DownloadCtas';

export default function Hero() {
  return (
    <section className="hero">
      <div className="reveal">
        <h1 className="hero-title">
          Watcha Bringin? <em>🎉</em>
        </h1>
        <p className="hero-lead">
          Plan perfect potluck gatherings with friends. No more duplicate dishes,
          no more confusion—just good food and great times.
        </p>
        <p className="hero-sub">
          Coordinate who&apos;s bringing what, send invites via text, and make
          every gathering a delicious success!
        </p>
        <DownloadCtas id="download" />
        <div className="hero-links">
          <Link href="/support">🙋 Need Help?</Link>
          <Link href="/donate">☕ Support the developer</Link>
          <Link href="/privacy">Privacy Policy</Link>
        </div>
      </div>

      <div className="hero-stage reveal delay-2" aria-hidden="true">
        <div className="phone phone-a">
          <div className="phone-screen">
            <Image
              src="/demo_gatherings.png"
              alt=""
              fill
              className="object-cover object-top"
              sizes="220px"
              priority
            />
          </div>
        </div>
        <div className="phone phone-b">
          <div className="phone-screen">
            <Image
              src="/demo_items.png"
              alt=""
              fill
              className="object-cover object-top"
              sizes="220px"
              priority
            />
          </div>
        </div>
        <div className="table-card">
          <p className="dish">
            <span>Main dish</span>
            <span>Tap to claim</span>
          </p>
          <p className="dish">
            <span>Side dish</span>
            <span className="claimed">Claimed by you</span>
          </p>
          <p className="dish">
            <span>Drinks</span>
            <span>Tap to claim</span>
          </p>
        </div>
      </div>
    </section>
  );
}
