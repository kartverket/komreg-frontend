import { Checkbox, Heading, Paragraph, Table } from "@kv-designsystem/react";
import { formatVeg, grupperPaHusnummer } from "@/domain/vegadresse";
import { IKKE_VALGT } from "@/domain/vegvalg";
import type { Vegvalgstate } from "@/hooks/useVegvalg";
import { HusnummerRad } from "./HusnummerRad";
import { VegVelger } from "./VegVelger";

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
        const mal = vegvalg.vegmal(gruppe.nokkel);
        return (
          <section key={gruppe.nokkel} className="veg-gruppe">
            <Heading level={3} data-size="2xs">
              {vegnavn}
            </Heading>
            <Checkbox
              label={`Flytt hele vegen ${vegnavn}`}
              checked={mal.type === "hel"}
              onChange={(event) =>
                vegvalg.settMal(
                  gruppe.nokkel,
                  event.target.checked ? { type: "hel" } : IKKE_VALGT,
                  gruppe.veg,
                )
              }
            />
            {mal.type === "hel" ? (
              <Paragraph data-size="sm">
                Vegen flyttes til til kommune med samme adressekode. Adressene følger med uendret.
              </Paragraph>
            ) : (
              <>
                <VegVelger
                  key={vegvalg.tilKommunenummer}
                  tilKommunenummer={vegvalg.tilKommunenummer}
                  label={`Veg i til kommune for ${vegnavn}`}
                  valgt={mal.veg}
                  onVelg={(veg) =>
                    vegvalg.settMal(gruppe.nokkel, { type: "eksisterende", veg }, gruppe.veg)
                  }
                />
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
                      {grupperPaHusnummer(gruppe.adresser).map((husnummer) => (
                        <HusnummerRad key={husnummer.nokkel} gruppe={husnummer} vegvalg={vegvalg} />
                      ))}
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
