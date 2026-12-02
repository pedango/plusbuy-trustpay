export function ProductMedia({
  imageUrl,
  colorHex,
  name,
  className,
  fit = "cover",
  placeholderLabel = false,
}: {
  imageUrl?: string | null;
  colorHex: string;
  name: string;
  className: string;
  fit?: "cover" | "contain";
  placeholderLabel?: boolean;
}) {
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={name}
        className={`${className} ${fit === "contain" ? "object-contain" : "object-cover"}`}
      />
    );
  }

  return (
    <div
      className={`${className} product-placeholder`}
      role="img"
      aria-label={name}
    >
      <span className="product-placeholder-swatch" style={{ background: colorHex }} />
      {placeholderLabel ? <span className="product-placeholder-label">No photo yet</span> : null}
    </div>
  );
}
