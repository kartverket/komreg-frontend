import { useCallback, useMemo, useState } from "react";
import { Heading } from "@kv-designsystem/react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Map as OlMap } from "@/components/Map/_Map";
import { XYZLayer } from "@/components/Map/XYZLayer";
import { KontrollKartlag, type Klikkmodus } from "@/components/Kontroll/KontrollKartlag";
import { KontrollPanel } from "@/components/Kontroll/KontrollPanel";
import { MapLayerSelect } from "@/components/MapLayerSelect/MapLayerSelect";
import { MapSearch } from "@/components/Toolbar/MapSearch";
import { Toolbar } from "@/components/Toolbar/Toolbar";
import { lagKontrollsammendrag, sammenlignFoerEtter, utenMatrikkelenhet } from "@/domain/kontroll";
import { vurder, lesReguleringsfil, type Regelsett } from "@/domain/kontrollMotRegulering";
// Midlertidig kopi av komreg2027/test_kjoring/regulering2027.json, så siden virker uten opplasting.
import standardRegulering from "@/data/regulering2027.json";
import type { Matrikkelenhet } from "@/types/Matrikkelenhet";
import { getMatrikkelenheterInGrunnkrets, type ReguleringApiGrunnkrets } from "@/utils/TeigUtils";

const norgeskartTileUrl =
  "https://cache.kartverket.no/v1/wmts/1.0.0/topo/default/webmercator/{z}/{y}/{x}.png";

// Kontroll etter kjøring: klikk i kartet og se hvor Matrikkelen har teigene nå. Fristilt fra
// kartet der reguleringer settes opp, og bruker ikke den delte listen over valgte enheter.
export function KontrollPage() {
  const { lat, lon, zoom } = useSearch({ from: "/kontroll" });
  const navigate = useNavigate();
  const initialPosition =
    lat !== undefined && lon !== undefined && zoom !== undefined ? { lat, lon, zoom } : undefined;
  const [valgte, setValgte] = useState<Map<string, Matrikkelenhet>>(new Map());
  const [kretser, setKretser] = useState<Map<number, ReguleringApiGrunnkrets>>(new Map());
  const [modus, setModus] = useState<Klikkmodus>("teiger");
  const [regelsett, setRegelsett] = useState<Regelsett | null>(() =>
    lesReguleringsfil(standardRegulering),
  );
  const [foer, setFoer] = useState<Matrikkelenhet[] | null>(null);

  const leggTil = useCallback((funnet: Matrikkelenhet[]) => {
    setValgte((forrige) => new Map([...forrige, ...funnet.map((e) => [e.id, e] as const)]));
  }, []);
  const fjern = useCallback((id: string) => {
    setValgte((forrige) => utenMatrikkelenhet(forrige, id));
  }, []);
  // Klikk på en krets henter enhetene i den. Klikk én gang til skjuler bare omrisset.
  const veksleKrets = useCallback(
    async (krets: ReguleringApiGrunnkrets) => {
      if (kretser.has(krets.id)) {
        setKretser((forrige) => {
          const neste = new Map(forrige);
          neste.delete(krets.id);
          return neste;
        });
        return;
      }
      setKretser((forrige) => new Map(forrige).set(krets.id, krets));
      leggTil(await getMatrikkelenheterInGrunnkrets(krets.id));
    },
    [kretser, leggTil],
  );

  const matrikkelenheter = useMemo(() => [...valgte.values()], [valgte]);
  const sammendrag = useMemo(() => lagKontrollsammendrag(matrikkelenheter), [matrikkelenheter]);
  const rader = useMemo(() => vurder(regelsett, matrikkelenheter), [regelsett, matrikkelenheter]);
  const statuser = useMemo(
    () => new Map(rader.map((rad) => [rad.stilNokkel, rad.vurdering.status])),
    [rader],
  );
  const kretslager = useMemo(() => [...kretser.values()], [kretser]);
  const foerEtter = useMemo(
    () => (foer ? sammenlignFoerEtter(foer, matrikkelenheter) : null),
    [foer, matrikkelenheter],
  );

  return (
    <div className="map">
      <Heading level={1} className="map-title">
        Kontroll etter kjøring
      </Heading>
      <OlMap
        initialPosition={initialPosition}
        onPositionChange={(position) =>
          void navigate({ to: "/kontroll", search: position, replace: true })
        }
      >
        <XYZLayer tileUrl={norgeskartTileUrl} />
        <KontrollKartlag
          matrikkelenheter={matrikkelenheter}
          statuser={statuser}
          kretser={kretslager}
          foer={foer}
          modus={modus}
          onLeggTil={leggTil}
          onFjern={fjern}
          onKrets={veksleKrets}
        />
        <Toolbar>
          <MapSearch />
          <MapLayerSelect />
        </Toolbar>
        <KontrollPanel
          modus={modus}
          onModus={setModus}
          matrikkelenheter={matrikkelenheter}
          rader={rader}
          sammendrag={sammendrag}
          regelsett={regelsett}
          onRegelsett={setRegelsett}
          foer={foer}
          onFoer={setFoer}
          foerEtter={foerEtter}
          antallKretser={kretser.size}
          onTom={() => {
            setValgte(new Map());
            setKretser(new Map());
          }}
        />
      </OlMap>
    </div>
  );
}
