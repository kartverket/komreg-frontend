import { useState } from "react";
import { Link as RouterLink } from "@tanstack/react-router";
import { Alert, Button, Heading, Paragraph, Table } from "@kv-designsystem/react";
import { ArrowLeftIcon } from "@navikt/aksel-icons";
import type { Klikkmodus } from "./KontrollKartlag";
import { kommuneFarge, type FoerEtter, type Kontrollsammendrag } from "@/domain/kontroll";
import {
  beskrivRegel,
  lagOppsummering,
  lagSjekkliste,
  lesReguleringsfil,
  tilCsv,
  type Kontrollrad,
  type Regelsett,
} from "@/domain/kontrollMotRegulering";
import type { Matrikkelenhet } from "@/types/Matrikkelenhet";

const MAKS_AVVIK = 50;

async function lesJsonFil(fil: File): Promise<unknown> {
  return JSON.parse(await fil.text());
}

function lastNed(filnavn: string, innhold: string) {
  const lenke = document.createElement("a");
  lenke.href = URL.createObjectURL(new Blob([innhold], { type: "application/json" }));
  lenke.download = filnavn;
  lenke.click();
  URL.revokeObjectURL(lenke.href);
}

function FilKnapp({ tekst, onFil }: { tekst: string; onFil: (fil: File) => void | Promise<void> }) {
  return (
    <label className="kontroll-fil">
      {tekst}
      <input
        type="file"
        accept="application/json,.json"
        onChange={(event) => {
          const fil = event.target.files?.[0];
          event.target.value = "";
          if (fil) void onFil(fil);
        }}
      />
    </label>
  );
}

