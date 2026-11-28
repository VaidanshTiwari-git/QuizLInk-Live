import React, { useEffect, useState } from 'react';
import { normalizeImageUrl } from '../utils/format';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  onLoadSuccess?: () => void;
  onLoadError?: () => void;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  onLoadSuccess,
  onLoadError,
}) => {
  const normalized = normalizeImageUrl(src || '');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [normalized]);

  if (!normalized || failed) {
    return null;
  }

  return (
    <img
      src={normalized}
      alt={alt}
      referrerPolicy="no-referrer"
      onLoad={() => onLoadSuccess?.()}
      onError={() => {
        setFailed(true);
        onLoadError?.();
      }}
      className={className}
    />
  );
};
