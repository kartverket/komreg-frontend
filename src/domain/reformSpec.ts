import type { components } from "@/api/regulering-api";
import {
  nyttMatrikkelnummer,
  type GrensejusteringDraft,
  type MatrikkelenhetDraft,
  type OpprettReguleringRequest,
  type ReguleringDetail,
  type TeigDraft,
} from "./regulering";
import type { Veg, VegadresseDraft } from "./vegadresse";

// Typene er generert fra OpenAPI-dokumentet til regulering-api. Formatet er beskrevet i
// komreg-backend/docs/reform-format.md.
type Schemas = components["schemas"];
export type ReformSpec = Schemas["ReformSpec"];
type Kind = Schemas["Kind"];
type KeySpec = Schemas["KeySpec"];
type MoveOp = Schemas["MoveOp"];
type OpSpec = Schemas["OpSpec"];
type PathSpec = Schemas["PathSpec"];
type AdjustOp = Schemas["AdjustOp"];
type CreateOp = Schemas["CreateOp"];
type Segment = Schemas["Segment"];

// Kommunenummeret er fylke (2 siffer) og løpenummer (2 siffer) sammen.
function kommuneNokkel(kommunenummer: string): [string, string] {
  return [kommunenummer.slice(0, 2), kommunenummer.slice(2)];
}

function segmenter(key: PathSpec): Segment[] {
  return Array.isArray(key) ? key : [key];
}

type Kommune = [string, string];

function tilMatrikkelMoves(matrikkelenheter: MatrikkelenhetDraft[], til: Kommune): MoveOp[] {
  const then: MoveOp[] = [];
  for (const enhet of matrikkelenheter) {
    const nytt = nyttMatrikkelnummer(enhet);
    const hel = enhet.bruksnummer === null || nytt.bruksnummer === null;
    then.push(
      hel
        ? {
            op: "move",
            kind: "landNumber",
            key: enhet.gardsnummer,
            to: [...til, nytt.gardsnummer],
          }
        : {
            op: "move",
            kind: "titleNumber",
            key: [enhet.gardsnummer, enhet.bruksnummer!],
            to: [...til, nytt.gardsnummer, nytt.bruksnummer!],
          },
    );
  }

  return then;
}

function tilTeigMoves(teiger: TeigDraft[], til: Kommune): MoveOp[] {
  return teiger.map((teig): MoveOp => ({
    op: "move",
    kind: "parcel",
    key: teig.teigId,
    to: [...til, teig.teigId],
  }));
}

// Bokstaven på et husnummer kan ikke uttrykkes i formatet, siden `addressNumber` bare er et tall.
// Adresser med samme nummer og ulik bokstav flyttes derfor samlet.
function tilVegadresseMoves(vegadresser: VegadresseDraft[], til: Kommune): MoveOp[] {
  const then: MoveOp[] = [];
  const flyttedeVeger = new Set<number>();
  const flyttedeHusnumre = new Map<string, string>();
  for (const { veg, husnummer, nyVeg, nyttHusnummer, heleVegen } of vegadresser) {
    if (heleVegen) {
      // Hver adresse på vegen gir en egen draft, men vegen skal bare flyttes én gang.
      if (flyttedeVeger.has(veg.adressekode)) continue;
      flyttedeVeger.add(veg.adressekode);
      then.push({
        op: "move",
        kind: "addressCode",
        key: veg.adressekode,
        to: [...til, veg.adressekode],
      });
      continue;
    }
    const key = [veg.adressekode, husnummer.nummer];
    const to = [...til, (nyVeg ?? veg).adressekode, (nyttHusnummer ?? husnummer).nummer];
    // Bokstavene på et husnummer (8A, 8B, 8C) er én flytting, siden formatet bare har nummeret.
    const nokkel = key.join("-");
    const forrigeMal = flyttedeHusnumre.get(nokkel);
    if (forrigeMal === undefined) flyttedeHusnumre.set(nokkel, to.join("-"));
    else if (forrigeMal === to.join("-")) continue;
    else throw new Error("Adresser med samme husnummer må flyttes samlet, uavhengig av bokstav");
    then.push({ op: "move", kind: "addressNumber", key, to });
  }
  return then;
}

