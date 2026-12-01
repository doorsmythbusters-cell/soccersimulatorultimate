import { useEffect, useRef, useState } from "react";

/** Stable layout slot; the image inside keeps its own intrinsic proportions. */
export function Flag({ src, alt = "", className = "", loading }: {
  src: string; alt?: string; className?: string; loading?: "lazy" | "eager";
}) {
  const [dimensions, setDimensions] = useState({ src, ratio: 1.5 });
  const imageRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0 && image.naturalHeight > 0) {
      setDimensions({ src, ratio: image.naturalWidth / image.naturalHeight });
    }
  }, [src]);
  const ratio = dimensions.src === src ? dimensions.ratio : 1.5;
  const irregular = /\/np\.png|x-ohio|Flag_of_Ohio|Flag_of_Nepal/.test(src);
  return (
    <span className={`sim-flag ${className}`} data-irregular={irregular}>
      <span className="sim-flag-surface" style={{ "--flag-ratio": ratio, "--flag-mask": `url(${JSON.stringify(src)})` } as React.CSSProperties}>
      <img ref={imageRef} src={src} alt={alt} loading={loading}
        onLoad={(event) => {
          const image = event.currentTarget;
          if (image.naturalWidth > 0 && image.naturalHeight > 0) setDimensions({ src, ratio: image.naturalWidth / image.naturalHeight });
        }} />
      </span>
    </span>
  );
}