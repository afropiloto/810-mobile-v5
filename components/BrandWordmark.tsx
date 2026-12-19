'use client';

import Image from 'next/image';

interface BrandWordmarkProps {
  size?: 'sm' | 'md' | 'lg';
  priority?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'h-[22px] w-[108px] sm:h-[26px] sm:w-[128px]',
  md: 'h-[32px] w-[157px]',
  lg: 'h-[40px] w-[196px]',
} as const;

export default function BrandWordmark({
  size = 'md',
  priority = false,
  className = '',
}: BrandWordmarkProps) {
  return (
    <span
      className={`relative block shrink-0 overflow-hidden bg-black ${SIZE_CLASSES[size]} ${className}`}
    >
      <Image
        src="/assets/aistudio/F426A63C-748A-4274-88DF-85598D56D613_a35f8cbe.png"
        alt="810"
        fill
        sizes={size === 'lg' ? '196px' : size === 'md' ? '157px' : '128px'}
        priority={priority}
        referrerPolicy="no-referrer"
        className="object-cover object-[50%_47.8%]"
      />
    </span>
  );
}

export function SpectrumRule({className = ''}: {className?: string}) {
  return (
    <div
      aria-hidden="true"
      className={`grid h-[2px] w-full grid-cols-5 overflow-hidden ${className}`}
    >
      <span className="bg-[#FEC70A]" />
      <span className="bg-[#FC7705]" />
      <span className="bg-[#ED0A2C]" />
      <span className="bg-[#D50385]" />
      <span className="bg-[#004ABA]" />
    </div>
  );
}
