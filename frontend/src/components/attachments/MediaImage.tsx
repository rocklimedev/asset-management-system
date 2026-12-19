import { useState, type ImgHTMLAttributes } from 'react';
import { ImageOff } from 'lucide-react';

export function MediaImage({ src, alt, className, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const [failed, setFailed] = useState<string>();
  if (!src || src === failed)
    return (
      <ImageOff
        aria-label="Image unavailable"
        className={className + ' p-1 text-muted-foreground'}
      />
    );
  return (
    <img {...props} alt={alt} src={src} className={className} onError={() => setFailed(src)} />
  );
}
