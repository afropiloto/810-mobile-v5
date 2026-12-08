'use client';

import {
  Activity,
  Apple,
  AudioLines,
  Chrome,
  Clapperboard,
  Ghost,
  Instagram,
  Mail,
  Music2,
  Podcast,
  Radio,
  Shirt,
  ShoppingBag,
  Ticket,
  Tv,
  Twitch,
  Youtube,
  Zap,
} from 'lucide-react';
import type {AttentionMarket, SocialProvider} from '@/lib/parimutuel';

interface SocialBrandLogoProps {
  provider: SocialProvider;
  size?: 'sm' | 'md';
}

export function HostSourceLogo({
  source,
}: {
  source: AttentionMarket['socialSource'];
}) {
  const baseClass =
    'flex h-5 w-5 shrink-0 items-center justify-center rounded-md';

  if (source === 'YouTube Shorts') {
    return (
      <span
        title="Hosted on YouTube Shorts"
        aria-label="Hosted on YouTube Shorts"
        className={`${baseClass} bg-[#FF0000] text-white`}
      >
        <Youtube className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (source === 'IG Reels') {
    return (
      <span
        title="Hosted on IG Reels"
        aria-label="Hosted on IG Reels"
        className={`${baseClass} bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 text-white`}
      >
        <Instagram className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (source === 'Snapchat') {
    return (
      <span
        title="Hosted on Snapchat"
        aria-label="Hosted on Snapchat"
        className={`${baseClass} bg-[#FFFC00] text-zinc-950`}
      >
        <Ghost className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (source === 'Substack') {
    return (
      <span
        title="Hosted on Substack"
        aria-label="Hosted on Substack"
        className={`${baseClass} bg-[#FF6719] text-white`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M4 4h16v2.2H4V4zm0 4.2h16v2.2H4V8.2zm0 4.2h16V21l-8-4.5L4 21v-8.6z" />
        </svg>
      </span>
    );
  }

  if (source === 'Twitch Clip') {
    return (
      <span
        title="Hosted on Twitch Clip"
        aria-label="Hosted on Twitch Clip"
        className={`${baseClass} bg-[#9146FF] text-white`}
      >
        <Twitch className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (source === 'Spotify') {
    return (
      <span
        title="Hosted on Spotify"
        aria-label="Hosted on Spotify"
        className={`${baseClass} bg-[#1DB954] text-zinc-950`}
      >
        <Podcast className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (source === 'Shopify') {
    return (
      <span
        title="Tracked via Shopify Store"
        aria-label="Tracked via Shopify Store"
        className={`${baseClass} bg-[#95BF47] text-zinc-950`}
      >
        <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (source === 'StockX') {
    return (
      <span
        title="Tracked via StockX"
        aria-label="Tracked via StockX"
        className={`${baseClass} bg-[#006340] text-white`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M5 5l14 14M19 5L5 19" />
        </svg>
      </span>
    );
  }

  if (source === 'Fanatics') {
    return (
      <span
        title="Tracked via Fanatics Drop"
        aria-label="Tracked via Fanatics Drop"
        className={`${baseClass} bg-[#E31837] text-white`}
      >
        <Shirt className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (source === 'Live Nation') {
    return (
      <span
        title="Tracked via Live Nation Presale"
        aria-label="Tracked via Live Nation Presale"
        className={`${baseClass} bg-[#E21836] text-white`}
      >
        <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (source === 'Live Stream') {
    return (
      <span
        title="Tracked via Live Stream"
        aria-label="Tracked via Live Stream"
        className={`${baseClass} bg-[#9146FF] text-white`}
      >
        <Radio className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (source === 'Ticket Drop') {
    return (
      <span
        title="Tracked via Ticket Queue"
        aria-label="Tracked via Ticket Queue"
        className={`${baseClass} bg-[#026CDF] text-white`}
      >
        <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (source === 'Netflix') {
    return (
      <span
        title="Tracked via Netflix Top 10"
        aria-label="Tracked via Netflix Top 10"
        className={`${baseClass} bg-[#E50914] text-white`}
      >
        <Tv className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (source === 'Box Office') {
    return (
      <span
        title="Tracked via Box Office"
        aria-label="Tracked via Box Office"
        className={`${baseClass} bg-amber-400 text-zinc-950`}
      >
        <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (source === 'Shazam') {
    return (
      <span
        title="Tracked via Shazam Charts"
        aria-label="Tracked via Shazam Charts"
        className={`${baseClass} bg-[#0088FF] text-white`}
      >
        <AudioLines className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (source === 'SNKRS') {
    return (
      <span
        title="Tracked via SNKRS Drop"
        aria-label="Tracked via SNKRS Drop"
        className={`${baseClass} bg-zinc-100 text-zinc-950`}
      >
        <Zap className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  if (source === 'WHOOP Live') {
    return (
      <span
        title="Tracked via WHOOP Biometrics API"
        aria-label="Tracked via WHOOP Biometrics API"
        className={`${baseClass} bg-zinc-950 text-[#00F0B5] border border-[#00F0B5]/60`}
      >
        <Activity className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  return (
    <span
      title="Hosted on TikTok"
      aria-label="Hosted on TikTok"
      className={`${baseClass} bg-zinc-950 text-white border border-cyan-400/70`}
    >
      <Music2 className="h-3 w-3" aria-hidden="true" />
    </span>
  );
}

export default function SocialBrandLogo({
  provider,
  size = 'md',
}: SocialBrandLogoProps) {
  const boxClass =
    size === 'sm'
      ? 'flex h-6 w-6 shrink-0 items-center justify-center rounded-md'
      : 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg';

  const iconClass = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';

  if (provider === 'Apple') {
    return (
      <span className={`${boxClass} bg-white text-zinc-950`}>
        <Apple className={iconClass} aria-hidden="true" />
      </span>
    );
  }

  if (provider === 'Email') {
    return (
      <span className={`${boxClass} bg-[#FEC70A] text-black`}>
        <Mail className={iconClass} aria-hidden="true" />
      </span>
    );
  }

  if (provider === 'Snapchat') {
    return (
      <span className={`${boxClass} bg-[#FFFC00] text-zinc-950`}>
        <Ghost className={iconClass} aria-hidden="true" />
      </span>
    );
  }

  if (provider === 'Instagram') {
    return (
      <span
        className={`${boxClass} bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 text-white`}
      >
        <Instagram className={iconClass} aria-hidden="true" />
      </span>
    );
  }

  if (provider === 'Google') {
    return (
      <span className={`${boxClass} bg-white text-zinc-900`}>
        <Chrome className={iconClass} aria-hidden="true" />
      </span>
    );
  }

  if (provider === 'Whop') {
    return (
      <span className={`${boxClass} bg-[#FA4616] text-white`}>
        <Zap className={iconClass} aria-hidden="true" />
      </span>
    );
  }

  return (
    <span
      className={`${boxClass} bg-zinc-950 text-white border border-cyan-400/60`}
    >
      <Music2 className={iconClass} aria-hidden="true" />
    </span>
  );
}
