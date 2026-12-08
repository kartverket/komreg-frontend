import { describe, expect, it } from "vite-plus/test";
import GeoJSON from "ol/format/GeoJSON";
import MultiPolygon from "ol/geom/MultiPolygon";
import Polygon from "ol/geom/Polygon";
import type { Matrikkelenhet } from "@/types/Matrikkelenhet";
import type { Teig } from "@/types/TeigResponse";
import { getSelectedTeiger, serializeTransferArea } from "./TransferAreaGeoJson";

// edgeStops adds vertices on the horizontal edges so neighbouring teiger share vertices, like real data
function teig(
  id: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  edgeStops: number[] = [],
): Teig {
  return {
    type: "Feature",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [minX, minY],
          ...edgeStops.map((x) => [x, minY]),
          [maxX, minY],
          [maxX, maxY],
          ...[...edgeStops].reverse().map((x) => [x, maxY]),
          [minX, maxY],
          [minX, minY],
        ],
      ],
    },
    properties: { lokalid: id },
  };
}

function matrikkelenhet(id: string, features: Teig[]): Matrikkelenhet {
  return {
    id,
    features,
    matrikkelnummer: { kommunenummer: "0301", gardsnummer: 1, bruksnummer: 1 },
  };
}

function readGeometry(serialized: string) {
  const feature = new GeoJSON().readFeatures(serialized)[0];
  if (!feature) throw new Error("Expected exported feature");
  const geometry = feature.getGeometry();
  if (!geometry) throw new Error("Expected exported geometry");
  return geometry;
}

describe("TransferAreaGeoJson", () => {
  it("dissolves selected teiger and deduplicates teiger shared by matrikkelenheter", () => {
    const first = teig(1, 500000, 6600000, 500010, 6600010);
    const adjacent = teig(2, 500010, 6600000, 500020, 6600010);
    const selected = [
      matrikkelenhet("0301/1/1", [first, adjacent]),
      matrikkelenhet("0301/1/2", [adjacent]),
    ];

    expect(getSelectedTeiger(selected)).toHaveLength(2);
    const geometry = readGeometry(serializeTransferArea(selected));

    expect(geometry).toBeInstanceOf(Polygon);
    if (!(geometry instanceof Polygon)) throw new Error("Expected dissolved Polygon");
    expect(geometry.getCoordinates()).toHaveLength(1);
  });

  it("exports a single selected teig without calling union", () => {
    const geometry = readGeometry(
      serializeTransferArea([
        matrikkelenhet("0301/1/1", [teig(1, 500000, 6600000, 500010, 6600010)]),
      ]),
    );

    expect(geometry).toBeInstanceOf(Polygon);
    if (!(geometry instanceof Polygon)) throw new Error("Expected Polygon");
    expect(geometry.getCoordinates()).toHaveLength(1);
  });

  it("exports disconnected selected areas as a MultiPolygon in GeoJSON coordinates", () => {
    const first = teig(1, 500000, 6600000, 500010, 6600010);
    const distant = teig(2, 500100, 6600000, 500110, 6600010);

    const geometry = readGeometry(
      serializeTransferArea([matrikkelenhet("0301/1/1", [first, distant])]),
    );

    expect(geometry).toBeInstanceOf(MultiPolygon);
    if (!(geometry instanceof MultiPolygon)) throw new Error("Expected MultiPolygon");
    expect(geometry.getPolygons()).toHaveLength(2);
    const [longitude, latitude] = geometry.getCoordinates()[0]?.[0]?.[0] ?? [];
    expect(longitude).toBeGreaterThan(0);
    expect(longitude).toBeLessThan(30);
    expect(latitude).toBeGreaterThan(50);
    expect(latitude).toBeLessThan(75);
  });

  it("fills enclosed gaps by exporting only the outer ring", () => {
    const frame = [
      teig(1, 500000, 6600060, 500100, 6600100, [500040, 500060]),
      teig(2, 500000, 6600000, 500100, 6600040, [500040, 500060]),
      teig(3, 500000, 6600040, 500040, 6600060),
      teig(4, 500060, 6600040, 500100, 6600060),
    ];

    const geometry = readGeometry(serializeTransferArea([matrikkelenhet("0301/1/1", frame)]));

    const polygons =
      geometry instanceof Polygon
        ? [geometry]
        : geometry instanceof MultiPolygon
          ? geometry.getPolygons()
          : [];
    expect(polygons).toHaveLength(1);
    expect(polygons[0]?.getCoordinates()).toHaveLength(1);
  });
});
