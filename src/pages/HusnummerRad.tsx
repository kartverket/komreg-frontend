import { Button, Input, Table } from "@kv-designsystem/react";
import {
  formatHusnummergruppe,
  formatNyHusnummergruppe,
  vegadresseNokkel,
  type HusnummerGruppe,
} from "@/domain/vegadresse";
import { IKKE_VALGT } from "@/domain/vegvalg";
import type { Adressestatus, Vegvalgstate } from "@/hooks/useVegvalg";
import { VegMalVelger } from "./VegMalVelger";

const STATUSTEKST: Record<Adressestatus, string> = {
  "ikke-valgt": "",
  sjekker: "Sjekker…",
  ledig: "Ledig",
  opptatt: "Opptatt",
};

type Props = {
  gruppe: HusnummerGruppe;
  vegvalg: Vegvalgstate;
};

export function HusnummerRad({ gruppe: { nokkel, adresser }, vegvalg }: Props) {
  const [adresse] = adresser;
  if (!adresse) return null;
  const tekst = formatHusnummergruppe(adresser);
  const statuser = adresser.map((enAdresse) =>
    vegvalg.status(enAdresse, vegadresseNokkel(enAdresse)),
  );
  const status = statuser.find((enStatus) => enStatus !== "ledig") ?? "ledig";
  const egetMal = vegvalg.egetMal(nokkel);

  return (
    <Table.Row>
      <Table.Cell>{tekst}</Table.Cell>
      <Table.Cell>
        {egetMal ? (
          <div className="egen-veg">
            <VegMalVelger
              id={nokkel}
              beskrivelse={tekst}
              typer={["eksisterende", "ny"]}
              mal={egetMal}
              tilKommunenummer={vegvalg.tilKommunenummer}
              nyKodeFeil={vegvalg.nyKodeFeil}
              onEndre={(mal) => mal.type !== "hel" && vegvalg.settEgetMal(nokkel, mal)}
            />
            <Button
              type="button"
              variant="tertiary"
              data-size="sm"
              aria-label={`Bruk felles veg for ${tekst}`}
              onClick={() => vegvalg.settEgetMal(nokkel, undefined)}
            >
              Bruk felles veg
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="tertiary"
            data-size="sm"
            aria-label={`Velg annen veg for ${tekst}`}
            onClick={() => vegvalg.settEgetMal(nokkel, IKKE_VALGT)}
          >
            Velg annen veg
          </Button>
        )}
      </Table.Cell>
      <Table.Cell>{formatNyHusnummergruppe(adresser)}</Table.Cell>
      <Table.Cell>
        <Input
          className="husnummer-input"
          aria-label={`Nytt husnummer for ${tekst}`}
          placeholder={String(adresse.husnummer.nummer)}
          value={vegvalg.husnummer(nokkel)}
          onChange={(event) => vegvalg.endreHusnummer(nokkel, event.target.value)}
        />
      </Table.Cell>
      <Table.Cell className={status === "opptatt" ? "form-error" : undefined}>
        {STATUSTEKST[status]}
      </Table.Cell>
    </Table.Row>
  );
}
