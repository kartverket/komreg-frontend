import { describe, expect, it } from "vite-plus/test";
import {
  finnVegMedSammeNavn,
  formatHusnummergruppe,
  formatNyVegadresse,
  formatVeg,
  formatVegadresse,
  grupperPaHusnummer,
  grupperPaVeg,
  gyldigAdressekode,
  lagVegadresseDrafts,
  nyeAdressekoder,
  type VegadresseDraft,
} from "./vegadresse";

const storgata = { adressekode: 1234, adressenavn: "Storgata" };
const kirkevegen = { adressekode: 5678, adressenavn: "Kirkevegen" };

const vegadresse: VegadresseDraft = {
  kommunenummer: "0301",
  veg: storgata,
  husnummer: { nummer: 5, bokstav: "" },
};

const flyttet: VegadresseDraft = { ...vegadresse, nyVeg: kirkevegen };

describe("lagVegadresseDrafts", () => {
  const adresse = { kommunenummer: "0301", adressekode: 1234, nummer: 5, adressenavn: "Storgata" };

  it("gir én vegadresse per adresse, med bokstav", () => {
    expect(lagVegadresseDrafts([adresse, { ...adresse, bokstav: "A" }])).toEqual([
      vegadresse,
      { ...vegadresse, husnummer: { nummer: 5, bokstav: "A" } },
    ]);
  });

  it("hopper over adresser uten adressekode eller nummer", () => {
    const adresser = [
      { ...adresse, adressekode: undefined },
      { ...adresse, nummer: undefined },
    ];
    expect(lagVegadresseDrafts(adresser)).toEqual([]);
  });
});

describe("formatVegadresse og formatNyVegadresse", () => {
  it("viser dagens og ny adresse", () => {
    expect(formatVegadresse({ ...vegadresse, husnummer: { nummer: 5, bokstav: "A" } })).toBe(
      "Storgata 5A",
    );
    expect(formatNyVegadresse(vegadresse)).toBe("Ikke valgt");
    expect(formatNyVegadresse(flyttet)).toBe("Kirkevegen 5");
    expect(formatNyVegadresse({ ...flyttet, nyttHusnummer: { nummer: 7, bokstav: "B" } })).toBe(
      "Kirkevegen 7B",
    );
  });

  it("markerer en ny veg", () => {
    expect(formatVeg(storgata)).toBe("Storgata (1234)");
    expect(formatVeg({ ...storgata, ny: true })).toBe("Storgata (1234, ny veg)");
  });
});

describe("gyldigAdressekode", () => {
  it("godtar heltall fra 1 til 99998", () => {
    for (const kode of ["1", " 51505 ", "99998"]) expect(gyldigAdressekode(kode)).toBe(true);
  });

  it("avviser alt annet", () => {
    for (const kode of ["", "0", "99999", "abc", "12a", "-5", "1.5"]) {
      expect(gyldigAdressekode(kode)).toBe(false);
    }
  });
});

describe("grupperPaHusnummer", () => {
  it("samler bokstavene på samme husnummer", () => {
    const medA = { ...vegadresse, husnummer: { nummer: 5, bokstav: "A" } };
    const annen = { ...vegadresse, husnummer: { nummer: 7, bokstav: "" } };
    const grupper = grupperPaHusnummer([vegadresse, annen, medA]);
    expect(grupper).toEqual([
      { nokkel: "0301-1234-5", adresser: [vegadresse, medA] },
      { nokkel: "0301-1234-7", adresser: [annen] },
    ]);
    expect(formatHusnummergruppe(grupper[0]!.adresser)).toBe("Storgata 5, 5A");
  });
});

describe("grupperPaVeg", () => {
  it("samler adressene per veg i fra kommune", () => {
    const annen = { ...vegadresse, husnummer: { nummer: 7, bokstav: "" } };
    const paKirkevegen = { ...vegadresse, veg: kirkevegen };
    expect(grupperPaVeg([vegadresse, paKirkevegen, annen])).toEqual([
      { nokkel: "0301-1234", veg: storgata, adresser: [vegadresse, annen] },
      { nokkel: "0301-5678", veg: kirkevegen, adresser: [paKirkevegen] },
    ]);
  });
});

describe("finnVegMedSammeNavn", () => {
  it("finner vegen med samme navn, uansett store og små bokstaver", () => {
    const storgataITilKommune = { adressekode: 9999, adressenavn: "STORGATA" };
    const kandidater = [{ adressekode: 9998, adressenavn: "Storgata øst" }, storgataITilKommune];
    expect(finnVegMedSammeNavn(storgata, kandidater)).toBe(storgataITilKommune);
  });

  it("gir undefined når ingen veg har samme navn", () => {
    expect(finnVegMedSammeNavn(storgata, [kirkevegen])).toBeUndefined();
  });
});

describe("nyeAdressekoder", () => {
  it("gir hver valgt veg én gang", () => {
    expect(nyeAdressekoder([vegadresse, flyttet, flyttet])).toEqual([5678]);
  });
});
