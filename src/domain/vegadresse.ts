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

export function formatHusnummer({ nummer, bokstav }: Husnummer): string {
  return `${nummer}${bokstav}`;
}

export function formatVeg({ adressekode, adressenavn }: Veg): string {
  return `${adressenavn} (${adressekode})`;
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

const NUMMER = /^\d+$/;

export function gyldigAdressekode(tekst: string): boolean {
  const kode = tekst.trim();
  return NUMMER.test(kode) && Number(kode) >= 1 && Number(kode) <= 99_998;
}

// Tom tekst beholder dagens husnummer. Tekst som ikke er et tall gir NaN, som
// validerVegadresser avviser, slik som for matrikkelnumre. Bokstavene beholdes fra adressene.
function lesNummer(tekst: string): number | undefined {
  const trimmet = tekst.trim();
  if (!trimmet) return undefined;
  return NUMMER.test(trimmet) ? Number(trimmet) : Number.NaN;
}

export type Vegadressevalg = {
  // Nøkkel: vegNokkel. Hele vegen flyttes, så ingen veg i til kommune velges.
  heleVeger: ReadonlySet<string>;
  // Nøkkel: vegNokkel. Adressekoden til en ny veg som opprettes i til kommune. Teksten er det brukeren har tastet inn.
  nyeVeger: ReadonlyMap<string, string>;
  // Nøkkel: vegNokkel. Vegen gjelder alle adressene på vegen i fra kommune.
  veger: ReadonlyMap<string, Veg>;
  // Nøkkel: husnummerNokkel. Gir husnummeret en annen veg enn resten. null er ikke valgt ennå.
  egneVeger: ReadonlyMap<string, Veg | null>;
  // Nøkkel: husnummerNokkel. Det brukeren har tastet inn.
  husnumre: ReadonlyMap<string, string>;
};

export function medNyeVegadresser(
  vegadresser: VegadresseDraft[],
  valg: Vegadressevalg,
): VegadresseDraft[] {
  return vegadresser.map((adresse) => {
    if (valg.heleVeger.has(vegNokkel(adresse))) {
      return { ...adresse, heleVegen: true, nyVeg: adresse.veg };
    }
    const nokkel = husnummerNokkel(adresse);
    const nyAdressekode = valg.nyeVeger.get(vegNokkel(adresse));
    const felles: Veg | undefined =
      nyAdressekode === undefined
        ? valg.veger.get(vegNokkel(adresse))
        : gyldigAdressekode(nyAdressekode)
          ? { adressekode: Number(nyAdressekode), adressenavn: adresse.veg.adressenavn, ny: true }
          : undefined;
    const nyVeg = valg.egneVeger.has(nokkel) ? (valg.egneVeger.get(nokkel) ?? undefined) : felles;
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

export function utenNyeVegadresser({
  kommunenummer,
  veg,
  husnummer,
}: VegadresseDraft): VegadresseDraft {
  return { kommunenummer, veg, husnummer };
}

// Det omvendte av medNyeVegadresser, for å redigere en lagret regulering. Vegen til den første
// adressen på en veg blir felles veg, og adresser med en annen veg får egen veg.
export function lagVegadressevalg(vegadresser: VegadresseDraft[]): Vegadressevalg {
  const heleVeger = new Set<string>();
  const veger = new Map<string, Veg>();
  const egneVeger = new Map<string, Veg | null>();
  const nyeVeger = new Map<string, string>();
  const husnumre = new Map<string, string>();
  for (const adresse of vegadresser) {
    if (adresse.heleVegen) {
      heleVeger.add(vegNokkel(adresse));
      continue;
    }
    const nokkel = husnummerNokkel(adresse);
    if (adresse.nyVeg?.ny) {
      const felles = nyeVeger.get(vegNokkel(adresse));
      if (felles === undefined) nyeVeger.set(vegNokkel(adresse), String(adresse.nyVeg.adressekode));
      else if (felles !== String(adresse.nyVeg.adressekode)) egneVeger.set(nokkel, adresse.nyVeg);
    } else if (adresse.nyVeg) {
      const felles = veger.get(vegNokkel(adresse));
      if (!felles) veger.set(vegNokkel(adresse), adresse.nyVeg);
      else if (felles.adressekode !== adresse.nyVeg.adressekode) {
        egneVeger.set(nokkel, adresse.nyVeg);
      }
    }
    if (adresse.nyttHusnummer) husnumre.set(nokkel, String(adresse.nyttHusnummer.nummer));
  }
  return { heleVeger, veger, nyeVeger, egneVeger, husnumre };
}

export function nyeAdressekoder(vegadresser: VegadresseDraft[]): number[] {
  return [...new Set(vegadresser.flatMap(({ nyVeg }) => (nyVeg ? [nyVeg.adressekode] : [])))];
}

function adresseNokkel(adressekode: number, husnummer: Husnummer): string {
  return `${adressekode}-${formatHusnummer(husnummer)}`;
}

// Null når vegen i til kommune ikke er valgt ennå.
function nyAdresseNokkel({ nyVeg, nyttHusnummer, husnummer }: VegadresseDraft): string | null {
  return nyVeg ? adresseNokkel(nyVeg.adressekode, nyttHusnummer ?? husnummer) : null;
}

// Gir vegadresseNokkel for adressene som havner på en adresse som finnes i til kommune, eller
// på samme adresse som en annen adresse i reguleringen.
export function finnKollisjoner(
  vegadresser: VegadresseDraft[],
  eksisterende: EksisterendeVegadresse[],
): Set<string> {
  const opptatte = new Set(
    eksisterende.map(({ adressekode, husnummer }) => adresseNokkel(adressekode, husnummer)),
  );
  const perNyAdresse = new Map<string, VegadresseDraft[]>();
  for (const adresse of vegadresser) {
    const nyAdresse = nyAdresseNokkel(adresse);
    if (nyAdresse === null) continue;
    perNyAdresse.set(nyAdresse, [...(perNyAdresse.get(nyAdresse) ?? []), adresse]);
  }
  const kollisjoner = new Set<string>();
  for (const [nyAdresse, adresser] of perNyAdresse) {
    if (adresser.length > 1 || opptatte.has(nyAdresse)) {
      for (const adresse of adresser) kollisjoner.add(vegadresseNokkel(adresse));
    }
  }
  return kollisjoner;
}

function forsteKollisjon(
  vegadresser: VegadresseDraft[],
  eksisterende: EksisterendeVegadresse[],
): VegadresseDraft | undefined {
  const kollisjoner = finnKollisjoner(vegadresser, eksisterende);
  return vegadresser.find((adresse) => kollisjoner.has(vegadresseNokkel(adresse)));
}

export function validerVegadresser(
  vegadresser: VegadresseDraft[],
  fraKommunenummer: string,
): string | null {
  if (vegadresser.some((adresse) => adresse.kommunenummer !== fraKommunenummer)) {
    return "Alle vegadressene må ligge i fra kommune";
  }
  const utenVeg = vegadresser.find((adresse) => !adresse.nyVeg);
  if (utenVeg) return `Velg veg i til kommune for ${formatVegadresse(utenVeg)}`;

  const ugyldigKode = vegadresser.find(
    ({ nyVeg }) => nyVeg?.ny && !gyldigAdressekode(String(nyVeg.adressekode)),
  );
  if (ugyldigKode) {
    return `Ny adressekode for ${formatVegadresse(ugyldigKode)} må være et tall mellom 1 og 99998`;
  }

  const ugyldig = vegadresser.find(({ nyttHusnummer }) => {
    const nummer = nyttHusnummer?.nummer;
    return nummer !== undefined && !(Number.isInteger(nummer) && nummer > 0);
  });
  if (ugyldig) {
    return `Nytt husnummer for ${formatVegadresse(ugyldig)} må være et tall, for eksempel 12`;
  }

  const kollisjon = forsteKollisjon(vegadresser, []);
  if (kollisjon) {
    return `Flere vegadresser får adressen ${formatNyVegadresse(kollisjon)} i til kommune`;
  }
  return null;
}

export function finnOpptattVegadresse(
  vegadresser: VegadresseDraft[],
  tilKommunenummer: string,
  eksisterende: EksisterendeVegadresse[],
): string | null {
  const finnesFraFør = vegadresser.find(
    ({ nyVeg }) => nyVeg?.ny && eksisterende.some((e) => e.adressekode === nyVeg.adressekode),
  );
  if (finnesFraFør?.nyVeg) {
    return `Adressekoden ${finnesFraFør.nyVeg.adressekode} finnes allerede i ${tilKommunenummer}. Velg en ny adressekode.`;
  }
  const opptatt = forsteKollisjon(vegadresser, eksisterende);
  if (!opptatt) return null;
  return `${formatVegadresse(opptatt)} får ${formatNyVegadresse(opptatt)}, som allerede finnes i ${tilKommunenummer}. Velg et annet husnummer.`;
}
