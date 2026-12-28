import { Heading, Paragraph, Table } from "@kv-designsystem/react";
import { formatVeg, grupperPaHusnummer } from "@/domain/vegadresse";
import type { Vegvalgstate } from "@/hooks/useVegvalg";
import { HusnummerRad } from "./HusnummerRad";
import { VegMalVelger } from "./VegMalVelger";

export function FlyttVegadresser({ vegvalg }: { vegvalg: Vegvalgstate }) {
  return (
    <section>
      <Heading level={2} data-size="xs">
        Vegadresser ({vegvalg.vegadresser.length})
      </Heading>
      <Paragraph data-size="sm">
        Velg vegen i til kommune som adressene skal kobles til. Finnes det en veg med samme navn, er
        den valgt. Du kan også opprette en ny veg med en ny adressekode, eller flytte hele vegen med
        samme adressekode. Målet gjelder alle adressene på vegen, men du kan velge en annen veg for
        ett husnummer. Bokstavene flyttes sammen med nummeret, så 8A, 8B og 8C kan bare flyttes
        samlet. Er adressen opptatt, fyller du inn et nytt husnummer, for eksempel 12.
      </Paragraph>
      {vegvalg.grupper.map((gruppe) => {
        const vegnavn = formatVeg(gruppe.veg);
        const mal = vegvalg.vegmal(gruppe.nokkel);
        return (
          <section key={gruppe.nokkel} className="veg-gruppe">
            <Heading level={3} data-size="2xs">
              {vegnavn}
            </Heading>
            <VegMalVelger
              id={gruppe.nokkel}
              beskrivelse={vegnavn}
              typer={["eksisterende", "ny", "hel"]}
              mal={mal}
              tilKommunenummer={vegvalg.tilKommunenummer}
              nyKodeFeil={vegvalg.nyKodeFeil}
              onEndre={(nyttMal) => vegvalg.settMal(gruppe.nokkel, nyttMal, gruppe.veg)}
            />
            {mal.type !== "hel" && (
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
            )}
          </section>
        );
      })}
    </section>
  );
}
