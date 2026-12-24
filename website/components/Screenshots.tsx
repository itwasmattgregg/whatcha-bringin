import Image from 'next/image';

export default function Screenshots() {
  const screenshots = [
    {
      src: '/demo_gatherings.png',
      title: 'Stay on top of every gathering',
      description:
        'View all of your upcoming events and key details in one place.',
    },
    {
      src: '/demo_create.png',
      title: 'Create gatherings in seconds',
      description:
        'Add the where and when, then invite your crew without juggling multiple apps.',
    },
    {
      src: '/demo_items.png',
      title: 'Track who’s bringing what',
      description:
        'Assign dishes, stop duplicates, and still give friends the freedom to spotlight their signature dishes.',
    },
    {
      src: '/demo_share.png',
      title: 'Share invites instantly',
      description: 'Send invites via text so friends can join in the app.',
    },
  ];

  return (
    <section className="screenshots">
      <div className="screenshots-inner">
        <h2>See it in action</h2>
        <p className="screenshots-lead">
          Real screenshots straight from the Watcha Bringin? app. See how easy
          it is to plan unforgettable potlucks without the spreadsheet headache.
        </p>
        <div className="shot-list">
          {screenshots.map((screenshot) => (
            <article key={screenshot.src} className="shot-row">
              <div className="shot-copy">
                <p>{screenshot.title}</p>
                <p>{screenshot.description}</p>
              </div>
              <div className="shot-phone-wrap">
                <div className="phone shot-phone">
                  <div className="phone-screen">
                    <Image
                      src={screenshot.src}
                      alt={screenshot.title}
                      fill
                      className="object-cover object-top"
                      sizes="(min-width: 768px) 250px, 72vw"
                      priority
                    />
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
