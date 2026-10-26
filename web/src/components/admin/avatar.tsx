'use client';

import Image from 'next/image';
import { useState } from 'react';

function imageSource(src?: string): string {
  const value = src?.trim();
  if (!value) return '';
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
      ? url.href
      : '';
  } catch {
    return '';
  }
}

export function Avatar({ src, name, size = 36 }: { src?: string; name: string; size?: number }) {
  const imageSrc = imageSource(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const initial = name.trim().split(/\s+/).at(-1)?.charAt(0).toUpperCase() || '?';

  if (!imageSrc || failedSrc === imageSrc) {
    return (
      <span
        role="img"
        aria-label={name ? `Ảnh đại diện của ${name}` : 'Ảnh đại diện'}
        className="grid shrink-0 place-items-center rounded-full bg-sky-100 text-xs font-bold text-sky-700"
        style={{ height: size, width: size }}
      >
        {initial}
      </span>
    );
  }

  return (
    <Image
      key={imageSrc}
      alt={name}
      className="shrink-0 rounded-full object-cover"
      height={size}
      width={size}
      style={{ height: size, width: size }}
      src={imageSrc}
      unoptimized
      onError={() => setFailedSrc(imageSrc)}
    />
  );
}
