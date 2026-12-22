import { describe, expect, it } from "vite-plus/test";
import {
  lagOppsummering,
  lagRegelsett,
  lagSjekkliste,
  lesReguleringsfil,
  tilCsv,
  vurder,
} from "./kontrollMotRegulering";
import type { ReformSpec } from "./reformSpec";
import type { Matrikkelenhet } from "@/types/Matrikkelenhet";

const spec: ReformSpec = {
  navn: "test",
  ikrafttredelse: "2027-01-01",
  operasjoner: [
    {
      op: "adjust",
      kind: "municipality",
      key: ["50", "60"],
      // eslint-disable-next-line unicorn/no-thenable -- `then` er feltnavnet i reform-formatet.
      then: [
        { op: "move", kind: "titleNumber", key: [90, 4], to: ["18", "11", 121, 1] },
        { op: "move", kind: "landNumber", key: 95, to: ["18", "11", 130] },
        { op: "move", kind: "parcel", key: 777, to: ["18", "11", 777] },
        { op: "move", kind: "addressNumber", key: [51505, 3045], to: ["18", "11", 51505, 3045] },
      ],
    },
  ],
} as ReformSpec;

function enhet(
  kommunenummer: string,
  gardsnummer: number,
  bruksnummer: number,
  teigIder: number[] = [1],
  extra: Partial<Matrikkelenhet> = {},
): Matrikkelenhet {
  return {
    id: `${kommunenummer}/${gardsnummer}/${bruksnummer}/${teigIder.join(",")}`,
    matrikkelnummer: { kommunenummer, gardsnummer, bruksnummer },
    features: teigIder.map((lokalid) => ({
      properties: { lokalid },
      geometry: { type: "Polygon" as const, coordinates: [[[0, 0]]] },
      type: "Parcel",
    })),
    ...extra,
  };
}

function status(e: Matrikkelenhet) {
  return vurder(lagRegelsett(spec), [e])[0]?.vurdering.status;
}

describe("vurder", () => {
  it("godtar matrikkelenhet som ligger der reguleringen flyttet den", () => {
    expect(status(enhet("1811", 121, 1))).toBe("ok");
  });

  it("godtar hele gårdsnummeret på målet og beholder bruksnummeret", () => {
    expect(status(enhet("1811", 130, 7))).toBe("ok");
  });

  it("melder avvik når enheten ligger igjen i gammel kommune", () => {
    expect(status(enhet("5060", 90, 4))).toBe("avvik");
    expect(status(enhet("5060", 95, 2))).toBe("avvik");
  });

  it("sier ikke noe om enheter reguleringen ikke berører", () => {
    expect(status(enhet("5060", 1, 1))).toBe("ikkeBerort");
  });

  it("vurderer nullnumre etter teig-ID", () => {
    expect(status(enhet("1811", 0, 0, [777]))).toBe("ok");
    expect(status(enhet("5060", 0, 0, [777]))).toBe("avvik");
  });

  it("vurderer adresser, og et avvik går foran ok", () => {
    const adresse = (kommunenummer: string) => ({
      addresses: [{ kommunenummer, adressekode: 51505, nummer: 3045 }],
    });
    const rader = vurder(lagRegelsett(spec), [
      enhet("1811", 1, 1, [1], adresse("1811")),
      enhet("5060", 2, 2, [2], adresse("5060")),
    ]);
    expect(rader.filter((r) => r.type === "adresse").map((r) => r.vurdering.status)).toEqual([
      "ok",
      "avvik",
    ]);
  });

  it("gir ukjent uten reguleringsfil", () => {
    expect(vurder(null, [enhet("1811", 121, 1)])[0]?.vurdering.status).toBe("ukjent");
  });
});

describe("lagSjekkliste", () => {
  it("viser hvilke regler som er sjekket", () => {
    const regelsett = lagRegelsett(spec);
    const rader = vurder(regelsett, [enhet("1811", 121, 1), enhet("5060", 95, 2)]);
    expect(lagSjekkliste(regelsett, rader).map((r) => r.status)).toEqual([
      "ok",
      "avvik",
      "ikkeSjekket",
      "ikkeSjekket",
    ]);
  });
});

describe("lagOppsummering", () => {
  it("teller sjekkede regler og avvik totalt, per type og per kommunepar", () => {
    const regelsett = lagRegelsett(spec);
    const rader = vurder(regelsett, [enhet("1811", 121, 1), enhet("5060", 95, 2)]);
    const oppsummering = lagOppsummering(lagSjekkliste(regelsett, rader));

    expect(oppsummering.totalt).toEqual({ navn: "Totalt", totalt: 4, ok: 1, avvik: 1 });
    expect(oppsummering.perKind.find((r) => r.navn === "Gårdsnummer")).toEqual({
      navn: "Gårdsnummer",
      totalt: 1,
      ok: 0,
      avvik: 1,
    });
    expect(oppsummering.perKommuner).toEqual([{ navn: "5060 → 1811", totalt: 4, ok: 1, avvik: 1 }]);
  });
});

describe("lesReguleringsfil", () => {
  it("avviser filer uten operasjoner", () => {
    expect(() => lesReguleringsfil({ endringer: [] })).toThrow("operasjoner");
  });
});

describe("tilCsv", () => {
  it("lager én rad per objekt med anførselstegn rundt tekst", () => {
    const csv = tilCsv(vurder(lagRegelsett(spec), [enhet("1811", 121, 1)]));
    expect(csv.split("\n")[0]).toBe("kommune;type;nokkel;status;melding");
    expect(csv).toContain('1811;matrikkelenhet;"121/1";ok;"Flyttet som regulert');
  });
});
