import { describe, expect, it } from "vite-plus/test";
import {
  kommuneFarge,
  lagKontrollsammendrag,
  sammenlignFoerEtter,
  utenMatrikkelenhet,
} from "./kontroll";
import type { Matrikkelenhet } from "@/types/Matrikkelenhet";

function enhet(
  kommunenummer: string,
  gardsnummer: number,
  bruksnummer: number,
  teigIder: number[],
  extra: Partial<Matrikkelenhet> = {},
): Matrikkelenhet {
  return {
    id: `${kommunenummer}/${gardsnummer}/${bruksnummer}`,
    matrikkelnummer: { kommunenummer, gardsnummer, bruksnummer },
    features: teigIder.map((lokalid) => ({
      properties: { lokalid },
      geometry: { type: "Polygon" as const, coordinates: [[[0, 0]]] },
      type: "Parcel",
    })),
    ...extra,
  };
}

describe("lagKontrollsammendrag", () => {
  it("teller per kommune og sorterer matrikkelnumrene", () => {
    const sammendrag = lagKontrollsammendrag([
      enhet("1578", 12, 3, [1, 2]),
      enhet("1578", 2, 10, [3]),
      enhet("1578", 0, 0, [4]),
      enhet("1811", 5, 1, [5], {
        addresses: [{ kommunenummer: "1811", adressekode: 51505, nummer: 3045 }],
      }),
    ]);

    expect(sammendrag.kommuner).toEqual([
      {
        kommunenummer: "1578",
        matrikkelenheter: 3,
        teiger: 4,
        adresser: 0,
        utenMatrikkelnummer: 1,
        matrikkelnumre: ["2/10", "12/3"],
      },
      {
        kommunenummer: "1811",
        matrikkelenheter: 1,
        teiger: 1,
        adresser: 1,
        utenMatrikkelnummer: 0,
        matrikkelnumre: ["5/1"],
      },
    ]);
    expect(sammendrag.delteTeiger).toEqual([]);
  });

  it("melder teig som matrikkelenheter i flere kommuner deler", () => {
    const { delteTeiger } = lagKontrollsammendrag([
      enhet("1578", 1, 1, [7]),
      enhet("1811", 1, 1, [7, 8]),
    ]);

    expect(delteTeiger).toEqual([{ teigId: 7, kommunenumre: ["1578", "1811"] }]);
  });
});

describe("kommuneFarge", () => {
  it("gir samme farge for samme kommune og ulik for ulike kommuner", () => {
    expect(kommuneFarge("1578")).toBe(kommuneFarge("1578"));
    expect(kommuneFarge("1578")).not.toBe(kommuneFarge("1811"));
  });
});

describe("utenMatrikkelenhet", () => {
  it("fjerner også enhetene som deler teig", () => {
    const a = enhet("1578", 1, 1, [1], { connectedToOtherUnits: ["1578/1/2"] });
    const b = enhet("1578", 1, 2, [1], { connectedToOtherUnits: ["1578/1/1"] });
    const c = enhet("1578", 2, 1, [2]);
    const alle = new Map([a, b, c].map((e) => [e.id, e]));

    expect([...utenMatrikkelenhet(alle, a.id).keys()]).toEqual([c.id]);
  });
});

describe("sammenlignFoerEtter", () => {
  it("teller teiger som har skiftet kommune, ligger i ro eller ikke er hentet", () => {
    const foer = [enhet("1525", 1, 1, [1, 2]), enhet("1525", 2, 1, [3]), enhet("1525", 3, 1, [4])];
    const na = [enhet("1578", 1, 1, [1, 2]), enhet("1525", 2, 1, [3])];

    expect(sammenlignFoerEtter(foer, na)).toEqual({
      flyttet: [{ fra: "1525", til: "1578", antall: 2 }],
      uendret: 1,
      ikkeHentet: 1,
    });
  });
});
