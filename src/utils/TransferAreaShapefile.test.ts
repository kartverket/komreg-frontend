import { describe, expect, it } from "vite-plus/test";
import type { GeoJSONFeature } from "ol/format/GeoJSON";
import { createTransferAreaShapefileZip } from "./TransferAreaShapefile";

describe("createTransferAreaShapefileZip", () => {
  it("creates an SSR shapefile set with a WGS 84 projection", async () => {
    const feature: GeoJSONFeature = {
      type: "Feature",
      properties: {},
      geometry: {
        type: "MultiPolygon",
        coordinates: [
          [
            [
              [10, 60],
              [11, 60],
              [11, 61],
              [10, 61],
              [10, 60],
            ],
          ],
          [
            [
              [12, 60],
              [13, 60],
              [13, 61],
              [12, 61],
              [12, 60],
            ],
          ],
        ],
      },
    };

    const archive = await createTransferAreaShapefileZip(feature);
    const contents = new TextDecoder().decode(await archive.arrayBuffer());

    expect(contents).toContain("flytteomraade.shp");
    expect(contents).toContain("flytteomraade.shx");
    expect(contents).toContain("flytteomraade.dbf");
    expect(contents).toContain("flytteomraade.prj");
    expect(contents).toContain("WGS_1984");
  });
});
