import { useSyncExternalStore } from 'react';

type ExtendedWindow = Window & {
  MSStream?: unknown;
  opera?: string;
};

type StoreTarget = {
  url: string;
  label: string;
} | null;

const APP_STORE_URL = 'https://apps.apple.com/app/watcha-bringin';
const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.watchabringin';

let cachedClientTarget: StoreTarget | undefined;

function subscribe() {
  return () => {};
}

function getServerTarget(): StoreTarget {
  return null;
}

function getClientTarget(): StoreTarget {
  if (cachedClientTarget !== undefined) {
    return cachedClientTarget;
  }

  const extendedWindow = window as ExtendedWindow;
  const userAgent =
    navigator.userAgent || navigator.vendor || extendedWindow.opera || '';

  if (/iPad|iPhone|iPod/.test(userAgent) && !extendedWindow.MSStream) {
    cachedClientTarget = { url: APP_STORE_URL, label: 'Download on App Store' };
  } else if (/android/i.test(userAgent)) {
    cachedClientTarget = {
      url: PLAY_STORE_URL,
      label: 'Download on Google Play',
    };
  } else {
    cachedClientTarget = null;
  }

  return cachedClientTarget;
}

export default function DownloadCtas({ id }: { id?: string }) {
  const target = useSyncExternalStore(
    subscribe,
    getClientTarget,
    getServerTarget
  );

  return (
    <div id={id}>
      {target ? (
        <a href={target.url} className="btn-store btn-store-single">
          {target.label}
        </a>
      ) : (
        <div className="cta-row">
          <a href={APP_STORE_URL} className="btn-store btn-store-ios">
            Download on App Store
          </a>
          <a href={PLAY_STORE_URL} className="btn-store btn-store-android">
            Get it on Google Play
          </a>
        </div>
      )}
    </div>
  );
}
