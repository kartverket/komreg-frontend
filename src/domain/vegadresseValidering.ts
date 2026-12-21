import {
  formatNyVegadresse,
  formatHusnummer,
  formatVegadresse,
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

export function validerVegadresser(
  vegadresser: VegadresseDraft[],
  fraKommunenummer: string,
): string | null {
  if (vegadresser.some((adresse) => adresse.kommunenummer !== fraKommunenummer)) {
    return "Alle vegadressene må ligge i fra kommune";
  }
  const utenVeg = vegadresser.find((adresse) => !adresse.nyVeg);
  if (utenVeg) return `Velg veg i til kommune for ${formatVegadresse(utenVeg)}`;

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
  const opptatt = forsteKollisjon(vegadresser, eksisterende);
  if (!opptatt) return null;
  return `${formatVegadresse(opptatt)} får ${formatNyVegadresse(opptatt)}, som allerede finnes i ${tilKommunenummer}. Velg et annet husnummer.`;
}
