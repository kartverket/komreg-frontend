import type { components } from "@/api/regulering-api";
import type { Matrikkelenhet } from "@/types/Matrikkelenhet";
import { utenNyeVegadresser, type VegadresseDraft } from "./vegadresse";
import { validerVegadresser } from "./vegadresseValidering";
import { lagVegadressevalg, type Vegadressevalg } from "./vegvalg";

export type MatrikkelenhetDraft = {
  kommunenummer: string;
  gardsnummer: number;
  // null på bruksnummer flytter hele gårdsnummeret.
  bruksnummer: number | null;
  teigIder: number[];
  // Undefined beholder dagens nummer.
  nyGardsnummer?: number;
  nyBruksnummer?: number;
};

// Det brukeren har tastet inn, før det tolkes som tall.
export type NyttMatrikkelnummerInput = {
  gardsnummer: string;
  bruksnummer: string;
};

// En teig uten matrikkelnummer («Mnr mangler»). Den flyttes på teig-ID og beholder ID-en, så
// den er fortsatt uten matrikkelnummer i til kommune.
export type TeigDraft = {
  kommunenummer: string;
  teigId: number;
};

export type GrensejusteringDraft = {
  fraKommunenummer: string;
  tilKommunenummer: string;
  matrikkelenheter: MatrikkelenhetDraft[];
  teiger: TeigDraft[];
  vegadresser: VegadresseDraft[];
};

// En regulering er hele reformen. Grensejusteringene i den er uavhengige av hverandre, og hver av
// dem er én `adjust` av fra kommune i specen.
export type OpprettReguleringRequest = {
  navn: string;
  dato: string;
  grensejusteringer: GrensejusteringDraft[];
};

// Det skjemaet lagrer: én grensejustering. Navn og dato brukes bare når en ny regulering
// opprettes, og ID-en bare når grensejusteringen legges til i en eksisterende regulering.
export type GrensejusteringLagring = {
  navn: string;
  dato: string;
  grensejustering: GrensejusteringDraft;
  eksisterendeReguleringId?: number;
};

export type ReguleringSummary = components["schemas"]["ReformSammendrag"];

export type ReguleringDetail = {
  id: number;
  navn: string;
  dato: string;
  grensejusteringer: GrensejusteringDraft[];
};

// Det som er valgt i kartet, uten det brukeren har fylt inn i skjemaet.
export type Grunnlag = {
  matrikkelenheter: MatrikkelenhetDraft[];
  teiger: TeigDraft[];
  vegadresser: VegadresseDraft[];
};

export type Startverdier = {
  navn: string;
  dato: string;
  fraKommunenummer: string;
  tilKommunenummer: string;
  nyeNumre: ReadonlyMap<string, NyttMatrikkelnummerInput>;
  vegvalg: Vegadressevalg;
};

// Teiger uten matrikkelnummer (gnr 0: "Mnr mangler" og "Mnr mangler vann") returnerer null
export function lagMatrikkelenhetDraft(enhet: Matrikkelenhet): MatrikkelenhetDraft | null {
  const matrikkelnummer = enhet.matrikkelnummer;
  if (!matrikkelnummer || matrikkelnummer.gardsnummer === 0) return null;
  return {
    kommunenummer: matrikkelnummer.kommunenummer,
    gardsnummer: matrikkelnummer.gardsnummer,
    bruksnummer: matrikkelnummer.bruksnummer,
    teigIder: enhet.features.map((teig) => teig.properties.lokalid),
  };
}

export function lagTeigDraft(enhet: Matrikkelenhet): TeigDraft[] {
  const matrikkelnummer = enhet.matrikkelnummer;
  if (matrikkelnummer?.gardsnummer !== 0) return [];
  return enhet.features.map((teig) => ({
    kommunenummer: matrikkelnummer.kommunenummer,
    teigId: teig.properties.lokalid,
  }));
}

export function gardsnummerNokkel({ kommunenummer, gardsnummer }: MatrikkelenhetDraft): string {
  return `${kommunenummer}-${gardsnummer}`;
}

export function medHeleGardsnummer(
  matrikkelenheter: MatrikkelenhetDraft[],
  heleGardsnummer: ReadonlySet<string>,
): MatrikkelenhetDraft[] {
  const result: MatrikkelenhetDraft[] = [];
  const gardene = new Map<string, MatrikkelenhetDraft>();
  for (const enhet of matrikkelenheter) {
    const nokkel = gardsnummerNokkel(enhet);
    if (!heleGardsnummer.has(nokkel)) {
      result.push(enhet);
      continue;
    }
    const gard = gardene.get(nokkel);
    if (gard) {
      gard.teigIder.push(...enhet.teigIder);
    } else {
      const helGard = { ...enhet, bruksnummer: null, teigIder: [...enhet.teigIder] };
      gardene.set(nokkel, helGard);
      result.push(helGard);
    }
  }
  return result;
}

