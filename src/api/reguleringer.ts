import type { components } from "@/api/regulering-api";
import { fraReformSpec, tilReformSpec, type ReformSpec } from "@/domain/reformSpec";
import type {
  OpprettReguleringRequest,
  ReguleringDetail,
  ReguleringSummary,
} from "@/domain/regulering";
import type { Veg, VegadresseDraft } from "@/domain/vegadresse";
import { finnVegnavn } from "@/utils/AdresseUtils";

type Schemas = components["schemas"];

const KAN_IKKE_LAGRES = "Reguleringen kunne ikke lagres på serveren";
const KAN_IKKE_HENTES = "Reguleringen kunne ikke hentes fra serveren";

// Dev-proxyen og Caddy fjerner /api/regulering før kallet når regulering-api.
function reguleringerUrl(sti = ""): URL {
  return new URL(`/api/regulering/api/reguleringer${sti}`, window.location.origin);
}

// Nettverksfeil og uventede svar gir `feilmelding`. 404 og valideringsfeil (422) fra
// regulering-api får egne meldinger.
async function kall(url: URL, feilmelding: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error(feilmelding);
  }
  if (res.ok) return res;
  if (res.status === 404) throw new Error("Fant ikke reguleringen");
  if (res.status === 422) {
    const { feil } = (await res.json()) as Schemas["ValideringResultat"];
    if (feil.length) throw new Error(feil.map(({ melding }) => melding).join(" "));
  }
  throw new Error(feilmelding);
}

function sendSpec(url: URL, method: "POST" | "PUT", request: OpprettReguleringRequest) {
  const spec: ReformSpec = tilReformSpec(request);
  url.searchParams.set("relaxValidation", "true");
  return kall(url, KAN_IKKE_LAGRES, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(spec),
  });
}

export async function createRegulering(request: OpprettReguleringRequest): Promise<number> {
  const res = await sendSpec(reguleringerUrl(), "POST", request);
  const { id } = (await res.json()) as Schemas["OpprettetRegulering"];
  return id;
}

export async function updateRegulering(
  id: number,
  request: OpprettReguleringRequest,
): Promise<void> {
  await sendSpec(reguleringerUrl(`/${id}`), "PUT", request);
}

export async function listReguleringer(): Promise<ReguleringSummary[]> {
  const res = await kall(reguleringerUrl(), "Reguleringer kunne ikke hentes fra serveren");
  return (await res.json()) as Schemas["ReformSammendrag"][];
}

function medNavn(veg: Veg, navn: ReadonlyMap<number, string>): Veg {
  const adressenavn = navn.get(veg.adressekode);
  return adressenavn ? { ...veg, adressenavn } : veg;
}

function unike(koder: number[]): number[] {
  return [...new Set(koder)];
}

// Feiler oppslaget, vises adressekodene i stedet for at hele reguleringen feiler.
function finnVegnavnEllerIngen(kommunenummer: string, adressekoder: number[]) {
  return finnVegnavn(kommunenummer, unike(adressekoder)).catch(() => new Map<number, string>());
}

// Specen har bare adressekodene, så navnene hentes fra adresse-API-et. Veger som ikke finnes
// der, beholder plassholderen fra fraReformSpec.
async function medVegnavn(
  vegadresser: VegadresseDraft[],
  fraKommunenummer: string,
  tilKommunenummer: string,
): Promise<VegadresseDraft[]> {
  if (!vegadresser.length) return vegadresser;
  const [fraNavn, tilNavn] = await Promise.all([
    finnVegnavnEllerIngen(
      fraKommunenummer,
      vegadresser.map(({ veg }) => veg.adressekode),
    ),
    finnVegnavnEllerIngen(
      tilKommunenummer,
      vegadresser.flatMap(({ nyVeg }) => (nyVeg && !nyVeg.ny ? [nyVeg.adressekode] : [])),
    ),
  ]);
  return vegadresser.map((adresse) => {
    const veg = medNavn(adresse.veg, fraNavn);
    // En ny veg finnes ikke i til kommune og får navnet til vegen den er avledet fra.
    const nyVeg = adresse.nyVeg?.ny
      ? { ...adresse.nyVeg, adressenavn: veg.adressenavn }
      : adresse.nyVeg && medNavn(adresse.nyVeg, tilNavn);
    return { ...adresse, veg, ...(nyVeg && { nyVeg }) };
  });
}

export async function getRegulering(id: number): Promise<ReguleringDetail> {
  const res = await kall(reguleringerUrl(`/${id}`), KAN_IKKE_HENTES);
  const data = (await res.json()) as ReformSpec;
  const regulering = fraReformSpec(id, data);
  const grensejusteringer = await Promise.all(
    regulering.grensejusteringer.map(async (gj) => ({
      ...gj,
      vegadresser: await medVegnavn(gj.vegadresser, gj.fraKommunenummer, gj.tilKommunenummer),
    })),
  );
  return { ...regulering, grensejusteringer };
}

export async function startKjoring(id: number): Promise<void> {
  const response = await fetch(reguleringerUrl(`/${id}/run`), {
    method: "POST",
  });
  const contentType = response.headers.get("content-type");
  if (!response.ok) {
    if (contentType && contentType.includes("application/json")) {
      const errorData = await response.json().catch(async () => {
        throw new Error(`Kunne ikke starte kjøring`, { cause: response });
      });
      if (errorData && errorData.reguleringId && errorData.kjoringId == null) {
        throw new Error(`Kjøring ble lagret men ikke startet. KjøringId: ${errorData.kjoringId}`, {
          cause: response,
        });
      }
      throw new Error(`Kunne ikke starte kjøring`, { cause: response });
    }
    const errorText = await response.text().catch(() => "Ukjent feil");
    throw new Error(`Kunne ikke starte kjøring: ${errorText}`, { cause: response });
  }
}
