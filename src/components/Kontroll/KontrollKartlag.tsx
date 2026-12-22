import { useEffect } from "react";
import { Feature, type MapBrowserEvent } from "ol";
import MultiPolygon from "ol/geom/MultiPolygon";
import Point from "ol/geom/Point";
import Polygon from "ol/geom/Polygon";
import CircleStyle from "ol/style/Circle";
import Fill from "ol/style/Fill";
import Stroke from "ol/style/Stroke";
import Style, { type StyleFunction } from "ol/style/Style";
import Text from "ol/style/Text";
import type { Coordinate } from "ol/coordinate";
import type VectorSource from "ol/source/Vector";
import { useMap } from "@/components/Map/MapContext";
import { VectorLayer } from "@/components/Map/VectorLayer";
import { useVectorSource } from "@/components/Map/VectorLayerContext";
import { kommuneFarge } from "@/domain/kontroll";
import type { Vurdering } from "@/domain/kontrollMotRegulering";
import type { Matrikkelenhet } from "@/types/Matrikkelenhet";
import {
  getGrunnkretsAtPoint,
  getMatrikkelenheterConnectedToTeigAtPoint,
  type ReguleringApiGrunnkrets,
} from "@/utils/TeigUtils";

const ENHET_ID = "matrikkelenhetId";
const KOMMUNENUMMER = "kommunenummer";
const STATUS = "status";
const NAVN = "navn";

export type Klikkmodus = "teiger" | "kretser";

function medOpasitet(farge: string, opasitet: number) {
  return farge.replace("hsl(", "hsla(").replace(")", `, ${opasitet})`);
}

const enhetStil: StyleFunction = (feature) => {
  const avvik = (feature.get(STATUS) as Vurdering["status"]) === "avvik";
  const farge = avvik ? "#c30000" : kommuneFarge(feature.get(KOMMUNENUMMER) as string);
  if (feature.getGeometry() instanceof Point) {
    return new Style({
      image: new CircleStyle({
        radius: 6,
        fill: new Fill({ color: "#fff" }),
        stroke: new Stroke({ color: farge, width: 4 }),
      }),
    });
  }
  return new Style({
    fill: new Fill({ color: avvik ? "rgba(195,0,0,0.35)" : medOpasitet(farge, 0.3) }),
    stroke: new Stroke({
      color: farge,
      width: avvik ? 4 : 3,
      lineDash: avvik ? [8, 4] : undefined,
    }),
  });
};

const kretsStil: StyleFunction = (feature, resolution) =>
  new Style({
    fill: new Fill({
      color: medOpasitet(kommuneFarge(feature.get(KOMMUNENUMMER) as string), 0.08),
    }),
    stroke: new Stroke({
      color: kommuneFarge(feature.get(KOMMUNENUMMER) as string),
      width: 3,
      lineDash: [10, 6],
    }),
    text:
      resolution <= 60
        ? new Text({
            text: feature.get(NAVN) as string,
            fill: new Fill({ color: "#fff" }),
            stroke: new Stroke({ color: "#2b2e33", width: 3 }),
            font: "12px system-ui, sans-serif",
          })
        : undefined,
  });

const foerStil = new Style({
  fill: new Fill({ color: "rgba(120,120,120,0.12)" }),
  stroke: new Stroke({ color: "#6b6b6b", width: 2, lineDash: [3, 5] }),
});

// Tegner det som er hentet etter kjøringen i fargen til kommunen objektene ligger i nå. Klikk
// henter enheten eller kretsen under klikket, og klikk på en valgt enhet fjerner den igjen.
export function KontrollKartlag({
  matrikkelenheter,
  statuser,
  kretser,
  foer,
  modus,
  onLeggTil,
  onFjern,
  onKrets,
}: {
  matrikkelenheter: Matrikkelenhet[];
  statuser: Map<string, Vurdering["status"]>;
  kretser: ReguleringApiGrunnkrets[];
  foer: Matrikkelenhet[] | null;
  modus: Klikkmodus;
  onLeggTil: (matrikkelenheter: Matrikkelenhet[]) => void;
  onFjern: (id: string) => void;
  onKrets: (krets: ReguleringApiGrunnkrets) => void | Promise<void>;
}) {
  return (
    <>
      {foer && (
        <VectorLayer style={foerStil}>
          <TeigFeatures matrikkelenheter={foer} />
        </VectorLayer>
      )}
      <VectorLayer style={kretsStil}>
        <KretsFeatures kretser={kretser} />
      </VectorLayer>
      <VectorLayer style={enhetStil}>
        <EnhetFeatures matrikkelenheter={matrikkelenheter} statuser={statuser} />
        <KlikkHandler modus={modus} onLeggTil={onLeggTil} onFjern={onFjern} onKrets={onKrets} />
      </VectorLayer>
    </>
  );
}

