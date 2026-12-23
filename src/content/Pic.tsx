/** A picture's file name ends in its size: "sunset-k3f9_1600x900.webp". Wide ones also have a small copy ending "_s". */
const NAME = /_(\d{1,5})x(\d{1,5})\.(webp|png|jpg|gif|avif)$/;
export const goodPicture = (v: string) => v === "" || /^[a-z0-9-]{1,60}_\d{1,5}x\d{1,5}\.(webp|png|jpg|gif|avif)$/.test(v);
export const mediaUrl = (name: string) => `/media/${name}`;
export const sizeOf = (name: string) => { const m = NAME.exec(name); return m ? { w: +m[1], h: +m[2] } : null; };
export const SMALL = 900;
export const smallOf = (name: string) => name.replace(/\.(\w+)$/, "_s.$1");

export function Pic({ src, alt = "", className, sizes = "100vw", eager }: { src: string; alt?: string; className?: string; sizes?: string; eager?: boolean }) {
  if (!src) return null;
  const s = sizeOf(src);
  return <img className={className} src={mediaUrl(src)} alt={alt} width={s?.w} height={s?.h} sizes={s && s.w > SMALL ? sizes : undefined} srcSet={s && s.w > SMALL ? `${mediaUrl(smallOf(src))} ${SMALL}w, ${mediaUrl(src)} ${s.w}w` : undefined} loading={eager ? "eager" : "lazy"} decoding="async" fetchPriority={eager ? "high" : undefined} draggable={false} />;
}
