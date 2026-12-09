import AttentionMarketsApp from '@/components/AttentionMarketsApp';

export default function HomePage() {
  return (
    <>
      {/* Crawlable text for search engines; the app below renders client-side. */}
      <section className="sr-only">
        <h1>810 — Predict what goes viral</h1>
        <p>
          810 is a free-to-play mobile app for social attention markets: swipe
          through live predictions on whether creators, athletes, events and
          brands will hit viral view, like and share targets, and lock in YES
          or NO with ATTN coins.
        </p>
        <p>
          Markets cover trending culture, athletes, NIL, creators, events and
          brands across TikTok, Instagram Reels, YouTube Shorts, WHOOP and
          Strava.
        </p>
      </section>
      <AttentionMarketsApp />
    </>
  );
}