export function KontrollPanel({
  modus,
  onModus,
  matrikkelenheter,
  rader,
  sammendrag,
  regelsett,
  onRegelsett,
  foer,
  onFoer,
  foerEtter,
  antallKretser,
  onTom,
}: {
  modus: Klikkmodus;
  onModus: (modus: Klikkmodus) => void;
  matrikkelenheter: Matrikkelenhet[];
  rader: Kontrollrad[];
  sammendrag: Kontrollsammendrag;
  regelsett: Regelsett | null;
  onRegelsett: (regelsett: Regelsett | null) => void;
  foer: Matrikkelenhet[] | null;
  onFoer: (foer: Matrikkelenhet[] | null) => void;
  foerEtter: FoerEtter | null;
  antallKretser: number;
  onTom: () => void;
}) {
  const [feil, setFeil] = useState("");
  const [kopiert, setKopiert] = useState(false);

  async function lesFil(fil: File, bruk: (json: unknown) => void) {
    try {
      bruk(await lesJsonFil(fil));
      setFeil("");
    } catch (cause) {
      setFeil(cause instanceof Error ? cause.message : "Kunne ikke lese filen");
    }
  }

  async function kopierCsv() {
    await navigator.clipboard.writeText(tilCsv(rader));
    setKopiert(true);
  }

  const avvik = rader.filter((rad) => rad.vurdering.status === "avvik");
  const antall = (status: string) => rader.filter((rad) => rad.vurdering.status === status).length;
  const sjekkliste = regelsett ? lagSjekkliste(regelsett, rader) : [];
  const oppsummering = lagOppsummering(sjekkliste);
  const sjekket = oppsummering.totalt.ok + oppsummering.totalt.avvik;

  return (
    <div className="kontroll-panel">
      <div className="map-actions">
        <Button variant="secondary" data-size="sm" onClick={onTom}>
          Tøm
        </Button>
        <Button asChild variant="secondary" data-size="sm">
          <RouterLink to="/">
            <ArrowLeftIcon aria-hidden />
            Forsiden
          </RouterLink>
        </Button>
      </div>
      <Heading level={2} data-size="xs">
        Kontroll etter kjøring
      </Heading>

      <div className="map-actions">
        <Button
          variant={modus === "teiger" ? "primary" : "secondary"}
          data-size="sm"
          onClick={() => onModus("teiger")}
        >
          Teiger
        </Button>
        <Button
          variant={modus === "kretser" ? "primary" : "secondary"}
          data-size="sm"
          onClick={() => onModus("kretser")}
        >
          Grunnkretser{antallKretser > 0 && ` (${antallKretser})`}
        </Button>
      </div>
      <Paragraph data-size="sm">
        {modus === "teiger"
          ? "Klikk i kartet for å hente teigen og matrikkelenhetene Matrikkelen har der nå."
          : "Klikk i kartet for å tegne grunnkretsen. Kretsene følger kommunegrensene."}
      </Paragraph>

      {feil && (
        <Alert data-color="danger" data-size="sm">
          {feil}
        </Alert>
      )}

      <div className="map-actions kontroll-filer">
        <FilKnapp
          tekst="Bytt reguleringsfil"
          onFil={(fil) => lesFil(fil, (json) => onRegelsett(lesReguleringsfil(json)))}
        />
        <FilKnapp
          tekst="Last inn før-bilde"
          onFil={(fil) =>
            lesFil(fil, (json) => {
              const lagret = json as { matrikkelenheter?: Matrikkelenhet[] };
              if (!Array.isArray(lagret.matrikkelenheter)) {
                throw new Error("Filen er ikke et øyeblikksbilde fra denne siden");
              }
              onFoer(lagret.matrikkelenheter);
            })
          }
        />
        <Button
          variant="secondary"
          data-size="sm"
          disabled={matrikkelenheter.length === 0}
          onClick={() =>
            lastNed(
              `foer-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "")}.json`,
              JSON.stringify({ matrikkelenheter }),
            )
          }
        >
          Lagre som før-bilde
        </Button>
        <Button
          variant="secondary"
          data-size="sm"
          disabled={rader.length === 0}
          onClick={() => void kopierCsv()}
        >
          {kopiert ? "Kopiert" : "Kopier som CSV"}
        </Button>
      </div>
      {regelsett && (
        <>
          <Heading level={3} data-size="xs">
            Oppsummering: {regelsett.navn || "uten navn"}
          </Heading>
          <Paragraph data-size="sm">
            {sjekket} av {oppsummering.totalt.totalt} regler sjekket mot kartet:{" "}
            {oppsummering.totalt.ok} som regulert, {oppsummering.totalt.avvik} avvik.
          </Paragraph>
          {[oppsummering.perKind, oppsummering.perKommuner].map((tabell, indeks) => (
            <Table key={indeks} data-size="sm" zebra>
              <Table.Head>
                <Table.Row>
                  <Table.HeaderCell>{indeks === 0 ? "Type" : "Flytting"}</Table.HeaderCell>
                  <Table.HeaderCell>Regler</Table.HeaderCell>
                  <Table.HeaderCell>Sjekket</Table.HeaderCell>
                  <Table.HeaderCell>Avvik</Table.HeaderCell>
                </Table.Row>
              </Table.Head>
              <Table.Body>
                {tabell.map((rad) => (
                  <Table.Row key={rad.navn}>
                    <Table.Cell>{rad.navn}</Table.Cell>
                    <Table.Cell>{rad.totalt}</Table.Cell>
                    <Table.Cell>{rad.ok + rad.avvik}</Table.Cell>
                    <Table.Cell>{rad.avvik}</Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          ))}
        </>
      )}
      {foer && (
        <Paragraph data-size="sm">
          Før-bilde med {foer.length} matrikkelenheter vises som grå, stiplede teiger.{" "}
          <Button variant="tertiary" data-size="sm" onClick={() => onFoer(null)}>
            Fjern
          </Button>
        </Paragraph>
      )}

      {sammendrag.kommuner.length > 0 && (
        <>
          {sammendrag.delteTeiger.map((delt) => (
            <Alert key={delt.teigId} data-color="danger" data-size="sm">
              Teig {delt.teigId} har matrikkelenheter i flere kommuner:{" "}
              {delt.kommunenumre.join(", ")}
            </Alert>
          ))}
          <Table data-size="sm" zebra>
            <Table.Head>
              <Table.Row>
                <Table.HeaderCell>Kommune</Table.HeaderCell>
                <Table.HeaderCell>Enheter</Table.HeaderCell>
                <Table.HeaderCell>Teiger</Table.HeaderCell>
                <Table.HeaderCell>Adresser</Table.HeaderCell>
              </Table.Row>
            </Table.Head>
            <Table.Body>
              {sammendrag.kommuner.map((kommune) => (
                <Table.Row key={kommune.kommunenummer}>
                  <Table.Cell>
                    <span
                      className="kontroll-farge"
                      style={{ background: kommuneFarge(kommune.kommunenummer) }}
                      aria-hidden
                    />
                    {kommune.kommunenummer}
                  </Table.Cell>
                  <Table.Cell>{kommune.matrikkelenheter}</Table.Cell>
                  <Table.Cell>{kommune.teiger}</Table.Cell>
                  <Table.Cell>{kommune.adresser}</Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
          <details>
            <summary>Matrikkelnumre per kommune</summary>
            {sammendrag.kommuner.map((kommune) => (
              <Paragraph key={kommune.kommunenummer} data-size="sm">
                <strong>{kommune.kommunenummer}:</strong> {kommune.matrikkelnumre.join(", ")}
                {kommune.utenMatrikkelnummer > 0 &&
                  ` (+ ${kommune.utenMatrikkelnummer} uten matrikkelnummer)`}
              </Paragraph>
            ))}
          </details>
        </>
      )}

      {regelsett && rader.length > 0 && (
        <>
          <Heading level={3} data-size="xs">
            Mot reguleringen
          </Heading>
          <Paragraph data-size="sm">
            {antall("ok")} som regulert, {antall("avvik")} avvik, {antall("ikkeBerort")} ikke berørt
          </Paragraph>
          {avvik.slice(0, MAKS_AVVIK).map((rad) => (
            <Alert key={rad.stilNokkel} data-color="danger" data-size="sm">
              {rad.kommunenummer} {rad.nokkel}: {rad.vurdering.melding}
            </Alert>
          ))}
          {avvik.length > MAKS_AVVIK && (
            <Paragraph data-size="sm">…og {avvik.length - MAKS_AVVIK} avvik til</Paragraph>
          )}
        </>
      )}

      {foerEtter && (
        <>
          <Heading level={3} data-size="xs">
            Før og etter
          </Heading>
          <Paragraph data-size="sm">
            {foerEtter.uendret} teiger i ro, {foerEtter.ikkeHentet} fra før-bildet er ikke hentet nå
          </Paragraph>
          {foerEtter.flyttet.map((flytting) => (
            <Paragraph key={`${flytting.fra}-${flytting.til}`} data-size="sm">
              {flytting.antall} teiger flyttet {flytting.fra} → {flytting.til}
            </Paragraph>
          ))}
        </>
      )}

      {regelsett && (
        <details>
          <summary>
            Sjekkliste ({sjekkliste.filter((rad) => rad.status !== "ikkeSjekket").length} av{" "}
            {sjekkliste.length} sjekket)
          </summary>
          <Table data-size="sm" zebra>
            <Table.Body>
              {sjekkliste.map(({ regel, status }) => (
                <Table.Row key={regel.id}>
                  <Table.Cell>{status === "ok" ? "✓" : status === "avvik" ? "✗" : "–"}</Table.Cell>
                  <Table.Cell>{beskrivRegel(regel)}</Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </details>
      )}
    </div>
  );
}
