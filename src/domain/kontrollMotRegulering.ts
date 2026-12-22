import type { Matrikkelenhet } from "@/types/Matrikkelenhet";
import type { ReformSpec } from "./reformSpec";

export type RegelKind = "titleNumber" | "landNumber" | "parcel" | "addressCode" | "addressNumber";

const STOTTEDE_KINDS: string[] = [
  "titleNumber",
  "landNumber",
  "parcel",
  "addressCode",
  "addressNumber",
];

export type Regel = {
  id: number;
  kind: RegelKind;
  fraKommune: string;
  fra: string[];
  tilKommune: string;
  til: string[];
};

export type Regelsett = {
  navn: string;
  regler: Regel[];
  til: Map<string, Regel>;
  fra: Map<string, Regel>;
};

export type Vurdering = {
  status: "ok" | "avvik" | "ikkeBerort" | "ukjent";
  regel?: Regel;
  melding: string;
};

export type Kontrollrad = {
  type: "matrikkelenhet" | "adresse";
  // Samme nøkkel som kartlaget setter på tegningene, så fargen følger vurderingen.
  stilNokkel: string;
  kommunenummer: string;
  nokkel: string;
  vurdering: Vurdering;
};

export type SjekklisteRad = { regel: Regel; status: "ok" | "avvik" | "ikkeSjekket" };

const KIND_NAVN: Record<RegelKind, string> = {
  titleNumber: "Matrikkelnummer",
  landNumber: "Gårdsnummer",
  parcel: "Teig",
  addressCode: "Adressekode",
  addressNumber: "Vegadresse",
};

function nokkel(kind: RegelKind, kommunenummer: string, segmenter: readonly (string | number)[]) {
  return `${kind}|${kommunenummer}|${segmenter.join("/")}`;
}

export function beskrivRegel(regel: Regel): string {
  return `${KIND_NAVN[regel.kind]} ${regel.fraKommune} ${regel.fra.join("/")} → ${regel.tilKommune} ${regel.til.join("/")}`;
}

// Leser KomReg-formatet (`operasjoner`) slik tilAdjust lager det: en `adjust` av en kommune med
// `move` under. Alt annet, som `create`, sier ikke noe om hvor eksisterende objekter skal ligge.
export function lagRegelsett(spec: ReformSpec): Regelsett {
  const regler: Regel[] = [];
  for (const op of spec.operasjoner) {
    if (op.op !== "adjust" || op.kind !== "municipality" || !Array.isArray(op.key)) continue;
    const fraKommune = `${op.key[0]}${op.key[1]}`;
    for (const barn of op.then ?? []) {
      if (barn.op !== "move" || !STOTTEDE_KINDS.includes(barn.kind)) continue;
      const [fylke, kommune, ...til] = barn.to;
      regler.push({
        id: regler.length,
        kind: barn.kind as RegelKind,
        fraKommune,
        fra: (Array.isArray(barn.key) ? barn.key : [barn.key]).map(String),
        tilKommune: `${fylke}${kommune}`,
        til: til.map(String),
      });
    }
  }
  const til = new Map(regler.map((r) => [nokkel(r.kind, r.tilKommune, r.til), r]));
  const fra = new Map(regler.map((r) => [nokkel(r.kind, r.fraKommune, r.fra), r]));
  return { navn: spec.navn, regler, til, fra };
}

// Mottar den parsede filen uten å love noe om formen, siden den kommer fra brukeren.
export function lesReguleringsfil(json: unknown): Regelsett {
  const spec = json as Partial<ReformSpec> | null;
  if (!spec || !Array.isArray(spec.operasjoner)) {
    throw new Error("Filen har ingen operasjoner. Bruk KomReg-formatet (operasjoner).");
  }
  return lagRegelsett({
    ...spec,
    navn: spec.navn ?? "",
    operasjoner: spec.operasjoner,
  } as ReformSpec);
}

// Treffer et objekt på til-siden av en regel, har kjøringen flyttet det. Treffer det på fra-siden,
// ligger det igjen. Til-siden gjelder først, siden et nummer kan være både mål og kilde.
function slaOpp(
  regelsett: Regelsett,
  kind: RegelKind,
  kommunenummer: string,
  segmenter: (string | number)[],
): Vurdering | undefined {
  const key = nokkel(kind, kommunenummer, segmenter);
  const mal = regelsett.til.get(key);
  if (mal) {
    return { status: "ok", regel: mal, melding: `Flyttet som regulert (${beskrivRegel(mal)})` };
  }
  const kilde = regelsett.fra.get(key);
  if (kilde) {
    return {
      status: "avvik",
      regel: kilde,
      melding: `Ligger igjen i ${kommunenummer}, skulle til ${kilde.tilKommune} (${beskrivRegel(kilde)})`,
    };
  }
  return undefined;
}

function velg(funn: (Vurdering | undefined)[]): Vurdering {
  const treff = funn.filter((vurdering) => vurdering !== undefined);
  return (
    treff.find((vurdering) => vurdering.status === "avvik") ??
    treff[0] ?? { status: "ikkeBerort", melding: "Ikke med i reguleringen" }
  );
}

