import type {Metadata} from 'next';
import LegalPage from '../LegalPage';

export const metadata: Metadata = {title: 'Privacy · 810'};

// Draft for the beta. Must be reviewed by counsel before a public launch (see docs/BETA_PLAN.md).
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="November 2026">
      <p>810 is a play-money game. This page explains what we collect, why, and how to delete it.</p>

      <h2>What we collect</h2>
      <ul>
        <li>Your sign-in identity from our login provider, Privy (an account ID, and the email or Apple/Google account you sign in with).</li>
        <li>Your 810 handle, which you can change.</li>
        <li>Your activity in the game: Gems balance, daily claims, the markets you call and the results.</li>
        <li>Basic technical logs (such as IP address and device type) kept by our hosting providers for security and debugging.</li>
      </ul>

      <h2>What we do not do</h2>
      <ul>
        <li>We do not sell your personal data.</li>
        <li>We do not take payments. Gems cannot be bought, sold, withdrawn or exchanged for money.</li>
        <li>We do not show advertising based on your data.</li>
      </ul>

      <h2>Who processes it</h2>
      <ul>
        <li>Privy (sign-in).</li>
        <li>Supabase (database) and Vercel (hosting).</li>
      </ul>

      <h2>What others can see</h2>
      <p>Your handle and your net Gems result can appear on the public leaderboard. Market totals are public; individual stakes are not.</p>

      <h2>Deleting your account</h2>
      <p>
        In the app, open your account and choose Delete account. Your handle and sign-in link are erased immediately and you can no
        longer sign in to that account. Game records (stakes and results) stay, detached from you, because they are part of
        each market&apos;s settled totals. Your Gems are forfeited.
      </p>

      <h2>Children</h2>
      <p>810 is for people aged 18 and over.</p>
    </LegalPage>
  );
}
