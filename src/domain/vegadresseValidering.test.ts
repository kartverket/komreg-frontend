import { describe, expect, it } from "vite-plus/test";
import type { VegadresseDraft } from "./vegadresse";
import { finnKollisjoner, finnOpptattVegadresse, validerVegadresser } from "./vegadresseValidering";

const storgata = { adressekode: 1234, adressenavn: "Storgata" };
const kirkevegen = { adressekode: 5678, adressenavn: "Kirkevegen" };

const vegadresse: VegadresseDraft = {
  kommunenummer: "0301",
  veg: storgata,
  husnummer: { nummer: 5, bokstav: "" },
};

const flyttet: VegadresseDraft = { ...vegadresse, nyVeg: kirkevegen };

describe("finnKollisjoner", () => {
  const eksisterende = [{ adressekode: 5678, husnummer: { nummer: 5, bokstav: "" } }];

  it("markerer adresser som havner på en adresse som finnes", () => {
    expect(finnKollisjoner([flyttet], eksisterende)).toEqual(new Set(["0301-1234-5"]));
  });

  it("markerer begge adressene når to havner på samme adresse", () => {
    const annen = { ...flyttet, husnummer: { nummer: 7, bokstav: "" } };
    const kollisjon = { ...annen, nyttHusnummer: { nummer: 5, bokstav: "" } };
    expect(finnKollisjoner([flyttet, kollisjon], [])).toEqual(
      new Set(["0301-1234-5", "0301-1234-7"]),
    );
  });

  it("ser bort fra adresser uten valgt veg", () => {
    expect(finnKollisjoner([vegadresse, vegadresse], eksisterende)).toEqual(new Set());
  });
});

describe("validerVegadresser", () => {
  it("godtar adresser med valgt veg", () => {
    expect(validerVegadresser([flyttet], "0301")).toBeNull();
  });

  it("avviser adresser utenfor fra kommune", () => {
    expect(validerVegadresser([flyttet], "0303")).toMatch("fra kommune");
  });

  it("avviser adresser uten valgt veg", () => {
    expect(validerVegadresser([vegadresse], "0301")).toMatch(
      "Velg veg i til kommune for Storgata 5",
    );
  });

  it("avviser husnummer som ikke er positive heltall", () => {
    for (const nummer of [Number.NaN, 0]) {
      const ugyldig = { ...flyttet, nyttHusnummer: { nummer, bokstav: "" } };
      expect(validerVegadresser([ugyldig], "0301")).toMatch("for eksempel 12");
    }
  });

  it("avviser to adresser som havner på samme adresse", () => {
    const annen = { ...flyttet, husnummer: { nummer: 7, bokstav: "" } };
    const kollisjon = { ...annen, nyttHusnummer: { nummer: 5, bokstav: "" } };
    expect(validerVegadresser([flyttet, kollisjon], "0301")).toMatch("Kirkevegen 5");
  });

  it("godtar samme nummer med ulik bokstav", () => {
    const annen = { ...flyttet, husnummer: { nummer: 7, bokstav: "" } };
    const medBokstav = { ...annen, nyttHusnummer: { nummer: 5, bokstav: "A" } };
    expect(validerVegadresser([flyttet, medBokstav], "0301")).toBeNull();
  });
});

describe("finnOpptattVegadresse", () => {
  const eksisterende = [{ adressekode: 5678, husnummer: { nummer: 5, bokstav: "" } }];

  it("avviser en adresse som finnes på vegen i til kommune", () => {
    expect(finnOpptattVegadresse([flyttet], "0302", eksisterende)).toMatch(
      "Storgata 5 får Kirkevegen 5, som allerede finnes i 0302",
    );
  });

  it("godtar et ledig husnummer", () => {
    const ledig = { ...flyttet, nyttHusnummer: { nummer: 5, bokstav: "B" } };
    expect(finnOpptattVegadresse([ledig], "0302", eksisterende)).toBeNull();
  });
});
