"use client";

import Image from "next/image";
import { useState } from "react";

import { ImageLightbox } from "@/components/ui/ImageLightbox";

/**
 * Clickable image wrapper that opens the shared `ImageLightbox` modal on
 * click so banners, covers, and artwork can be inspected full-screen.
 */
export function LightboxImage({
  src,
  alt,
  width,
  height,
  className = "",
  label = "View full image",
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        className="block w-full cursor-zoom-in text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70"
      >
        <Image
          src={src}
          alt={alt}
          width={width}
          height={height}
          unoptimized
          className={className}
        />
      </button>
      {open ? (
        <ImageLightbox
          images={[src]}
          index={0}
          onClose={() => setOpen(false)}
          onNavigate={() => {}}
        />
      ) : null}
    </>
  );
}
