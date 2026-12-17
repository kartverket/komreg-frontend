import {
  Button,
  Fieldset,
  Heading,
  Input,
  Paragraph,
  Radio,
  Table,
  Textfield,
  useRadioGroup,
} from "@kv-designsystem/react";
import {
  formatNyHusnummergruppe,
  formatHusnummergruppe,
  formatVeg,
  grupperPaHusnummer,
  vegadresseNokkel,
} from "@/domain/vegadresse";
import type { Adressestatus, Vegmodus, Vegvalgstate } from "@/hooks/useVegvalg";
import { VegVelger } from "./VegVelger";

const STATUSTEKST: Record<Adressestatus, string> = {
  "ikke-valgt": "",
  sjekker: "Sjekker…",
  ledig: "Ledig",
  opptatt: "Opptatt",
};

export function FlyttVegadresser({ vegvalg }: { vegvalg: Vegvalgstate }) {
  return (
    <section>
      <Heading level={2} data-size="xs">
        Vegadresser ({vegvalg.vegadresser.length})
      </Heading>
      <Paragraph data-size="sm">
        Velg vegen i til kommune som adressene skal kobles til. Finnes det en veg med samme navn, er
        den valgt. Vegen gjelder alle adressene på vegen, men du kan velge en annen veg for ett
        husnummer. Bokstavene flyttes sammen med nummeret, så 8A, 8B og 8C kan bare flyttes samlet.
        Er adressen opptatt, fyller du inn et nytt husnummer, for eksempel 12.
      </Paragraph>
      {vegvalg.grupper.map((gruppe) => {
        const vegnavn = formatVeg(gruppe.veg);
        const modus = vegvalg.vegmodus(gruppe.nokkel);
        const heleVegen = modus === "hel";
        const nyVeg = modus === "ny";
        const feil = vegvalg.nyAdressekodeFeil(gruppe.nokkel);
        return (
          <section key={gruppe.nokkel} className="veg-gruppe">
            <Heading level={3} data-size="2xs">
              {vegnavn}
            </Heading>
            <VegVelgerRadio
              name={gruppe.nokkel}
              value={modus}
              onChange={(valgt) => vegvalg.settVegmodus(gruppe.nokkel, gruppe.veg, valgt)}
            />
            {heleVegen ? (
              <Paragraph data-size="sm">
                Vegen flyttes til til kommune med samme adressekode. Adressene følger med uendret.
              </Paragraph>
            ) : (
              <>
                {nyVeg ? (
                  <Textfield
                    className="husnummer-input"
                    label="Adressekode for ny veg"
                    inputMode="numeric"
                    error={feil ?? undefined}
                    value={vegvalg.nyAdressekode(gruppe.nokkel)}
                    onChange={(event) =>
                      vegvalg.endreNyAdressekode(gruppe.nokkel, event.target.value)
                    }
                  />
                ) : (
                  <VegVelger
                    key={vegvalg.tilKommunenummer}
                    tilKommunenummer={vegvalg.tilKommunenummer}
                    label={`Veg i til kommune for ${vegnavn}`}
                    valgt={vegvalg.valgtVeg(gruppe.nokkel)}
                    onVelg={(veg) => vegvalg.velgVeg(gruppe.nokkel, veg)}
                  />
                )}
                <div className="regulering-table-wrapper">
                  <Table data-size="sm" zebra>
                    <Table.Head>
                      <Table.Row>
                        <Table.HeaderCell>Adresse</Table.HeaderCell>
                        <Table.HeaderCell>Veg i til kommune</Table.HeaderCell>
                        <Table.HeaderCell>Ny adresse</Table.HeaderCell>
                        <Table.HeaderCell>Nytt husnummer</Table.HeaderCell>
                        <Table.HeaderCell>Status</Table.HeaderCell>
                      </Table.Row>
                    </Table.Head>
                    <Table.Body>
                      {grupperPaHusnummer(gruppe.adresser).map(({ nokkel, adresser }) => {
                        const [adresse] = adresser;
                        if (!adresse) return null;
                        const tekst = formatHusnummergruppe(adresser);
                        const statuser = adresser.map((enAdresse) =>
                          vegvalg.status(enAdresse, vegadresseNokkel(enAdresse)),
                        );
                        const status = statuser.find((enStatus) => enStatus !== "ledig") ?? "ledig";
                        return (
                          <Table.Row key={nokkel}>
                            <Table.Cell>{tekst}</Table.Cell>
                            <Table.Cell>
                              {vegvalg.harEgenVeg(nokkel) ? (
                                <div className="egen-veg">
                                  <VegVelger
                                    key={vegvalg.tilKommunenummer}
                                    tilKommunenummer={vegvalg.tilKommunenummer}
                                    label={`Veg i til kommune for ${tekst}`}
                                    valgt={adresse.nyVeg}
                                    onVelg={(veg) => vegvalg.velgEgenVeg(nokkel, veg)}
                                  />
                                  <Button
                                    type="button"
                                    variant="tertiary"
                                    data-size="sm"
                                    aria-label={`Bruk felles veg for ${tekst}`}
                                    onClick={() => vegvalg.brukEgenVeg(nokkel, false)}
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
                                  onClick={() => vegvalg.brukEgenVeg(nokkel, true)}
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
                                onChange={(event) =>
                                  vegvalg.endreHusnummer(nokkel, event.target.value)
                                }
                              />
                            </Table.Cell>
                            <Table.Cell className={status === "opptatt" ? "form-error" : undefined}>
                              {STATUSTEKST[status]}
                            </Table.Cell>
                          </Table.Row>
                        );
                      })}
                    </Table.Body>
                  </Table>
                </div>
              </>
            )}
          </section>
        );
      })}
    </section>
  );
}

function VegVelgerRadio({
  onChange,
  name,
  value,
}: {
  onChange: (value: Vegmodus) => void;
  name: string;
  value: Vegmodus;
}) {
  const { getRadioProps } = useRadioGroup({
    name,
    value,
    onChange: (next) => onChange(next as Vegmodus),
  });

  return (
    <Fieldset>
      <Fieldset.Legend>Hva skal skje med vegen?</Fieldset.Legend>
      <Fieldset.Description>Flytt til:</Fieldset.Description>
      <Radio label="Eksisterende veg" {...getRadioProps("eksisterende")} />
      <Radio label="Ny veg" {...getRadioProps("ny")} />
      <Radio label="Flytt hele vegen" {...getRadioProps("hel")} />
    </Fieldset>
  );
}
