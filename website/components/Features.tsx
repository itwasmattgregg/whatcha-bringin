export default function Features() {
  const features = [
    {
      emoji: '📱',
      title: 'Easy Invites',
      description:
        'Send invites via text message. No complicated sign-ups needed!',
    },
    {
      emoji: '🍽️',
      title: 'Item Coordination',
      description:
        "See who's bringing what at a glance. Claim items and add your own custom dishes.",
    },
    {
      emoji: '🎨',
      title: 'Custom Gatherings',
      description:
        'Create gatherings with custom names, images, dates, and locations.',
    },
    {
      emoji: '✨',
      title: 'Simple & Fun',
      description:
        'Designed to be whimsical and quippy—just like your gatherings should be!',
    },
  ];

  return (
    <section className="features">
      <div className="features-inner">
        <h2>Everything you need for the perfect potluck</h2>
        <div className="feature-grid">
          {features.map((feature, index) => (
            <article key={feature.title} className="feature-card">
              <div className="feature-index">
                <span>0{index + 1}</span>
                <span className="feature-emoji" aria-hidden="true">
                  {feature.emoji}
                </span>
              </div>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
