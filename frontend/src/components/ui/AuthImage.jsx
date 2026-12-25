import React, { useEffect, useState } from 'react';
import { fetchBlobUrl } from '../../api/apiClient';

/**
 * Renders images stored behind authenticated `/api/uploads/*` routes by fetching
 * with the Authorization Bearer header and mounting an in-memory Object URL.
 */
export default function AuthImage({ src, alt = '', className = '', style, fallback = null }) {
  const [resolvedSrc, setResolvedSrc] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrlToRevoke = null;

    setFailed(false);

    if (!src) {
      setResolvedSrc(null);
      return undefined;
    }

    if (src.startsWith('data:') || src.startsWith('blob:')) {
      setResolvedSrc(src);
      return undefined;
    }

    fetchBlobUrl(src)
      .then((blobUrl) => {
        if (!active) {
          if (blobUrl && blobUrl.startsWith('blob:')) URL.revokeObjectURL(blobUrl);
          return;
        }
        objectUrlToRevoke = blobUrl;
        setResolvedSrc(blobUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (objectUrlToRevoke && objectUrlToRevoke.startsWith('blob:')) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [src]);

  if (failed || (!resolvedSrc && !src)) {
    return fallback;
  }

  if (!resolvedSrc) {
    return (
      <div
        className={`animate-pulse bg-slate-100 ${className}`}
        style={style}
        aria-label={alt}
      />
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className={className}
      style={style}
      onError={() => setFailed(true)}
    />
  );
}