function vurderEnhet(regelsett: Regelsett, enhet: Matrikkelenhet): Vurdering {
  const { kommunenummer, gardsnummer, bruksnummer } = enhet.matrikkelnummer;
  const teiger = enhet.features.map((teig) =>
    slaOpp(regelsett, "parcel", kommunenummer, [teig.properties.lokalid]),
  );
  if (gardsnummer === 0) return velg(teiger);
  return velg([
    ...teiger,
    slaOpp(regelsett, "titleNumber", kommunenummer, [gardsnummer, bruksnummer]),
    slaOpp(regelsett, "landNumber", kommunenummer, [gardsnummer]),
  ]);
}

export function matrikkelenhetNokkel(enhet: Matrikkelenhet): string {
  const { gardsnummer, bruksnummer } = enhet.matrikkelnummer;
  if (gardsnummer !== 0) return `${gardsnummer}/${bruksnummer}`;
  return `uten nr (teig ${enhet.features.map((teig) => teig.properties.lokalid).join(", ")})`;
}

export function adresseStilNokkel(
  kommunenummer: string,
  adressekode: number | undefined,
  nummer: number | undefined,
  bokstav: string | undefined,
) {
  return `adresse:${kommunenummer}/${adressekode}/${nummer}${bokstav ?? ""}`;
}

export function vurder(regelsett: Regelsett | null, enheter: Matrikkelenhet[]): Kontrollrad[] {
  const ukjent: Vurdering = { status: "ukjent", melding: "Ingen reguleringsfil lastet" };
  const rader: Kontrollrad[] = [];
  const sett = new Set<string>();

  for (const enhet of enheter) {
    rader.push({
      type: "matrikkelenhet",
      stilNokkel: `enhet:${enhet.id}`,
      kommunenummer: enhet.matrikkelnummer.kommunenummer,
      nokkel: matrikkelenhetNokkel(enhet),
      vurdering: regelsett ? vurderEnhet(regelsett, enhet) : ukjent,
    });

    for (const adresse of enhet.addresses ?? []) {
      const kommunenummer = adresse.kommunenummer ?? enhet.matrikkelnummer.kommunenummer;
      const stilNokkel = adresseStilNokkel(
        kommunenummer,
        adresse.adressekode,
        adresse.nummer,
        adresse.bokstav,
      );
      if (sett.has(stilNokkel)) continue;
      sett.add(stilNokkel);
      const vurdering =
        regelsett && adresse.adressekode !== undefined && adresse.nummer !== undefined
          ? velg([
              slaOpp(regelsett, "addressNumber", kommunenummer, [
                adresse.adressekode,
                adresse.nummer,
              ]),
              slaOpp(regelsett, "addressCode", kommunenummer, [adresse.adressekode]),
            ])
          : ukjent;
      rader.push({
        type: "adresse",
        stilNokkel,
        kommunenummer,
        nokkel:
          `${adresse.adressenavn ?? ""} ${adresse.adressekode}/${adresse.nummer}${adresse.bokstav ?? ""}`.trim(),
        vurdering,
      });
    }
  }
  return rader;
}

export function lagSjekkliste(regelsett: Regelsett, rader: Kontrollrad[]): SjekklisteRad[] {
  const statusPerRegel = new Map<number, "ok" | "avvik">();
  for (const { vurdering } of rader) {
    if (vurdering.regel && (vurdering.status === "ok" || vurdering.status === "avvik")) {
      // Et avvik skal ikke skjules av en annen enhet som er ok under samme regel.
      if (statusPerRegel.get(vurdering.regel.id) !== "avvik") {
        statusPerRegel.set(vurdering.regel.id, vurdering.status);
      }
    }
  }
  return regelsett.regler.map((regel) => ({
    regel,
    status: statusPerRegel.get(regel.id) ?? "ikkeSjekket",
  }));
}

export type OppsummeringsRad = { navn: string; totalt: number; ok: number; avvik: number };

export type Oppsummering = {
  totalt: OppsummeringsRad;
  perKind: OppsummeringsRad[];
  perKommuner: OppsummeringsRad[];
};

// Hvor mye av reguleringen som er sjekket mot det som er hentet, og hvor mange avvik det ga.
export function lagOppsummering(sjekkliste: SjekklisteRad[]): Oppsummering {
  function grupper(navnPer: (rad: SjekklisteRad) => string): OppsummeringsRad[] {
    const perNavn = new Map<string, OppsummeringsRad>();
    for (const rad of sjekkliste) {
      const navn = navnPer(rad);
      const oppforing = perNavn.get(navn) ?? { navn, totalt: 0, ok: 0, avvik: 0 };
      oppforing.totalt++;
      if (rad.status === "ok") oppforing.ok++;
      if (rad.status === "avvik") oppforing.avvik++;
      perNavn.set(navn, oppforing);
    }
    return [...perNavn.values()];
  }
  return {
    totalt: grupper(() => "Totalt")[0] ?? { navn: "Totalt", totalt: 0, ok: 0, avvik: 0 },
    perKind: grupper(({ regel }) => KIND_NAVN[regel.kind]),
    perKommuner: grupper(({ regel }) => `${regel.fraKommune} → ${regel.tilKommune}`),
  };
}

export function tilCsv(rader: Kontrollrad[]): string {
  const celle = (verdi: string) => `"${verdi.replaceAll('"', '""')}"`;
  return [
    "kommune;type;nokkel;status;melding",
    ...rader.map((rad) =>
      [
        rad.kommunenummer,
        rad.type,
        celle(rad.nokkel),
        rad.vurdering.status,
        celle(rad.vurdering.melding),
      ].join(";"),
    ),
  ].join("\n");
}
