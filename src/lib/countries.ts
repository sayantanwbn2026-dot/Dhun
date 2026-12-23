/** Every country, with its phone code. Names come from the browser, in English. */
const RAW = "AF93 AL355 DZ213 AS1684 AD376 AO244 AI1264 AG1268 AR54 AM374 AW297 AU61 AT43 AZ994 BS1242 BH973 BD880 BB1246 BY375 BE32 BZ501 BJ229 BM1441 BT975 BO591 BA387 BW267 BR55 VG1284 BN673 BG359 BF226 BI257 KH855 CM237 CA1 CV238 KY1345 CF236 TD235 CL56 CN86 CO57 KM269 CG242 CD243 CK682 CR506 CI225 HR385 CU53 CW599 CY357 CZ420 DK45 DJ253 DM1767 DO1 EC593 EG20 SV503 GQ240 ER291 EE372 SZ268 ET251 FK500 FO298 FJ679 FI358 FR33 GF594 PF689 GA241 GM220 GE995 DE49 GH233 GI350 GR30 GL299 GD1473 GP590 GU1671 GT502 GG44 GN224 GW245 GY592 HT509 HN504 HK852 HU36 IS354 IN91 ID62 IR98 IQ964 IE353 IM44 IL972 IT39 JM1876 JP81 JE44 JO962 KZ7 KE254 KI686 XK383 KW965 KG996 LA856 LV371 LB961 LS266 LR231 LY218 LI423 LT370 LU352 MO853 MG261 MW265 MY60 MV960 ML223 MT356 MH692 MQ596 MR222 MU230 YT262 MX52 FM691 MD373 MC377 MN976 ME382 MS1664 MA212 MZ258 MM95 NA264 NR674 NP977 NL31 NC687 NZ64 NI505 NE227 NG234 NU683 KP850 MK389 MP1670 NO47 OM968 PK92 PW680 PS970 PA507 PG675 PY595 PE51 PH63 PL48 PT351 PR1 QA974 RE262 RO40 RU7 RW250 WS685 SM378 ST239 SA966 SN221 RS381 SC248 SL232 SG65 SX1721 SK421 SI386 SB677 SO252 ZA27 KR82 SS211 ES34 LK94 BL590 SH290 KN1869 LC1758 MF590 PM508 VC1784 SD249 SR597 SE46 CH41 SY963 TW886 TJ992 TZ255 TH66 TL670 TG228 TK690 TO676 TT1868 TN216 TR90 TM993 TC1649 TV688 VI1340 UG256 UA380 AE971 GB44 US1 UY598 UZ998 VU678 VA39 VE58 VN84 WF681 YE967 ZM260 ZW263";
const names = new Intl.DisplayNames("en", { type: "region" });
export type Country = { code: string; name: string; dial: string };
export const COUNTRIES: Country[] = RAW.split(" ").map((c) => ({ code: c.slice(0, 2), dial: `+${c.slice(2)}`, name: names.of(c.slice(0, 2)) ?? c.slice(0, 2) })).sort((a, b) => a.name.localeCompare(b.name));
export const countryOf = (code: string | null) => COUNTRIES.find((c) => c.code === code);

/** Turns what people type into +and digits: spaces, brackets, 00 and a leading zero all work. */
export function phoneOf(typed: string, dial: string) {
  const t = typed.trim(), d = t.replace(/\D/g, "");
  if (t.startsWith("+")) return `+${d}`;
  if (d.startsWith("00")) return `+${d.slice(2)}`;
  // Italy and the Vatican keep the zero.
  return dial + (dial === "+39" ? d : d.replace(/^0+/, ""));
}
/** Numbers in India and North America always have ten digits after the code. */
export const phoneOk = (p: string) => /^\+[1-9]\d{6,14}$/.test(p) && (p.startsWith("+91") ? p.length === 13 : p.startsWith("+1") ? p.length === 12 : true);

/** What people type for a country whose name in the list is another one. */
const ALSO: Record<string, string> = { US: "usa america", GB: "uk great britain england scotland wales", AE: "uae", NL: "holland", CZ: "czech republic", TR: "turkey", CI: "ivory coast", KR: "korea", SZ: "swaziland", MM: "burma", MK: "macedonia", CD: "congo drc", VA: "vatican" };
const flat = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** A usual short name, typed in full, wins. Then names that start with what was typed, then names with a word that does. */
export function findCountries(typed: string) {
  const q = flat(typed); if (!q) return COUNTRIES;
  const rank = (c: Country) => { const n = flat(c.name); return ` ${ALSO[c.code] ?? ""} `.includes(` ${q} `) ? -1 : n.startsWith(q) ? 0 : ` ${n}`.includes(` ${q}`) ? 1 : ` ${ALSO[c.code] ?? ""}`.includes(` ${q}`) ? 1 : 9; };
  return COUNTRIES.map((c) => [rank(c), c] as const).filter(([n]) => n < 9).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
}
/** The country this device's clock is set to, or nothing. A wrong guess is worse than none, so there is no fallback. */
export function clockCountry(): string | null {
  try {
    const real = (z: string) => new Intl.DateTimeFormat("en", { timeZone: z }).resolvedOptions().timeZone, tz = real(Intl.DateTimeFormat().resolvedOptions().timeZone);
    if (!tz.includes("/") || tz.startsWith("Etc/")) return null;
    const city = tz.split("/")[0];
    for (const { code } of COUNTRIES) {
      const l = new Intl.Locale("und", { region: code }) as Intl.Locale & { getTimeZones?: () => string[]; timeZones?: string[] }, zones = l.getTimeZones?.() ?? l.timeZones ?? [];
      if (zones.includes(tz) || zones.some((z) => z.split("/")[0] === city && real(z) === tz)) return code;
    }
  } catch { /* an older browser: the person picks */ }
  return null;
}
