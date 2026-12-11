import { useState } from 'react';
import { Cpu } from 'lucide-react';

interface ProductImageProps {
  src: string;
  alt: string;
  title: string;
  category?: string;
  className?: string;
}

export function ProductImage({
  src,
  alt,
  title,
  category = 'Hardware',
  className = '',
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-[#EEF1F4] text-[#475569] p-6 select-none ${className}`}
        aria-label={alt}
      >
        <div className="w-12 h-12 rounded-xl border border-[#CBD5E1] bg-white flex items-center justify-center mb-3">
          <Cpu className="w-6 h-6 text-[#0F172A]" strokeWidth={1.5} />
        </div>
        <span className="text-xs font-medium tracking-wide text-[#64748B]">{category}</span>
        <span className="text-sm font-semibold text-[#0F172A] text-center mt-1 line-clamp-2 max-w-[200px]">
          {title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
