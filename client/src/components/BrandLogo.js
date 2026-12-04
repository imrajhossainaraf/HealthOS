import Image from "next/image";

export const BRAND_LOGO_SRC = "/images/healthore-logo.png";
export const BRAND_LOGO_WIDTH = 64;
export const BRAND_LOGO_HEIGHT = 59;

export default function BrandLogo({
  alt = "",
  className = "h-7 w-auto shrink-0 object-contain",
  preload = false,
}) {
  return (
    <Image
      src={BRAND_LOGO_SRC}
      alt={alt}
      width={BRAND_LOGO_WIDTH}
      height={BRAND_LOGO_HEIGHT}
      sizes="64px"
      preload={preload}
      className={className}
    />
  );
}
