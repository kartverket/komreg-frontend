import { describe, expect, it } from "vite-plus/test";
import { utenNyeVegadresser, type VegadresseDraft } from "./vegadresse";
import {
  adressekodeForSjekk,
  lagVegadressevalg,
  medNyeVegadresser,
  tomtVegadressevalg,
  type EgetVegmal,
  type Vegadressevalg,
  type Vegmal,
} from "./vegvalg";

const storgata = { adressekode: 1234, adressenavn: "Storgata" };
const kirkevegen = { adressekode: 5678, adressenavn: "Kirkevegen" };

const vegadresse: VegadresseDraft = {
  kommunenummer: "0301",
  veg: storgata,
  husnummer: { nummer: 5, bokstav: "" },
};

const flyttet: VegadresseDraft = { ...vegadresse, nyVeg: kirkevegen };
const kirkevegenValgt: Vegmal = { type: "eksisterende", veg: kirkevegen };

function valg(delvis: Partial<Vegadressevalg>): Vegadressevalg {
  return { ...tomtVegadressevalg(), ...delvis };
}

describe("lagVegadressevalg", () => {
  const nesteAdresse = { ...vegadresse, husnummer: { nummer: 7, bokstav: "" } };

  it("gjør en lagret flytting om til valg som gir samme adresser tilbake", () => {
    const lagret = [
      { ...flyttet, nyttHusnummer: { nummer: 6, bokstav: "" } },
      { ...nesteAdresse, nyVeg: kirkevegen },
    ];

    const lagtValg = lagVegadressevalg(lagret);

    expect(lagtValg.husnumre.get("0301-1234-5")).toBe("6");
    expect(medNyeVegadresser(lagret.map(utenNyeVegadresser), lagtValg)).toEqual(lagret);
  });

  it("gir bokstavadresser på samme husnummer samme nye nummer", () => {
    const lagret = ["A", "B"].map((bokstav) => ({
      ...flyttet,
      husnummer: { nummer: 5, bokstav },
      nyttHusnummer: { nummer: 6, bokstav },
    }));

    const lagtValg = lagVegadressevalg(lagret);

    expect(lagtValg.husnumre.get("0301-1234-5")).toBe("6");
    expect(medNyeVegadresser(lagret.map(utenNyeVegadresser), lagtValg)).toEqual(lagret);
  });

  it("gir adressen eget mål når den har en annen veg enn de andre på vegen", () => {
    const annenVeg = { adressekode: 9999, adressenavn: "Bakgata" };
    const lagret = [flyttet, { ...nesteAdresse, nyVeg: annenVeg }];

    const lagtValg = lagVegadressevalg(lagret);

    expect(lagtValg.veger.get("0301-1234")).toEqual(kirkevegenValgt);
    expect(lagtValg.egneVeger.get("0301-1234-7")).toEqual({ type: "eksisterende", veg: annenVeg });
    expect(medNyeVegadresser(lagret.map(utenNyeVegadresser), lagtValg)).toEqual(lagret);
  });

  it("husker en hel veg", () => {
    const lagret = [{ ...vegadresse, heleVegen: true, nyVeg: storgata }];
    const lagtValg = lagVegadressevalg(lagret);
    expect(lagtValg.veger.get("0301-1234")).toEqual({ type: "hel" });
    expect(medNyeVegadresser(lagret.map(utenNyeVegadresser), lagtValg)).toEqual(lagret);
  });
});

describe("medNyeVegadresser", () => {
  const veger = new Map<string, Vegmal>([["0301-1234", kirkevegenValgt]]);

  it("gir alle adressene på vegen den valgte vegen, og nytt nummer til alle bokstavene", () => {
    const medA = { ...vegadresse, husnummer: { nummer: 5, bokstav: "A" } };
    const annen = { ...vegadresse, husnummer: { nummer: 7, bokstav: "" } };
    const husnumre = new Map([["0301-1234-5", " 12 "]]);
    expect(medNyeVegadresser([vegadresse, medA, annen], valg({ veger, husnumre }))).toEqual([
      { ...flyttet, nyttHusnummer: { nummer: 12, bokstav: "" } },
      { ...medA, nyVeg: kirkevegen, nyttHusnummer: { nummer: 12, bokstav: "A" } },
      { ...annen, nyVeg: kirkevegen },
    ]);
  });

  it("gir alle bokstavene på et husnummer den samme egne vegen", () => {
    const medA = { ...vegadresse, husnummer: { nummer: 5, bokstav: "A" } };
    const egneVeger = new Map<string, EgetVegmal>([
      ["0301-1234-5", { type: "eksisterende", veg: storgata }],
    ]);
    expect(medNyeVegadresser([vegadresse, medA], valg({ veger, egneVeger }))).toEqual([
      { ...vegadresse, nyVeg: storgata },
      { ...medA, nyVeg: storgata },
    ]);
  });

  it("gir ingen veg når adressen skal ha egen veg som ikke er valgt ennå", () => {
    const egneVeger = new Map<string, EgetVegmal>([["0301-1234-5", { type: "eksisterende" }]]);
    expect(medNyeVegadresser([vegadresse], valg({ veger, egneVeger }))).toEqual([vegadresse]);
  });

  it("lar hele vegen flyttes med samme adressekode, uten å velge veg i til kommune", () => {
    const heleVeger = new Map<string, Vegmal>([["0301-1234", { type: "hel" }]]);
    expect(medNyeVegadresser([vegadresse], valg({ veger: heleVeger }))).toEqual([
      { ...vegadresse, heleVegen: true, nyVeg: vegadresse.veg },
    ]);
  });

  it("beholder dagens husnummer når feltet er tomt", () => {
    const husnumre = new Map([["0301-1234-5", ""]]);
    expect(medNyeVegadresser([vegadresse], valg({ veger, husnumre }))).toEqual([flyttet]);
  });

  it("gjør tekst som ikke er et husnummer om til NaN", () => {
    const husnumre = new Map([["0301-1234-5", "12B"]]);
    const [adresse] = medNyeVegadresser([vegadresse], valg({ husnumre }));
    expect(adresse?.nyttHusnummer?.nummer).toBeNaN();
  });
});

describe("adressekodeForSjekk", () => {
  it("gir adressekoden som må hentes fra til kommune", () => {
    expect(adressekodeForSjekk({ type: "hel" }, 1234)).toBe(1234);
    expect(adressekodeForSjekk(kirkevegenValgt, 1234)).toBe(5678);
  });

  it("gir ingenting før vegen er valgt", () => {
    expect(adressekodeForSjekk({ type: "eksisterende" }, 1234)).toBeUndefined();
  });
});
