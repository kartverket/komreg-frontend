import { useEffect, useState } from "react";
import {
  finnKollisjoner,
  gyldigAdressekode,
  finnVegMedSammeNavn,
  grupperPaVeg,
  medNyeVegadresser,
  type EksisterendeVegadresse,
  type Veg,
  type VegadresseDraft,
  type Vegadressevalg,
} from "@/domain/vegadresse";
import { finnEksisterendeVegadresser, sokVeger } from "@/utils/AdresseUtils";

// Alt her gjelder én til kommune og nullstilles når den endres. Svar fra API-et for en
// tidligere til kommune forkastes, fordi de sjekker tilKommunenummer.
type Vegvalg = Vegadressevalg & {
  tilKommunenummer: string;
  // Adressene som finnes på vegene som er valgt i til kommune, per adressekode.
  eksisterende: ReadonlyMap<number, EksisterendeVegadresse[]>;
};

function tomtVegvalg(tilKommunenummer: string): Vegvalg {
  return {
    tilKommunenummer,
    heleVeger: new Set(),
    nyeVeger: new Map(),
    veger: new Map(),
    egneVeger: new Map(),
    husnumre: new Map(),
    eksisterende: new Map(),
  };
}

export type Vegmodus = "ny" | "eksisterende" | "hel";

export type Adressestatus = "ikke-valgt" | "sjekker" | "ledig" | "opptatt";

