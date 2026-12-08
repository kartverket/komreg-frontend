import { zip as zipShapefile } from "@mapbox/shp-write";
import type { GeoJSONFeature, GeoJSONFeatureCollection } from "ol/format/GeoJSON";

export function createTransferAreaShapefileZip(feature: GeoJSONFeature): Promise<Blob> {
  const featureCollection: GeoJSONFeatureCollection = {
    type: "FeatureCollection",
    features: [{ ...feature, properties: { id: 1 } }],
  };
  return zipShapefile<"blob">(featureCollection, {
    compression: "STORE",
    outputType: "blob",
    types: {
      polygon: "flytteomraade",
      multipolygon: "flytteomraade",
    },
  });
}
