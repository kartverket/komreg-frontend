import union from "@turf/union";
import Feature from "ol/Feature";
import GeoJSON, {
  type GeoJSONFeature,
  type GeoJSONMultiPolygon,
  type GeoJSONPolygon,
} from "ol/format/GeoJSON";
import Polygon from "ol/geom/Polygon";
import type { Matrikkelenhet } from "@/types/Matrikkelenhet";
import type { Teig } from "@/types/TeigResponse";

type AreaGeometry = GeoJSONPolygon | GeoJSONMultiPolygon;

export function getSelectedTeiger(matrikkelenheter: Iterable<Matrikkelenhet>): Teig[] {
  const teigerById = new Map<number, Teig>();
  for (const matrikkelenhet of matrikkelenheter) {
    for (const teig of matrikkelenhet.features) {
      teigerById.set(teig.properties.lokalid, teig);
    }
  }
  return Array.from(teigerById.values());
}

export function serializeTransferArea(matrikkelenheter: Iterable<Matrikkelenhet>): string {
  return JSON.stringify(createTransferAreaFeature(matrikkelenheter));
}

export function createTransferAreaFeature(
  matrikkelenheter: Iterable<Matrikkelenhet>,
): GeoJSONFeature {
  const teiger = getSelectedTeiger(matrikkelenheter);
  if (teiger.length === 0) {
    throw new Error("Cannot export a transfer area without selected teiger");
  }

  const geoJsonFeatures = new GeoJSON().writeFeaturesObject(
    teiger.map((teig) => new Feature(new Polygon(teig.geometry.coordinates))),
    { dataProjection: "EPSG:4326", featureProjection: "EPSG:32633" },
  ).features;
  const polygonFeatures = geoJsonFeatures.filter(
    (feature): feature is GeoJSONFeature & { geometry: GeoJSONPolygon } =>
      feature.geometry?.type === "Polygon",
  );
  if (polygonFeatures.length !== geoJsonFeatures.length) {
    throw new Error("A selected teig did not have Polygon geometry");
  }

  const [firstPolygon, ...remainingPolygons] = polygonFeatures;
  if (!firstPolygon) {
    throw new Error("Could not dissolve selected teiger");
  }

  let dissolved: GeoJSONFeature & { geometry: AreaGeometry } = firstPolygon;
  for (const polygon of remainingPolygons) {
    const merged = union({
      type: "FeatureCollection",
      features: [dissolved, polygon],
    });
    if (!merged) {
      throw new Error("Could not dissolve selected teiger");
    }
    dissolved = merged;
  }

  return {
    ...dissolved,
    geometry: removeInteriorRings(dissolved.geometry),
  };
}

function removeInteriorRings(geometry: AreaGeometry): AreaGeometry {
  if (geometry.type === "Polygon") {
    const outerRing = geometry.coordinates[0];
    if (!outerRing) throw new Error("Dissolved Polygon has no outer ring");
    return { ...geometry, coordinates: [outerRing] };
  }

  const polygons = geometry.coordinates.map((rings) => {
    const outerRing = rings[0];
    if (!outerRing) throw new Error("Dissolved MultiPolygon part has no outer ring");
    return [outerRing];
  });
  return { ...geometry, coordinates: polygons };
}