// En grensejustering er én `adjust` av fra kommune. Kommunen står i ro, og flyttingene under den
// har pivoter relativt til kommunen. Målene (`to`) er alltid fulle nøkler fra roten.
function tilAdjust(grensejustering: GrensejusteringDraft): AdjustOp {
  const til = kommuneNokkel(grensejustering.tilKommunenummer);
  return {
    op: "adjust",
    kind: "municipality",
    key: kommuneNokkel(grensejustering.fraKommunenummer),
    // eslint-disable-next-line unicorn/no-thenable -- `then` er feltnavnet i reform-formatet.
    then: [
      ...tilMatrikkelMoves(grensejustering.matrikkelenheter, til),
      ...tilTeigMoves(grensejustering.teiger, til),
      ...tilVegadresseMoves(grensejustering.vegadresser, til),
    ],
  };
}

// Nye veger opprettes i til kommune før adressene flyttes dit. `derivedFrom` er vegen de
// avledes fra i fra kommune. Nøklene er hele stier fra roten, så de kan ikke ligge under `adjust`.
// Hver veg opprettes én gang for hele reguleringen, i den første grensejusteringen som bruker
// den. En adressekode i en til kommune kan bare avledes fra én veg.
function tilCreates(grensejusteringer: GrensejusteringDraft[]): CreateOp[][] {
  const kilder = new Map<string, string>();
  return grensejusteringer.map((grensejustering) => {
    const til = kommuneNokkel(grensejustering.tilKommunenummer);
    const fra = kommuneNokkel(grensejustering.fraKommunenummer);
    const creates: CreateOp[] = [];
    for (const { veg, nyVeg } of grensejustering.vegadresser) {
      if (!nyVeg?.ny) continue;
      const nokkel = `${grensejustering.tilKommunenummer}-${nyVeg.adressekode}`;
      const kilde = `${grensejustering.fraKommunenummer}-${veg.adressekode}`;
      const forrigeKilde = kilder.get(nokkel);
      if (forrigeKilde === undefined) {
        kilder.set(nokkel, kilde);
        creates.push({
          op: "create",
          kind: "addressCode",
          key: [...til, nyVeg.adressekode],
          derivedFrom: [...fra, veg.adressekode],
        });
      } else if (forrigeKilde !== kilde) {
        throw new Error(
          `Adressekoden ${nyVeg.adressekode} i ${grensejustering.tilKommunenummer} kan bare brukes til én ny veg`,
        );
      }
    }
    return creates;
  });
}

export function tilReformSpec({
  navn,
  dato,
  grensejusteringer,
}: OpprettReguleringRequest): ReformSpec {
  const creates = tilCreates(grensejusteringer);
  return {
    navn,
    ikrafttredelse: dato,
    operasjoner: grensejusteringer.flatMap((gj, indeks) => [
      ...(creates[indeks] ?? []),
      tilAdjust(gj),
    ]),
  };
}

const STOTTEDE_KINDS: Kind[] = [
  "landNumber",
  "titleNumber",
  "parcel",
  "addressCode",
  "addressNumber",
];

function kommunenummer([fylke, kommune]: KeySpec): string {
  return `${fylke}${kommune}`;
}

// Specen har bare adressekoden, så navnet vises som koden.
function vegFraKode(adressekode: Segment | undefined): Veg {
  return { adressekode: Number(adressekode), adressenavn: `Adressekode ${adressekode}` };
}

