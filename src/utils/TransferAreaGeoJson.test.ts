import { describe, expect, it } from "vite-plus/test";
import GeoJSON from "ol/format/GeoJSON";
import MultiPolygon from "ol/geom/MultiPolygon";
import Polygon from "ol/geom/Polygon";
import type { Matrikkelenhet } from "@/types/Matrikkelenhet";
import type { Teig } from "@/types/TeigResponse";
import { getSelectedTeiger, serializeTransferArea } from "./TransferAreaGeoJson";

function teig(id: number, minX: number, minY: number, maxX: number, maxY: number): Teig {
  return {
    type: "Feature",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [minX, minY],
          [maxX, minY],
          [maxX, maxY],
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
  const feature = new GeoJSON().readFeature(serialized);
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
      teig(1, 500000, 6600060, 500100, 6600100),
      teig(2, 500000, 6600000, 500100, 6600040),
      teig(3, 500000, 6600040, 500040, 6600060),
      teig(4, 500060, 6600040, 500100, 6600060),
    ];

    const geometry = readGeometry(serializeTransferArea([matrikkelenhet("0301/1/1", frame)]));

    expect(geometry).toBeInstanceOf(Polygon);
    if (!(geometry instanceof Polygon)) throw new Error("Expected Polygon");
    expect(geometry.getCoordinates()).toHaveLength(1);
  });
});
