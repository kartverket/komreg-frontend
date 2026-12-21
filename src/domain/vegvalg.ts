import {
  gyldigAdressekode,
  husnummerNokkel,
  vegNokkel,
  type EksisterendeVegadresse,
  type Veg,
  type VegadresseDraft,
} from "./vegadresse";

// Hva adressene på en veg i fra kommune flyttes til. De tre er gjensidig utelukkende.
export type Vegmal =
  // Vegen i til kommune er `undefined` til brukeren har valgt.
  | { type: "eksisterende"; veg?: Veg }
  // Vegen opprettes i til kommune. Teksten er det brukeren har tastet inn.
  | { type: "ny"; kode: string }
  // Hele vegen flyttes og beholder adressekoden. Adressene følger med uendret.
  | { type: "hel" };

export type Vegmaltype = Vegmal["type"];

// En enkelt adresse kan ikke flyttes "hel", bare til en eksisterende eller ny veg.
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
  if (type === "ny") return { type: "ny", kode: "" };
  return type === "hel" ? { type: "hel" } : IKKE_VALGT;
}

// En ny veg finnes ikke i til kommune. Den får navnet til vegen den avledes fra, siden
// reform-formatet bare har adressekoden.
function nyVegFraKode(kode: string, fraVeg: Veg): Veg | undefined {
  if (!gyldigAdressekode(kode)) return undefined;
  return { adressekode: Number(kode.trim()), adressenavn: fraVeg.adressenavn, ny: true };
}

export function vegFraMal(mal: EgetVegmal, fraVeg: Veg): Veg | undefined {
  return mal.type === "ny" ? nyVegFraKode(mal.kode, fraVeg) : mal.veg;
}

// Adressekoden i til kommune som må hentes for å vise kollisjoner med en gang.
export function adressekodeForSjekk(mal: Vegmal, fraAdressekode: number): number | undefined {
  if (mal.type === "hel") return fraAdressekode;
  if (mal.type === "ny") return gyldigAdressekode(mal.kode) ? Number(mal.kode.trim()) : undefined;
  return mal.veg?.adressekode;
}

// Feilmelding for adressekoden til en ny veg, eller null når den er tom eller ledig.
export function nyAdressekodeFeil(
  kode: string,
  eksisterende: readonly EksisterendeVegadresse[] | undefined,
): string | null {
  if (!kode.trim()) return null;
  if (!gyldigAdressekode(kode)) return "Adressekoden må være et tall mellom 1 og 99998";
  if (eksisterende?.length) return "Adressekoden finnes allerede i til kommune";
  return null;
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
    const nyVeg = vegFraMal(mal, adresse.veg);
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

function malFraVeg(veg: Veg): EgetVegmal {
  return veg.ny ? { type: "ny", kode: String(veg.adressekode) } : { type: "eksisterende", veg };
}

function samme(a: EgetVegmal, b: EgetVegmal): boolean {
  if (a.type === "ny") return b.type === "ny" && a.kode === b.kode;
  return b.type === "eksisterende" && a.veg?.adressekode === b.veg?.adressekode;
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
      const mal = malFraVeg(adresse.nyVeg);
      const felles = veger.get(vegNokkel(adresse));
      if (!felles) veger.set(vegNokkel(adresse), mal);
      else if (felles.type === "hel" || !samme(felles, mal)) egneVeger.set(nokkel, mal);
    }
    if (adresse.nyttHusnummer) husnumre.set(nokkel, String(adresse.nyttHusnummer.nummer));
  }
  return { veger, egneVeger, husnumre };
}
