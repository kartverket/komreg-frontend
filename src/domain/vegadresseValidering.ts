import {
  formatNyVegadresse,
  formatHusnummer,
  formatVegadresse,
  gyldigAdressekode,
  vegadresseNokkel,
  type EksisterendeVegadresse,
  type Husnummer,
  type VegadresseDraft,
} from "./vegadresse";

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

// En ny adressekode opprettes av én `create`, som avledes fra én veg i fra kommune.
function forsteDelteNyeKode(vegadresser: VegadresseDraft[]): VegadresseDraft | undefined {
  const avledetFra = new Map<number, number>();
  return vegadresser.find(({ veg, nyVeg }) => {
    if (!nyVeg?.ny) return false;
    const forrige = avledetFra.get(nyVeg.adressekode);
    avledetFra.set(nyVeg.adressekode, forrige ?? veg.adressekode);
    return forrige !== undefined && forrige !== veg.adressekode;
  });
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
  const delt = forsteDelteNyeKode(vegadresser);
  if (delt?.nyVeg) {
    return `Adressekoden ${delt.nyVeg.adressekode} kan bare brukes til én ny veg`;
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