// Med startverdier, for å redigere en regulering, er vegene og husnumrene allerede valgt.
export function useVegvalg(
  valgteVegadresser: VegadresseDraft[],
  start?: { tilKommunenummer: string; valg: Vegadressevalg },
) {
  const [vegvalg, setVegvalg] = useState(() =>
    start ? { ...tomtVegvalg(start.tilKommunenummer), ...start.valg } : tomtVegvalg(""),
  );
  const vegadresser = medNyeVegadresser(valgteVegadresser, vegvalg);
  const kollisjoner = finnKollisjoner(vegadresser, [...vegvalg.eksisterende.values()].flat());

  function oppdater(tilKommunenummer: string, endring: (forrige: Vegvalg) => Vegvalg) {
    setVegvalg((forrige) =>
      forrige.tilKommunenummer === tilKommunenummer ? endring(forrige) : forrige,
    );
  }

  // Henter husnumrene på vegen, så kollisjoner kan vises med en gang. Feiler det, sjekkes
  // de uansett når reguleringen opprettes.
  function hentEksisterende(tilKommunenummer: string, veg: Veg) {
    void finnEksisterendeVegadresser(tilKommunenummer, [veg.adressekode])
      .then((adresser) =>
        oppdater(tilKommunenummer, (forrige) => ({
          ...forrige,
          eksisterende: new Map(forrige.eksisterende).set(veg.adressekode, adresser),
        })),
      )
      .catch((error) => console.log(error));
  }

  // Sjekker de valgte vegene mot til kommune, slik at kollisjoner vises med en gang.
  useEffect(() => {
    if (!start) return;
    const valgte = [...start.valg.veger.values(), ...start.valg.egneVeger.values()];
    const veger = new Map(valgte.flatMap((veg) => (veg ? [[veg.adressekode, veg] as const] : [])));
    for (const veg of veger.values()) hentEksisterende(start.tilKommunenummer, veg);
    // Bare ved oppstart: senere valg henter sine egne adresser.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function velgVeg(nokkel: string, veg: Veg | undefined) {
    const { tilKommunenummer } = vegvalg;
    oppdater(tilKommunenummer, (forrige) => {
      const veger = new Map(forrige.veger);
      if (veg) veger.set(nokkel, veg);
      else veger.delete(nokkel);
      return { ...forrige, veger };
    });
    if (veg) hentEksisterende(tilKommunenummer, veg);
  }

  // Med egen veg velges vegen for adressen alene. Uten følger den vegen for alle igjen.
  function brukEgenVeg(nokkel: string, egen: boolean) {
    oppdater(vegvalg.tilKommunenummer, (forrige) => {
      const egneVeger = new Map(forrige.egneVeger);
      if (egen) egneVeger.set(nokkel, null);
      else egneVeger.delete(nokkel);
      return { ...forrige, egneVeger };
    });
  }

  function velgEgenVeg(nokkel: string, veg: Veg | undefined) {
    const { tilKommunenummer } = vegvalg;
    oppdater(tilKommunenummer, (forrige) => ({
      ...forrige,
      egneVeger: new Map(forrige.egneVeger).set(nokkel, veg ?? null),
    }));
    if (veg) hentEksisterende(tilKommunenummer, veg);
  }

  function flyttHeleVegen(nokkel: string, veg: Veg, hel: boolean) {
    const { tilKommunenummer } = vegvalg;
    oppdater(tilKommunenummer, (forrige) => {
      const heleVeger = new Set(forrige.heleVeger);
      if (hel) heleVeger.add(nokkel);
      else heleVeger.delete(nokkel);
      return { ...forrige, heleVeger };
    });
    if (hel) hentEksisterende(tilKommunenummer, veg);
  }

  function vegmodus(nokkel: string): Vegmodus {
    if (vegvalg.heleVeger.has(nokkel)) return "hel";
    if (vegvalg.nyeVeger.has(nokkel)) return "ny";
    return "eksisterende";
  }

  // Bytter mellom hele vegen, ny veg og eksisterende veg. De utelukker hverandre.
  function settVegmodus(nokkel: string, veg: Veg, modus: Vegmodus) {
    const { tilKommunenummer } = vegvalg;
    oppdater(tilKommunenummer, (forrige) => {
      const heleVeger = new Set(forrige.heleVeger);
      const nyeVeger = new Map(forrige.nyeVeger);
      heleVeger.delete(nokkel);
      nyeVeger.delete(nokkel);
      if (modus === "hel") heleVeger.add(nokkel);
      if (modus === "ny") nyeVeger.set(nokkel, "");
      return { ...forrige, heleVeger, nyeVeger };
    });
    if (modus === "hel") hentEksisterende(tilKommunenummer, veg);
  }

  function endreNyAdressekode(nokkel: string, tekst: string) {
    const { tilKommunenummer } = vegvalg;
    oppdater(tilKommunenummer, (forrige) => ({
      ...forrige,
      nyeVeger: new Map(forrige.nyeVeger).set(nokkel, tekst),
    }));
    if (gyldigAdressekode(tekst)) {
      hentEksisterende(tilKommunenummer, { adressekode: Number(tekst), adressenavn: "" });
    }
  }

  // Feilmelding for adressekoden til en ny veg, eller null når den er tom eller ledig.
  function nyAdressekodeFeil(nokkel: string): string | null {
    const tekst = vegvalg.nyeVeger.get(nokkel);
    if (!tekst?.trim()) return null;
    if (!gyldigAdressekode(tekst)) return "Adressekoden må være et tall mellom 1 og 99998";
    if (vegvalg.eksisterende.get(Number(tekst))?.length) {
      return "Adressekoden finnes allerede i til kommune";
    }
    return null;
  }

  function endreHusnummer(nokkel: string, husnummer: string) {
    oppdater(vegvalg.tilKommunenummer, (forrige) => ({
      ...forrige,
      husnumre: new Map(forrige.husnumre).set(nokkel, husnummer),
    }));
  }

  // Velger veg med samme navn i til kommune der den finnes, uten å overstyre det brukeren
  // har rukket å velge selv.
  function foreslaVeger(tilKommunenummer: string) {
    for (const gruppe of grupperPaVeg(valgteVegadresser)) {
      void sokVeger(tilKommunenummer, gruppe.veg.adressenavn)
        .then((kandidater) => {
          const veg = finnVegMedSammeNavn(gruppe.veg, kandidater);
          if (!veg) return;
          oppdater(tilKommunenummer, (forrige) =>
            forrige.veger.has(gruppe.nokkel)
              ? forrige
              : { ...forrige, veger: new Map(forrige.veger).set(gruppe.nokkel, veg) },
          );
          hentEksisterende(tilKommunenummer, veg);
        })
        .catch((error) => console.log(error));
    }
  }

  function byttTilKommune(tilKommunenummer: string) {
    setVegvalg(tomtVegvalg(tilKommunenummer));
    if (/^\d{4}$/.test(tilKommunenummer)) foreslaVeger(tilKommunenummer);
  }

  function status(adresse: VegadresseDraft, nokkel: string): Adressestatus {
    if (!adresse.nyVeg) return "ikke-valgt";
    if (kollisjoner.has(nokkel)) return "opptatt";
    if (!vegvalg.eksisterende.has(adresse.nyVeg.adressekode)) return "sjekker";
    return "ledig";
  }

  return {
    vegadresser,
    grupper: grupperPaVeg(vegadresser),
    tilKommunenummer: vegvalg.tilKommunenummer,
    valgtVeg: (nokkel: string) => vegvalg.veger.get(nokkel),
    vegmodus,
    nyAdressekode: (nokkel: string) => vegvalg.nyeVeger.get(nokkel) ?? "",
    nyAdressekodeFeil,
    flyttesHeleVegen: (nokkel: string) => vegvalg.heleVeger.has(nokkel),
    harEgenVeg: (nokkel: string) => vegvalg.egneVeger.has(nokkel),
    husnummer: (nokkel: string) => vegvalg.husnumre.get(nokkel) ?? "",
    status,
    velgVeg,
    flyttHeleVegen,
    settVegmodus,
    endreNyAdressekode,
    brukEgenVeg,
    velgEgenVeg,
    endreHusnummer,
    byttTilKommune,
  };
}

export type Vegvalgstate = ReturnType<typeof useVegvalg>;
