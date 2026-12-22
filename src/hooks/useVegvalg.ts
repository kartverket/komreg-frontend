import { useEffect, useState } from "react";
import {
  finnVegMedSammeNavn,
  grupperPaVeg,
  type EksisterendeVegadresse,
  type Veg,
  type VegadresseDraft,
} from "@/domain/vegadresse";
import { finnKollisjoner } from "@/domain/vegadresseValidering";
import {
  adressekodeForSjekk,
  medNyeVegadresser,
  nyAdressekodeFeil,
  tomtVegadressevalg,
  vegmalFor,
  type EgetVegmal,
  type Vegadressevalg,
  type Vegmal,
} from "@/domain/vegvalg";
import { finnEksisterendeVegadresser, sokVeger } from "@/utils/AdresseUtils";

// Alt her gjelder én til kommune og nullstilles når den endres. Svar fra API-et for en
// tidligere til kommune forkastes, fordi de sjekker tilKommunenummer.
type Vegvalg = Vegadressevalg & {
  tilKommunenummer: string;
  // Adressene som finnes på vegene som er valgt i til kommune, per adressekode.
  eksisterende: ReadonlyMap<number, EksisterendeVegadresse[]>;
};

function tomtVegvalg(tilKommunenummer: string): Vegvalg {
  return { ...tomtVegadressevalg(), tilKommunenummer, eksisterende: new Map() };
}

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
  function hentEksisterende(tilKommunenummer: string, adressekode: number) {
    void finnEksisterendeVegadresser(tilKommunenummer, [adressekode])
      .then((adresser) =>
        oppdater(tilKommunenummer, (forrige) => ({
          ...forrige,
          eksisterende: new Map(forrige.eksisterende).set(adressekode, adresser),
        })),
      )
      .catch((error) => console.log(error));
  }

  function sjekkMal(tilKommunenummer: string, mal: Vegmal, fraAdressekode: number) {
    const adressekode = adressekodeForSjekk(mal, fraAdressekode);
    if (adressekode !== undefined) hentEksisterende(tilKommunenummer, adressekode);
  }

  // Sjekker de valgte vegene mot til kommune, slik at kollisjoner vises med en gang.
  useEffect(() => {
    if (!start) return;
    const fraKoder = new Map(grupperPaVeg(valgteVegadresser).map((g) => [g.nokkel, g.veg]));
    for (const [nokkel, mal] of start.valg.veger) {
      sjekkMal(start.tilKommunenummer, mal, fraKoder.get(nokkel)?.adressekode ?? 0);
    }
    for (const mal of start.valg.egneVeger.values()) sjekkMal(start.tilKommunenummer, mal, 0);
    // Bare ved oppstart: senere valg henter sine egne adresser.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Målet for alle adressene på vegen. Gjelder også ny veg og hele vegen.
  function settMal(nokkel: string, mal: Vegmal, fraVeg: Veg) {
    const { tilKommunenummer } = vegvalg;
    oppdater(tilKommunenummer, (forrige) => ({
      ...forrige,
      veger: new Map(forrige.veger).set(nokkel, mal),
    }));
    sjekkMal(tilKommunenummer, mal, fraVeg.adressekode);
  }

  // Med eget mål velges vegen for husnummeret alene. Uten følger det målet for alle igjen.
  function settEgetMal(nokkel: string, mal: EgetVegmal | undefined) {
    const { tilKommunenummer } = vegvalg;
    oppdater(tilKommunenummer, (forrige) => {
      const egneVeger = new Map(forrige.egneVeger);
      if (mal) egneVeger.set(nokkel, mal);
      else egneVeger.delete(nokkel);
      return { ...forrige, egneVeger };
    });
    if (mal) sjekkMal(tilKommunenummer, mal, 0);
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
              : {
                  ...forrige,
                  veger: new Map(forrige.veger).set(gruppe.nokkel, { type: "eksisterende", veg }),
                },
          );
          hentEksisterende(tilKommunenummer, veg.adressekode);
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

  // Feilmelding for adressekoden til en ny veg, eller null når den er tom eller ledig.
  function nyKodeFeil(kode: string): string | null {
    return nyAdressekodeFeil(kode, vegvalg.eksisterende.get(Number(kode.trim())));
  }

  return {
    vegadresser,
    grupper: grupperPaVeg(vegadresser),
    tilKommunenummer: vegvalg.tilKommunenummer,
    vegmal: (nokkel: string): Vegmal => vegmalFor(vegvalg, nokkel),
    egetMal: (nokkel: string) => vegvalg.egneVeger.get(nokkel),
    husnummer: (nokkel: string) => vegvalg.husnumre.get(nokkel) ?? "",
    status,
    nyKodeFeil,
    settMal,
    settEgetMal,
    endreHusnummer,
    byttTilKommune,
  };
}

export type Vegvalgstate = ReturnType<typeof useVegvalg>;
