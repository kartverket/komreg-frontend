import { husnummerNokkel, vegNokkel, type Veg, type VegadresseDraft } from "./vegadresse";

// Hva adressene på en veg i fra kommune flyttes til. De er gjensidig utelukkende.
export type Vegmal =
  // Vegen i til kommune er `undefined` til brukeren har valgt.
  | { type: "eksisterende"; veg?: Veg }
  // Hele vegen flyttes og beholder adressekoden. Adressene følger med uendret.
  | { type: "hel" };

export type Vegmaltype = Vegmal["type"];

// En enkelt adresse kan ikke flyttes "hel", bare til en eksisterende veg.
export type EgetVegmal = Exclude<Vegmal, { type: "hel" }>;

export const IKKE_VALGT: EgetVegmal = { type: "eksisterende" };

export type Vegadressevalg = {
  // Nøkkel: vegNokkel. Målet gjelder alle adressene på vegen i fra kommune.
  veger: ReadonlyMap<string, Vegmal>;
  // Nøkkel: husnummerNokkel. Gir husnummeret et annet mål enn resten av vegen.
  egneVeger: ReadonlyMap<string, EgetVegmal>;
  // Nøkkel: husnummerNokkel. Det brukeren har tastet inn.
  husnumre: ReadonlyMap<string, string>;
};

export function tomtVegadressevalg(): Vegadressevalg {
  return { veger: new Map(), egneVeger: new Map(), husnumre: new Map() };
}

export function vegmalFor(valg: Vegadressevalg, nokkel: string): Vegmal {
  return valg.veger.get(nokkel) ?? IKKE_VALGT;
}

export function byttVegmaltype(type: Vegmaltype): Vegmal {
  return type === "hel" ? { type: "hel" } : IKKE_VALGT;
}

// Adressekoden i til kommune som må hentes for å vise kollisjoner med en gang.
export function adressekodeForSjekk(mal: Vegmal, fraAdressekode: number): number | undefined {
  return mal.type === "hel" ? fraAdressekode : mal.veg?.adressekode;
}

const NUMMER = /^\d+$/;

// Tom tekst beholder dagens husnummer. Tekst som ikke er et tall gir NaN, som
// validerVegadresser avviser, slik som for matrikkelnumre. Bokstavene beholdes fra adressene.
function lesNummer(tekst: string): number | undefined {
  const trimmet = tekst.trim();
  if (!trimmet) return undefined;
  return NUMMER.test(trimmet) ? Number(trimmet) : Number.NaN;
}

export function medNyeVegadresser(
  vegadresser: VegadresseDraft[],
  valg: Vegadressevalg,
): VegadresseDraft[] {
  return vegadresser.map((adresse) => {
    const nokkel = husnummerNokkel(adresse);
    const felles = vegmalFor(valg, vegNokkel(adresse));
    if (felles.type === "hel") return { ...adresse, heleVegen: true, nyVeg: adresse.veg };
    const mal = valg.egneVeger.get(nokkel) ?? felles;
    const nyVeg = mal.veg;
    const nyttNummer = lesNummer(valg.husnumre.get(nokkel) ?? "");
    const nyttHusnummer =
      nyttNummer === undefined ? undefined : { ...adresse.husnummer, nummer: nyttNummer };
    return {
      ...adresse,
      ...(nyVeg && { nyVeg }),
      ...(nyttHusnummer && { nyttHusnummer }),
    };
  });
}

function samme(a: EgetVegmal, b: EgetVegmal): boolean {
  return a.veg?.adressekode === b.veg?.adressekode;
}

// Det omvendte av medNyeVegadresser, for å redigere en lagret regulering. Målet til den første
// adressen på en veg blir felles mål, og adresser med et annet mål får eget mål.
export function lagVegadressevalg(vegadresser: VegadresseDraft[]): Vegadressevalg {
  const veger = new Map<string, Vegmal>();
  const egneVeger = new Map<string, EgetVegmal>();
  const husnumre = new Map<string, string>();
  for (const adresse of vegadresser) {
    if (adresse.heleVegen) {
      veger.set(vegNokkel(adresse), { type: "hel" });
      continue;
    }
    const nokkel = husnummerNokkel(adresse);
    if (adresse.nyVeg) {
      const mal: EgetVegmal = { type: "eksisterende", veg: adresse.nyVeg };
      const felles = veger.get(vegNokkel(adresse));
      if (!felles) veger.set(vegNokkel(adresse), mal);
      else if (felles.type === "hel" || !samme(felles, mal)) egneVeger.set(nokkel, mal);
    }
    if (adresse.nyttHusnummer) husnumre.set(nokkel, String(adresse.nyttHusnummer.nummer));
  }
  return { veger, egneVeger, husnumre };
}