function teigPolygon(teig: Matrikkelenhet["features"][number]) {
  // Regulerings-API-et gir koordinater i EPSG:32633.
  return new Polygon(teig.geometry.coordinates).transform("EPSG:32633", "EPSG:3857");
}

function TeigFeatures({ matrikkelenheter }: { matrikkelenheter: Matrikkelenhet[] }) {
  const source = useVectorSource();
  useEffect(() => {
    const features = matrikkelenheter.flatMap((enhet) =>
      enhet.features.map((teig) => new Feature({ geometry: teigPolygon(teig) })),
    );
    source.addFeatures(features);
    return () => {
      features.forEach((feature) => source.removeFeature(feature));
    };
  }, [matrikkelenheter, source]);
  return null;
}

function EnhetFeatures({
  matrikkelenheter,
  statuser,
}: {
  matrikkelenheter: Matrikkelenhet[];
  statuser: Map<string, Vurdering["status"]>;
}) {
  const source = useVectorSource();
  useEffect(() => {
    const features = matrikkelenheter.flatMap((enhet) => {
      const kommunenummer = enhet.matrikkelnummer.kommunenummer;
      const status = statuser.get(`enhet:${enhet.id}`);
      const teiger = enhet.features.map(
        (teig) =>
          new Feature({
            geometry: teigPolygon(teig),
            [ENHET_ID]: enhet.id,
            [KOMMUNENUMMER]: kommunenummer,
            [STATUS]: status,
          }),
      );
      const adresser = (enhet.addresses ?? []).flatMap((adresse) => {
        const punkt = adresse.representasjonspunkt;
        if (!punkt) return [];
        const adressekommune = adresse.kommunenummer ?? kommunenummer;
        return new Feature({
          geometry: new Point([punkt.lon, punkt.lat]).transform(`EPSG:${punkt.epsg}`, "EPSG:3857"),
          [KOMMUNENUMMER]: adressekommune,
          [STATUS]: statuser.get(
            `adresse:${adressekommune}/${adresse.adressekode}/${adresse.nummer}${adresse.bokstav ?? ""}`,
          ),
        });
      });
      return [...teiger, ...adresser];
    });
    source.addFeatures(features);
    return () => {
      features.forEach((feature) => source.removeFeature(feature));
    };
  }, [matrikkelenheter, statuser, source]);
  return null;
}

function KretsFeatures({ kretser }: { kretser: ReguleringApiGrunnkrets[] }) {
  const source = useVectorSource();
  useEffect(() => {
    const features = kretser.map(
      (krets) =>
        new Feature({
          geometry: new MultiPolygon(krets.geometry.coordinates).transform(
            "EPSG:32633",
            "EPSG:3857",
          ),
          [KOMMUNENUMMER]: krets.properties.municipalityNumber,
          [NAVN]: `${krets.properties.kretsnavn} (${krets.properties.municipalityNumber})`,
        }),
    );
    source.addFeatures(features);
    return () => {
      features.forEach((feature) => source.removeFeature(feature));
    };
  }, [kretser, source]);
  return null;
}

function enhetVedKoordinat(source: VectorSource, koordinat: Coordinate) {
  return source
    .getFeaturesAtCoordinate(koordinat)
    .find((feature) => feature.get(ENHET_ID))
    ?.get(ENHET_ID) as string | undefined;
}

function KlikkHandler({
  modus,
  onLeggTil,
  onFjern,
  onKrets,
}: {
  modus: Klikkmodus;
  onLeggTil: (matrikkelenheter: Matrikkelenhet[]) => void;
  onFjern: (id: string) => void;
  onKrets: (krets: ReguleringApiGrunnkrets) => void | Promise<void>;
}) {
  const map = useMap();
  const source = useVectorSource();

  useEffect(() => {
    let aktiv = true;

    async function handleClick(event: MapBrowserEvent) {
      try {
        if (modus === "kretser") {
          const krets = await getGrunnkretsAtPoint(event.coordinate);
          if (aktiv && krets) await onKrets(krets);
          return;
        }
        const eksisterende = enhetVedKoordinat(source, event.coordinate);
        if (eksisterende) {
          onFjern(eksisterende);
          return;
        }
        const funnet = await getMatrikkelenheterConnectedToTeigAtPoint(event.coordinate);
        if (aktiv) onLeggTil(funnet);
      } catch (error) {
        console.error("Kunne ikke hente fra kartet", error);
      }
    }

    map.on("click", handleClick);
    return () => {
      aktiv = false;
      map.un("click", handleClick);
    };
  }, [map, source, modus, onLeggTil, onFjern, onKrets]);

  return null;
}