// Støtter bare det tilAdjust lager: en `adjust` av en kommune med enkle `move` under, alle til
// samme kommune. Kaster på alt annet i stedet for å vise en ufullstendig grensejustering.
function fraAdjust(op: OpSpec, nyeVeger: ReadonlySet<string>): GrensejusteringDraft {
  if (op.op !== "adjust" || op.kind !== "municipality" || !Array.isArray(op.key)) {
    throw new Error(
      `Ikke implementert: støtter bare "adjust" av en kommune, ikke "${op.op}" av "${op.kind}"`,
    );
  }
  const fra = kommunenummer(op.key);
  const grensejustering: GrensejusteringDraft = {
    fraKommunenummer: fra,
    tilKommunenummer: "",
    matrikkelenheter: [],
    teiger: [],
    vegadresser: [],
  };

  for (const barn of op.then ?? []) {
    if (barn.op !== "move" || barn.then?.length) {
      throw new Error(`Ikke implementert: støtter bare enkle flyttinger, ikke "${barn.op}"`);
    }
    if (!STOTTEDE_KINDS.includes(barn.kind)) {
      throw new Error(`Ikke implementert: flytting av "${barn.kind}"`);
    }
    const til = kommunenummer(barn.to);
    grensejustering.tilKommunenummer ||= til;
    if (til !== grensejustering.tilKommunenummer) {
      throw new Error("Ikke implementert: en grensejustering kan bare flytte til én kommune");
    }
    const key = segmenter(barn.key);
    const [, , ...mal] = barn.to;

    if (barn.kind === "landNumber" || barn.kind === "titleNumber") {
      const [gardsnummer, bruksnummer] = key;
      const [nyGardsnummer, nyBruksnummer] = mal;
      grensejustering.matrikkelenheter.push({
        kommunenummer: fra,
        gardsnummer: Number(gardsnummer),
        bruksnummer: barn.kind === "landNumber" ? null : Number(bruksnummer),
        teigIder: [],
        ...(nyGardsnummer !== gardsnummer && { nyGardsnummer: Number(nyGardsnummer) }),
        ...(barn.kind === "titleNumber" &&
          nyBruksnummer !== bruksnummer && { nyBruksnummer: Number(nyBruksnummer) }),
      });
    } else if (barn.kind === "parcel") {
      grensejustering.teiger.push({ kommunenummer: fra, teigId: Number(key[0]) });
    } else if (barn.kind === "addressCode") {
      // Adressene på vegen er ikke i specen. Husnummeret er en plassholder, `heleVegen` er det som gjelder.
      grensejustering.vegadresser.push({
        kommunenummer: fra,
        veg: vegFraKode(key[0]),
        husnummer: { nummer: 0, bokstav: "" },
        nyVeg: vegFraKode(mal[0]),
        heleVegen: true,
      });
    } else if (barn.kind === "addressNumber") {
      const [adressekode, nummer] = key;
      const [nyAdressekode, nyttNummer] = mal;
      grensejustering.vegadresser.push({
        kommunenummer: fra,
        veg: vegFraKode(adressekode),
        husnummer: { nummer: Number(nummer), bokstav: "" },
        nyVeg: {
          ...vegFraKode(nyAdressekode),
          ...(nyeVeger.has(`${til}-${nyAdressekode}`) && { ny: true as const }),
        },
        ...(nyttNummer !== nummer && {
          nyttHusnummer: { nummer: Number(nyttNummer), bokstav: "" },
        }),
      });
    }
  }

  return grensejustering;
}

// Hver `adjust` på rotnivå er én grensejustering. Specen har ikke teig-IDene til
// matrikkelenhetene, adressenavn, husnummerbokstaver eller adressene på en veg som flyttes hel
// (`addressCode`), så de blir tomme eller får en plassholder.
export function fraReformSpec(id: number, spec: ReformSpec): ReguleringDetail {
  // Nøkkel: kommunenummer og adressekode til en ny veg.
  const nyeVeger = new Set<string>();
  const creates: OpSpec[] = [];
  const grensejusteringer: GrensejusteringDraft[] = [];
  for (const op of spec.operasjoner) {
    if (op.op === "create" && op.kind === "addressCode" && Array.isArray(op.key)) {
      const [fylke, kommune, kode] = op.key;
      nyeVeger.add(`${fylke}${kommune}-${kode}`);
      creates.push(op);
    } else {
      grensejusteringer.push(fraAdjust(op, nyeVeger));
    }
  }
  // Skjemaet lagrer bare vegene som adressene flyttes til. En `create` som ikke kan gjenskapes
  // fra flyttingene (uten flytting, med payload, barn eller en annen kilde) ville gått tapt
  // eller blitt endret når reguleringen lagres igjen.
  const forventet = new Set(
    tilCreates(grensejusteringer)
      .flat()
      .map((op) => JSON.stringify(op)),
  );
  if (creates.some((op) => !forventet.has(JSON.stringify(op)))) {
    throw new Error(
      'Ikke implementert: støtter bare "create" av en adressekode som adresser flyttes til, uten payload eller barn',
    );
  }
  return { id, navn: spec.navn, dato: spec.ikrafttredelse, grensejusteringer };
}
