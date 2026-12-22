import type { Matrikkelenhet } from "@/types/Matrikkelenhet";

export type KommuneSammendrag = {
  kommunenummer: string;
  matrikkelenheter: number;
  teiger: number;
  adresser: number;
  // Gnr 0: teiger uten matrikkelnummer. De har ingen gnr/bnr å liste.
  utenMatrikkelnummer: number;
  matrikkelnumre: string[];
};

// En teig som matrikkelenheter i flere kommuner har felles. Etter en kjøring skal en teig bare
// høre til én kommune.
export type DeltTeig = {
  teigId: number;
  kommunenumre: string[];
};

export type Kontrollsammendrag = {
  kommuner: KommuneSammendrag[];
  delteTeiger: DeltTeig[];
};

export function lagKontrollsammendrag(matrikkelenheter: Matrikkelenhet[]): Kontrollsammendrag {
  const perKommune = new Map<
    string,
    { enheter: number; teiger: Set<number>; adresser: Set<string>; utenNr: number; nr: string[] }
  >();
  const kommunerPerTeig = new Map<number, Set<string>>();

  function kommuneOppforing(kommunenummer: string) {
    let kommune = perKommune.get(kommunenummer);
    if (!kommune) {
      kommune = { enheter: 0, teiger: new Set(), adresser: new Set(), utenNr: 0, nr: [] };
      perKommune.set(kommunenummer, kommune);
    }
    return kommune;
  }

  for (const enhet of matrikkelenheter) {
    const { kommunenummer, gardsnummer, bruksnummer } = enhet.matrikkelnummer;
    const kommune = kommuneOppforing(kommunenummer);

    kommune.enheter++;
    if (gardsnummer === 0) kommune.utenNr++;
    else kommune.nr.push(`${gardsnummer}/${bruksnummer}`);

    for (const teig of enhet.features) {
      kommune.teiger.add(teig.properties.lokalid);
      const kommuner = kommunerPerTeig.get(teig.properties.lokalid) ?? new Set<string>();
      kommuner.add(kommunenummer);
      kommunerPerTeig.set(teig.properties.lokalid, kommuner);
    }
    for (const adresse of enhet.addresses ?? []) {
      const adressekommune = adresse.kommunenummer ?? kommunenummer;
      kommuneOppforing(adressekommune).adresser.add(
        `${adresse.adressekode}/${adresse.nummer}${adresse.bokstav ?? ""}`,
      );
    }
  }

  const kommuner = [...perKommune.entries()]
    .map(([kommunenummer, kommune]) => ({
      kommunenummer,
      matrikkelenheter: kommune.enheter,
      teiger: kommune.teiger.size,
      adresser: kommune.adresser.size,
      utenMatrikkelnummer: kommune.utenNr,
      matrikkelnumre: kommune.nr.sort(sammenlignMatrikkelnummer),
    }))
    .sort((a, b) => a.kommunenummer.localeCompare(b.kommunenummer));

  const delteTeiger = [...kommunerPerTeig.entries()]
    .filter(([, kommuner]) => kommuner.size > 1)
    .map(([teigId, kommuner]) => ({ teigId, kommunenumre: [...kommuner].sort() }));

  return { kommuner, delteTeiger };
}

function sammenlignMatrikkelnummer(a: string, b: string): number {
  const [gnrA = 0, bnrA = 0] = a.split("/").map(Number);
  const [gnrB = 0, bnrB = 0] = b.split("/").map(Number);
  return gnrA - gnrB || bnrA - bnrB;
}

// Samme kommune gir alltid samme farge, uansett hva annet som er valgt.
export function kommuneFarge(kommunenummer: string): string {
  let hash = 0;
  for (const tegn of kommunenummer) hash = (hash * 31 + tegn.charCodeAt(0)) % 360;
  return `hsl(${(hash * 137) % 360}, 70%, 42%)`;
}

// Enheter som deler teig følger med, som i kartet ellers.
export function utenMatrikkelenhet(
  matrikkelenheter: Map<string, Matrikkelenhet>,
  id: string,
): Map<string, Matrikkelenhet> {
  const neste = new Map(matrikkelenheter);
  neste.get(id)?.connectedToOtherUnits?.forEach((tilkoblet) => neste.delete(tilkoblet));
  neste.delete(id);
  return neste;
}

export type FoerEtter = {
  // «fra → til» med antall teiger som skiftet kommune.
  flyttet: { fra: string; til: string; antall: number }[];
  uendret: number;
  // Teiger i «før» som ikke er hentet etter kjøringen.
  ikkeHentet: number;
};

// Teig-ID-en følger teigen gjennom kjøringen, så den brukes til å finne den igjen.
export function sammenlignFoerEtter(foer: Matrikkelenhet[], na: Matrikkelenhet[]): FoerEtter {
  const kommunePerTeig = (enheter: Matrikkelenhet[]) =>
    new Map(
      enheter.flatMap((enhet) =>
        enhet.features.map((teig) => [
          teig.properties.lokalid,
          enhet.matrikkelnummer.kommunenummer,
        ]),
      ),
    );
  const foerKommuner = kommunePerTeig(foer);
  const naKommuner = kommunePerTeig(na);

  const flyttet = new Map<string, { fra: string; til: string; antall: number }>();
  let uendret = 0;
  let ikkeHentet = 0;
  for (const [teigId, fra] of foerKommuner) {
    const til = naKommuner.get(teigId);
    if (til === undefined) ikkeHentet++;
    else if (til === fra) uendret++;
    else {
      const oppforing = flyttet.get(`${fra}→${til}`) ?? { fra, til, antall: 0 };
      oppforing.antall++;
      flyttet.set(`${fra}→${til}`, oppforing);
    }
  }
  return { flyttet: [...flyttet.values()], uendret, ikkeHentet };
}
