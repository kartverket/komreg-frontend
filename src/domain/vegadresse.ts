import type { Address } from "@/types/Address";

export type Veg = {
  adressekode: number;
  adressenavn: string;
  // Vegen finnes ikke i til kommune og opprettes av reguleringen.
  ny?: true;
};

// Bokstav er "" når adressen ikke har bokstav, som i adresse-API-et.
export type Husnummer = {
  nummer: number;
  bokstav: string;
};

// En vegadresse følger ikke med matrikkelenheten. Flyttingen kobler den fra vegen i fra
// kommune til en veg i til kommune.
export type VegadresseDraft = {
  kommunenummer: string;
  veg: Veg;
  husnummer: Husnummer;
  // Må velges før reguleringen kan opprettes.
  nyVeg?: Veg;
  // Undefined beholder dagens nummer og bokstav.
  nyttHusnummer?: Husnummer;
  // Hele vegen flyttes til til kommune og beholder adressekoden. Adressene følger med uendret.
  heleVegen?: boolean;
};

// Adressene på én veg i fra kommune. De flyttes til samme veg i til kommune.
export type VegGruppe = {
  nokkel: string;
  veg: Veg;
  adresser: VegadresseDraft[];
};

export type EksisterendeVegadresse = {
  adressekode: number;
  husnummer: Husnummer;
};

export function lagVegadresseDrafts(adresser: Address[]): VegadresseDraft[] {
  const vegadresser: VegadresseDraft[] = [];
  for (const { kommunenummer, adressekode, adressenavn, nummer, bokstav } of adresser) {
    if (!kommunenummer || adressekode === undefined || nummer === undefined) continue;
    vegadresser.push({
      kommunenummer,
      veg: { adressekode, adressenavn: adressenavn ?? "" },
      husnummer: { nummer, bokstav: bokstav ?? "" },
    });
  }
  return vegadresser;
}

export function gyldigAdressekode(tekst: string): boolean {
  const kode = tekst.trim();
  return /^\d+$/.test(kode) && Number(kode) >= 1 && Number(kode) <= 99_998;
}

export function formatHusnummer({ nummer, bokstav }: Husnummer): string {
  return `${nummer}${bokstav}`;
}

export function formatVeg({ adressekode, adressenavn, ny }: Veg): string {
  return `${adressenavn} (${adressekode}${ny ? ", ny veg" : ""})`;
}

export function formatVegadresse({ veg, husnummer }: VegadresseDraft): string {
  return `${veg.adressenavn} ${formatHusnummer(husnummer)}`;
}

export function formatNyVegadresse({ nyVeg, nyttHusnummer, husnummer }: VegadresseDraft): string {
  if (!nyVeg) return "Ikke valgt";
  return `${nyVeg.adressenavn} ${formatHusnummer(nyttHusnummer ?? husnummer)}`;
}

export function vegNokkel({ kommunenummer, veg }: VegadresseDraft): string {
  return `${kommunenummer}-${veg.adressekode}`;
}

export function vegadresseNokkel(adresse: VegadresseDraft): string {
  return `${vegNokkel(adresse)}-${formatHusnummer(adresse.husnummer)}`;
}

// Reform-formatet har bare husnummeret uten bokstav, så 8A, 8B og 8C er ett husnummer
// som bare kan flyttes samlet.
export function husnummerNokkel(adresse: VegadresseDraft): string {
  return `${vegNokkel(adresse)}-${adresse.husnummer.nummer}`;
}

// Adressene som flyttes samlet: samme husnummer på samme veg, med ulike bokstaver.
export type HusnummerGruppe = {
  nokkel: string;
  adresser: VegadresseDraft[];
};

export function grupperPaHusnummer(vegadresser: VegadresseDraft[]): HusnummerGruppe[] {
  const grupper = new Map<string, HusnummerGruppe>();
  for (const adresse of vegadresser) {
    const nokkel = husnummerNokkel(adresse);
    const gruppe = grupper.get(nokkel);
    if (gruppe) gruppe.adresser.push(adresse);
    else grupper.set(nokkel, { nokkel, adresser: [adresse] });
  }
  return [...grupper.values()];
}

// For eksempel "Langemyrvegen 8A, 8B, 8C".
export function formatHusnummergruppe(adresser: VegadresseDraft[]): string {
  const [forste] = adresser;
  if (!forste) return "";
  return `${forste.veg.adressenavn} ${adresser.map(({ husnummer }) => formatHusnummer(husnummer)).join(", ")}`;
}

export function formatNyHusnummergruppe(adresser: VegadresseDraft[]): string {
  const nyVeg = adresser[0]?.nyVeg;
  if (!nyVeg) return "Ikke valgt";
  const nummer = adresser.map(({ nyttHusnummer, husnummer }) =>
    formatHusnummer(nyttHusnummer ?? husnummer),
  );
  return `${nyVeg.adressenavn} ${nummer.join(", ")}`;
}

export function grupperPaVeg(vegadresser: VegadresseDraft[]): VegGruppe[] {
  const grupper = new Map<string, VegGruppe>();
  for (const adresse of vegadresser) {
    const nokkel = vegNokkel(adresse);
    const gruppe = grupper.get(nokkel);
    if (gruppe) gruppe.adresser.push(adresse);
    else grupper.set(nokkel, { nokkel, veg: adresse.veg, adresser: [adresse] });
  }
  return [...grupper.values()];
}

// Ved en grensejustering fortsetter vegen ofte inn i til kommune med samme navn.
export function finnVegMedSammeNavn(veg: Veg, kandidater: Veg[]): Veg | undefined {
  const navn = veg.adressenavn.toLowerCase();
  return kandidater.find((kandidat) => kandidat.adressenavn.toLowerCase() === navn);
}

export function utenNyeVegadresser({
  kommunenummer,
  veg,
  husnummer,
}: VegadresseDraft): VegadresseDraft {
  return { kommunenummer, veg, husnummer };
}

export function nyeAdressekoder(vegadresser: VegadresseDraft[]): number[] {
  return [...new Set(vegadresser.flatMap(({ nyVeg }) => (nyVeg ? [nyVeg.adressekode] : [])))];
}
