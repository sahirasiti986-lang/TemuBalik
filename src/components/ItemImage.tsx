import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { PLACEHOLDER_IMAGE, safeImageSrc } from '../lib/format.ts';

interface ItemImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
}

export function ItemImage({ src, alt, className = '' }: ItemImageProps) {
  const [stage, setStage] = useState<'primary' | 'placeholder' | 'icon'>(
    src ? 'primary' : 'placeholder'
  );

  if (stage === 'icon') {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-400 ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageOff className="w-7 h-7 mb-1.5" strokeWidth={1.5} />
        <span className="text-xs font-medium text-slate-500">Foto belum tersedia</span>
      </div>
    );
  }

  const currentSrc = stage === 'primary' ? safeImageSrc(src) : PLACEHOLDER_IMAGE;

  return (
    <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
      <img
        src={currentSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => {
          setStage((prev) => (prev === 'primary' ? 'placeholder' : 'icon'));
        }}
        className="w-full h-full object-cover"
      />
      {!src && (
        <span className="sr-only">Menggunakan gambar placeholder standar</span>
      )}
    </div>
  );
}
