/** Every country (ISO 3166-1 alpha-2), named by the browser in the user's language.
 *  The stored value is the Slovene name, so existing data ("Slovenija") keeps matching. */
const CODES = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ')

function names(lang: string): Record<string, string> {
  try {
    const dn = new Intl.DisplayNames([lang], { type: 'region' })
    return Object.fromEntries(CODES.map(c => [c, dn.of(c) ?? c]))
  } catch { return Object.fromEntries(CODES.map(c => [c, c])) }
}

/** options for a country dropdown: value = Slovene name, label = name in the UI language; Slovenia first */
export function countryOptions(lang: 'sl' | 'en'): { value: string; label: string }[] {
  const sl = names('sl'), ui = lang === 'sl' ? sl : names('en')
  const all = CODES.map(c => ({ value: sl[c], label: ui[c] })).sort((a, b) => a.label.localeCompare(b.label, lang))
  const si = all.findIndex(o => o.value === sl.SI)
  return si > 0 ? [all[si], ...all.slice(0, si), ...all.slice(si + 1)] : all
}
