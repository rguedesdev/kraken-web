const COUNTRY_CODES = `AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW`.split(" ");

const displayNames = new Intl.DisplayNames(["pt-BR"], { type: "region" });
const flagFromCode = (code: string) => code.replace(/./g, (letter) => String.fromCodePoint(127397 + letter.charCodeAt(0)));
const LANGUAGE_BY_COUNTRY: Record<string, string> = Object.fromEntries([
  ["Catalão", ["AD"]], ["Árabe", ["AE", "BH", "DJ", "DZ", "EG", "ER", "IQ", "JO", "KM", "KW", "LB", "LY", "MA", "MR", "OM", "PS", "QA", "SA", "SD", "SO", "SY", "TD", "TN", "YE"]],
  ["Dari", ["AF"]], ["Inglês", ["AG", "AI", "AS", "AU", "BB", "BM", "BQ", "BS", "BW", "BZ", "CA", "CC", "CK", "CM", "CW", "CX", "DM", "FJ", "FK", "FM", "GB", "GD", "GG", "GH", "GI", "GM", "GS", "GY", "HM", "IE", "IM", "IO", "JE", "JM", "KE", "KI", "KN", "KY", "LC", "LR", "LS", "MH", "MS", "MT", "MU", "MW", "MY", "NF", "NG", "NR", "NU", "NZ", "PG", "PH", "PK", "PN", "PR", "PW", "RW", "SB", "SG", "SH", "SL", "SS", "SX", "SZ", "TC", "TK", "TO", "TT", "TV", "TZ", "UG", "UM", "US", "VC", "VG", "VI", "WS", "ZA", "ZM", "ZW"]],
  ["Albanês", ["AL"]], ["Armênio", ["AM"]], ["Português", ["AO", "BR", "CV", "GW", "MZ", "PT", "ST", "TL"]], ["Sem idioma oficial", ["AQ"]],
  ["Espanhol", ["AR", "BO", "CL", "CO", "CR", "CU", "DO", "EC", "ES", "GT", "HN", "MX", "NI", "PA", "PE", "PY", "SV", "UY", "VE"]],
  ["Alemão", ["AT", "BE", "DE", "LI", "LU"]], ["Holandês", ["AW", "NL", "SR"]], ["Sueco", ["AX", "SE"]], ["Azerbaijano", ["AZ"]], ["Bósnio", ["BA"]], ["Bengali", ["BD"]],
  ["Francês", ["BF", "BI", "BJ", "BL", "CD", "CF", "CG", "CH", "CI", "FR", "GA", "GF", "GN", "GP", "GQ", "HT", "MC", "MF", "MG", "ML", "MQ", "NC", "NE", "PF", "PM", "RE", "SN", "TF", "TG", "WF", "YT"]],
  ["Búlgaro", ["BG"]], ["Malaio", ["BN"]], ["Dzonga", ["BT"]], ["Norueguês", ["BV", "SJ"]], ["Bielorrusso", ["BY"]], ["Mandarim", ["CN", "HK", "MO"]], ["Grego", ["CY", "GR"]], ["Tcheco", ["CZ"]],
  ["Dinamarquês", ["DK", "FO"]], ["Estoniano", ["EE"]], ["Ber", ["EH"]], ["Amárico", ["ET"]], ["Finlandês", ["FI"]], ["Georgiano", ["GE"]], ["Groenlandês", ["GL"]], ["Chamorro", ["GU"]], ["Croata", ["HR"]], ["Húngaro", ["HU"]], ["Indonésio", ["ID"]], ["Hebraico", ["IL"]], ["Hindi", ["IN"]], ["Persa", ["IR"]], ["Islandês", ["IS"]], ["Italiano", ["IT", "SM", "VA"]], ["Japonês", ["JP"]], ["Quirguiz", ["KG"]], ["Khmer", ["KH"]], ["Coreano", ["KP", "KR"]], ["Cazaque", ["KZ"]], ["Laosiano", ["LA"]], ["Cingalês", ["LK"]], ["Lituano", ["LT"]], ["Letão", ["LV"]], ["Romeno", ["MD", "RO"]], ["Sérvio (Montenegro)", ["ME"]], ["Macedônio", ["MK"]], ["Birmanês", ["MM"]], ["Mongol", ["MN"]], ["Cal", ["MP"]], ["Divehi", ["MV"]], ["Africâner", ["NA"]], ["Nynorsk norueguês", ["NO"]], ["Nepalês", ["NP"]], ["Polonês", ["PL"]], ["Sérvio", ["RS"]], ["Russo", ["RU", "TJ", "TM", "UZ"]], ["Crioulo francês seichelense", ["SC"]], ["Esloveno", ["SI"]], ["Eslovaco", ["SK"]], ["Tailandês", ["TH"]], ["Turco", ["TR"]], ["Chinês", ["TW"]], ["Ucraniano", ["UA"]], ["Vietnamita", ["VN"]], ["Bislamá", ["VU"]],
].flatMap(([language, codes]) => (codes as string[]).map((code) => [code, language as string] as const)));
const languageFromCode = (code: string) => LANGUAGE_BY_COUNTRY[code] ?? "Inglês";

const COUNTRIES = COUNTRY_CODES.map((code) => ({
  code,
  name: displayNames.of(code) ?? code,
  flag: flagFromCode(code),
  language: languageFromCode(code),
})).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

const countryByCode = new Map(COUNTRIES.map((country) => [country.code, country]));
const normalizedName = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("pt-BR");
const codeByName = new Map(COUNTRIES.map((country) => [normalizedName(country.name), country.code]));
codeByName.set("brasil", "BR");
codeByName.set("brazil", "BR");
codeByName.set("japao", "JP");
codeByName.set("japan", "JP");
codeByName.set("estados unidos", "US");
codeByName.set("eua", "US");
codeByName.set("united states", "US");

function normalizeCountryCode(value: unknown) {
  const raw = String(value ?? "").trim();
  const upper = raw.toUpperCase();
  if (countryByCode.has(upper)) return upper;
  return codeByName.get(normalizedName(raw)) ?? null;
}

function getCountry(value: unknown) {
  const code = normalizeCountryCode(value);
  return code ? countryByCode.get(code) ?? null : null;
}

function getCountryLanguage(value: unknown) {
  const code = normalizeCountryCode(value);
  return code ? languageFromCode(code) : "Inglês";
}

function resolveTranslationLanguage(value: unknown, country: unknown) {
  const stored = String(value ?? "").trim();
  return stored && !normalizeCountryCode(stored) ? stored : getCountryLanguage(country);
}

export { COUNTRIES, COUNTRY_CODES, getCountry, getCountryLanguage, normalizeCountryCode, resolveTranslationLanguage };
