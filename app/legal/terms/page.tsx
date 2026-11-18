import type {Metadata} from 'next';
import LegalPage from '../LegalPage';

export const metadata: Metadata = {title: 'Terms · 810'};

// Draft for the beta. Must be reviewed by counsel before a public launch (see docs/BETA_PLAN.md).
export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use" updated="November 2026">
      <p>By using 810 you agree to these terms. 810 is in beta: things will change and may break.</p>

      <h2>Play money only</h2>
      <ul>
        <li>Gems are a free, play-money game currency. They have no cash value.</li>
        <li>Gems cannot be purchased, sold, transferred, withdrawn, or exchanged for money, prizes or anything of value.</li>
        <li>We may adjust, reset or remove Gems balances, for example to fix errors or at the end of the beta.</li>
      </ul>

      <h2>Eligibility</h2>
      <p>You must be 18 or older. One account per person.</p>

      <h2>How markets work</h2>
      <ul>
        <li>Each market asks whether a public social post reaches a stated count (views, likes...) by a stated time.</li>
        <li>Stakes go into a shared pool. If your side wins, you share the pool in proportion to your stake, minus the fees shown in the app.</li>
        <li>Multipliers shown before close are estimates; the payout is fixed when the market settles.</li>
        <li>The result comes from the post&apos;s public count at close, recorded with evidence. If the post is removed or made private, if only one side has stakes, or if we detect manipulation, the market is voided and every stake is refunded.</li>
      </ul>

      <h2>Fair play</h2>
      <p>
        Do not use multiple accounts, automate stakes, or try to influence a post&apos;s numbers to win a market (for example, buying
        views). We may void markets and close accounts involved.
      </p>

      <h2>Not affiliated</h2>
      <p>810 is not affiliated with or endorsed by TikTok, Instagram, YouTube, Twitch, X, or the creators whose public posts appear in markets.</p>

      <h2>No warranty</h2>
      <p>810 is provided as is, without warranties, to the extent the law allows.</p>
    </LegalPage>
  );
}
