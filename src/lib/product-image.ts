/** Preserve signed access and let the storage service resize existing photos. */
export function productImageUrl(src: string | undefined, width: number): string | undefined {
  if (!src) return src;
  try {
    const url = new URL(src);
    if (!url.pathname.includes('/storage/v1/object/sign/listing-images/') && !url.pathname.includes('/storage/v1/object/public/listing-images/')) return src;
    url.pathname = url.pathname.replace('/storage/v1/object/', '/storage/v1/render/image/');
    url.searchParams.set('width', String(width));
    url.searchParams.set('quality', '65');
    url.searchParams.set('resize', 'contain');
    return url.toString();
  } catch { return src; }
}

export function productImageSrcSet(src: string | undefined): string | undefined {
  if (!src || productImageUrl(src, 320) === src) return undefined;
  return [160, 320, 480, 768, 1024].map(width => `${productImageUrl(src, width)} ${width}w`).join(', ');
}