import type { PhotoGuide } from '../photoGuides';

// The worker reuses the full offline image if present. Online, request only a small preview.
export function PhotoPreview({ photo }: { photo: PhotoGuide }) {
  const source = photo.source!;
  const preview = photo.credit ? source.replace('/gallery/', '/gallery-preview/') : source;
  return (
    <img
      key={photo.id}
      src={preview}
      loading="lazy"
      decoding="async"
      alt=""
      onError={(e) => {
        if (e.currentTarget.getAttribute('src') !== source) e.currentTarget.src = source;
      }}
    />
  );
}