export function sammenlignMatrikkelenheter(a: MatrikkelenhetDraft, b: MatrikkelenhetDraft): number {
  return (
    Number(a.kommunenummer) - Number(b.kommunenummer) ||
    a.gardsnummer - b.gardsnummer ||
    (a.bruksnummer ?? -1) - (b.bruksnummer ?? -1)
  );
}

export function formatMatrikkelnummer(matrikkelenhet: MatrikkelenhetDraft): string {
  const { kommunenummer, gardsnummer, bruksnummer } = matrikkelenhet;
  if (bruksnummer === null) return `${kommunenummer}-${gardsnummer} (hele gårdsnummeret)`;
  return `${kommunenummer}-${gardsnummer}/${bruksnummer}`;
}

function tilNummer(verdi: string | undefined): number | undefined {
  const trimmet = verdi?.trim();
  return trimmet ? Number(trimmet) : undefined;
}

// Nøkkelen er formatMatrikkelnummer, så verdiene følger enheten når hele gårdsnummer slås av og på.
// Bruksnummer ignoreres når hele gårdsnummeret flyttes, siden alle bruksnumrene da beholdes.
export function medNyeMatrikkelnumre(
  matrikkelenheter: MatrikkelenhetDraft[],
  nyeNumre: ReadonlyMap<string, NyttMatrikkelnummerInput>,
): MatrikkelenhetDraft[] {
  return matrikkelenheter.map((enhet) => {
    const input = nyeNumre.get(formatMatrikkelnummer(enhet));
    const nyGardsnummer = tilNummer(input?.gardsnummer);
    const nyBruksnummer = enhet.bruksnummer === null ? undefined : tilNummer(input?.bruksnummer);
    return {
      ...enhet,
      ...(nyGardsnummer !== undefined && { nyGardsnummer }),
      ...(nyBruksnummer !== undefined && { nyBruksnummer }),
    };
  });
}

function utenNyttMatrikkelnummer({
  kommunenummer,
  gardsnummer,
  bruksnummer,
  teigIder,
}: MatrikkelenhetDraft): MatrikkelenhetDraft {
  return { kommunenummer, gardsnummer, bruksnummer, teigIder };
}

function lagNyeNumreInput(
  matrikkelenheter: MatrikkelenhetDraft[],
): Map<string, NyttMatrikkelnummerInput> {
  const nyeNumre = new Map<string, NyttMatrikkelnummerInput>();
  for (const enhet of matrikkelenheter) {
    if (!harNyttMatrikkelnummer(enhet)) continue;
    nyeNumre.set(formatMatrikkelnummer(enhet), {
      gardsnummer: enhet.nyGardsnummer?.toString() ?? "",
      bruksnummer: enhet.nyBruksnummer?.toString() ?? "",
    });
  }
  return nyeNumre;
}

// Legger grensejusteringen til i reguleringen, eller erstatter den på `indeks`. De andre
// grensejusteringene beholdes som de er.
export function medGrensejustering(
  { navn, dato, grensejusteringer }: Omit<ReguleringDetail, "id">,
  grensejustering: GrensejusteringDraft,
  indeks = grensejusteringer.length,
): OpprettReguleringRequest {
  const neste = [...grensejusteringer];
  neste[indeks] = grensejustering;
  return { navn, dato, grensejusteringer: neste };
}

// Deler en lagret grensejustering i det som er valgt og det som er fylt inn, slik skjemaet har dem
// når grensejusteringen opprettes. Null når reguleringen ikke har en grensejustering på `indeks`.
export function lagRedigering(
  { navn, dato, grensejusteringer }: ReguleringDetail,
  indeks: number,
): { grunnlag: Grunnlag; startverdier: Startverdier } | null {
  const grensejustering = grensejusteringer[indeks];
  if (!grensejustering) return null;
  return {
    grunnlag: {
      matrikkelenheter: grensejustering.matrikkelenheter.map(utenNyttMatrikkelnummer),
      teiger: grensejustering.teiger,
      vegadresser: grensejustering.vegadresser.map(utenNyeVegadresser),
    },
    startverdier: {
      navn,
      dato,
      fraKommunenummer: grensejustering.fraKommunenummer,
      tilKommunenummer: grensejustering.tilKommunenummer,
      nyeNumre: lagNyeNumreInput(grensejustering.matrikkelenheter),
      vegvalg: lagVegadressevalg(grensejustering.vegadresser),
    },
  };
}

export type Matrikkelnummer = {
  gardsnummer: number;
  // null er hele gårdsnummeret.
  bruksnummer: number | null;
};

