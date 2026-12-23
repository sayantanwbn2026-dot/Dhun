declare module "virtual:words" {
  /** Every one of the site's own words, by the file they are written in (vite.config.ts). */
  const words: { file: string; words: string[] }[];
  export default words;
}
