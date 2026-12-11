import { useEffect, useState } from "react";
import { Heading, Link, Paragraph, Table, Button, Flex, Alert } from "@kv-designsystem/react";
import { Link as RouterLink } from "@tanstack/react-router";
import { listReguleringer } from "@/api/reguleringer";
import type { ReguleringSummary } from "@/domain/regulering";

export function Reguleringer() {
  const [items, setItems] = useState<ReguleringSummary[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void listReguleringer()
      .then((reguleringer) => {
        if (active) setItems(reguleringer);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Kunne ikke hente reguleringer");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleStartKjoring(id: string) {
    try {
      const response = await fetch(`/api/regulering/api/reform/${id}/run`, {
        method: "POST",
      });
      if (!response.ok) {
        throw new Error("Kunne ikke starte kjøring", { cause: response });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kunne ikke starte kjøring");
    }
  }

  return (
    <>
      <Heading level={1} data-size="lg">
        Reguleringer
      </Heading>
      {error && (
        <Alert data-color="danger" role="alert">
          <Paragraph className="form-error">{error}</Paragraph>
        </Alert>
      )}
      {!error && items === null && <Paragraph>Henter reguleringer…</Paragraph>}
      {!error && items?.length === 0 && (
        <Paragraph>Ingen reguleringer er opprettet ennå.</Paragraph>
      )}
      {items && items.length > 0 && (
        <div className="regulering-table-wrapper">
          <Table data-size="sm" zebra hover>
            <Table.Head>
              <Table.Row>
                <Table.HeaderCell>Navn</Table.HeaderCell>
                <Table.HeaderCell>Ikrafttredelse</Table.HeaderCell>
                <Table.HeaderCell aria-label="Last ned"></Table.HeaderCell>
              </Table.Row>
            </Table.Head>
            <Table.Body>
              {items.map((item) => (
                <Table.Row className="regulering-table-row" key={item.id}>
                  <Table.Cell>
                    <Link asChild>
                      <RouterLink
                        className="regulering-table-link"
                        to="/reguleringer/$reguleringId"
                        params={{ reguleringId: String(item.id) }}
                      >
                        {item.navn}
                      </RouterLink>
                    </Link>
                  </Table.Cell>
                  <Table.Cell>{item.ikrafttredelse}</Table.Cell>
                  <Table.Cell>
                    <Flex>
                      <Button asChild variant="secondary">
                        <a href={`/api/regulering/api/reguleringer/${item.id}`}>Last ned</a>
                      </Button>
                      <Button onClick={() => handleStartKjoring(item.id.toString())}>
                        Start kjøring
                      </Button>
                    </Flex>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </div>
      )}
    </>
  );
}
