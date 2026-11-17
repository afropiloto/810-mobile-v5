'use client';

import {Chrome, Ghost, Instagram, Music2, Zap} from 'lucide-react';
import type {SocialProvider} from '@/lib/parimutuel';

interface SocialBrandLogoProps {
  provider: SocialProvider;
  size?: 'sm' | 'md';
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