export function nyttMatrikkelnummer(enhet: MatrikkelenhetDraft): Matrikkelnummer {
  return {
    gardsnummer: enhet.nyGardsnummer ?? enhet.gardsnummer,
    bruksnummer: enhet.bruksnummer === null ? null : (enhet.nyBruksnummer ?? enhet.bruksnummer),
  };
}

export function harNyttMatrikkelnummer(enhet: MatrikkelenhetDraft): boolean {
  return enhet.nyGardsnummer !== undefined || enhet.nyBruksnummer !== undefined;
}

export function formatNyttMatrikkelnummer(enhet: MatrikkelenhetDraft): string {
  if (!harNyttMatrikkelnummer(enhet)) return "Uendret";
  return formatNummer(nyttMatrikkelnummer(enhet));
}

function gyldigNummer(nummer: number | undefined): boolean {
  return nummer === undefined || (Number.isInteger(nummer) && nummer > 0);
}

function formatNummer({ gardsnummer, bruksnummer }: Matrikkelnummer) {
  return bruksnummer === null ? `${gardsnummer}` : `${gardsnummer}/${bruksnummer}`;
}

// Finner to enheter i reguleringen som havner på samme nummer i til kommune. Et helt
// gårdsnummer tar med seg bruksnumre vi ikke kjenner, så alt annet som havner på samme
// gårdsnummer regnes som kollisjon.
function forsteKollisjonNyeMatrikkelnummer(matrikkelenheter: MatrikkelenhetDraft[]): string | null {
  const heleGarder = new Set<number>();
  const brukteGarder = new Set<number>();
  const enheter = new Set<string>();
  for (const enhet of matrikkelenheter) {
    const nytt = nyttMatrikkelnummer(enhet);
    const nokkel = formatNummer(nytt);
    if (nytt.bruksnummer === null) {
      if (brukteGarder.has(nytt.gardsnummer)) return nokkel;
      heleGarder.add(nytt.gardsnummer);
    } else {
      if (heleGarder.has(nytt.gardsnummer) || enheter.has(nokkel)) return nokkel;
      enheter.add(nokkel);
    }
    brukteGarder.add(nytt.gardsnummer);
  }
  return null;
}

export function matrikkelnumreITilKommune(
  matrikkelenheter: MatrikkelenhetDraft[],
): Matrikkelnummer[] {
  const numre = new Map<string, Matrikkelnummer>();
  for (const enhet of matrikkelenheter) {
    const nytt = nyttMatrikkelnummer(enhet);
    numre.set(formatNummer(nytt), nytt);
  }
  return [...numre.values()];
}

export function finnOpptattMatrikkelnummer(
  matrikkelenheter: MatrikkelenhetDraft[],
  tilKommunenummer: string,
  eksisterende: Matrikkelnummer[],
): string | null {
  const opptatte = new Set(eksisterende.map(formatNummer));
  for (const enhet of matrikkelenheter) {
    const nytt = formatNummer(nyttMatrikkelnummer(enhet));
    if (opptatte.has(nytt)) {
      return `${formatMatrikkelnummer(enhet)} får ${nytt}, som allerede finnes i ${tilKommunenummer}. Velg et annet nytt matrikkelnummer.`;
    }
  }
  return null;
}

const KOMMUNENUMMER = /^\d{4}$/;

export function validerGrensejustering(grensejustering: GrensejusteringDraft): string | null {
  const { fraKommunenummer, tilKommunenummer, matrikkelenheter, teiger, vegadresser } =
    grensejustering;
  if (!KOMMUNENUMMER.test(fraKommunenummer))
    return "Fra kommune må være et firesifret kommunenummer";
  if (!KOMMUNENUMMER.test(tilKommunenummer))
    return "Til kommune må være et firesifret kommunenummer";
  if (fraKommunenummer === tilKommunenummer) return "Fra og til kommune må være forskjellige";
  if (matrikkelenheter.some((item) => item.kommunenummer !== fraKommunenummer)) {
    return "Alle valgte matrikkelenheter må ligge i fra kommune";
  }
  if (teiger.some((teig) => teig.kommunenummer !== fraKommunenummer)) {
    return "Alle valgte teiger uten matrikkelnummer må ligge i fra kommune";
  }
  const ugyldig = matrikkelenheter.find(
    (item) => !gyldigNummer(item.nyGardsnummer) || !gyldigNummer(item.nyBruksnummer),
  );
  if (ugyldig) {
    return `Nytt matrikkelnummer for ${formatMatrikkelnummer(ugyldig)} må være positive heltall`;
  }
  const kollisjon = forsteKollisjonNyeMatrikkelnummer(matrikkelenheter);
  if (kollisjon) return `Flere matrikkelenheter får matrikkelnummer ${kollisjon} i til kommune`;
  return validerVegadresser(vegadresser, fraKommunenummer);
}
