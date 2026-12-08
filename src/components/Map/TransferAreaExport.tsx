import { useEffect, useState } from "react";
import { Button } from "@kv-designsystem/react";
import GeoJSON from "ol/format/GeoJSON";
import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import Fill from "ol/style/Fill";
import Stroke from "ol/style/Stroke";
import Style from "ol/style/Style";
import { useMatrikkelenheter } from "@/hooks/useMatrikkelenheter";
import { createTransferAreaFeature, getSelectedTeiger } from "@/utils/TransferAreaGeoJson";
import { createTransferAreaShapefileZip } from "@/utils/TransferAreaShapefile";
import { useMap } from "./MapContext";

const previewStyle = new Style({
  fill: new Fill({ color: "rgba(177, 64, 158, 0.12)" }),
  stroke: new Stroke({ color: "#b1409e", width: 4 }),
});

function downloadFile(file: Blob, filename: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function TransferAreaExport() {
  const map = useMap();
  const matrikkelenheter = useMatrikkelenheter((state) => state.matrikkelenheter);
  const selectedTeiger = getSelectedTeiger(matrikkelenheter.values());
  const selectedTeigCount = selectedTeiger.length;
  const selectionKey = selectedTeiger
    .map((teig) => teig.properties.lokalid)
    .sort((a, b) => a - b)
    .join(",");
  const [preview, setPreview] = useState<{
    feature: ReturnType<typeof createTransferAreaFeature>;
    geoJson: string;
    selectionKey: string;
  } | null>(null);
  const [isWritingShapefile, setIsWritingShapefile] = useState(false);
  const [shapefileError, setShapefileError] = useState<string | null>(null);
  const hasCurrentPreview = preview?.selectionKey === selectionKey && selectedTeigCount > 0;

  useEffect(() => {
    if (!preview || preview.selectionKey !== selectionKey) return;

    const feature = new GeoJSON().readFeatures(preview.geoJson, {
      dataProjection: "EPSG:4326",
      featureProjection: "EPSG:3857",
    })[0];
    if (!feature) throw new Error("Could not read transfer area preview");
    const layer = new VectorLayer({
      source: new VectorSource({ features: [feature] }),
      style: previewStyle,
    });
    map.addLayer(layer);
    return () => {
      map.removeLayer(layer);
    };
  }, [map, preview, selectionKey]);

  function showPreview() {
    const feature = createTransferAreaFeature(matrikkelenheter.values());
    setPreview({
      feature,
      geoJson: JSON.stringify(feature),
      selectionKey,
    });
  }

  function downloadGeoJson() {
    if (!hasCurrentPreview || !preview) {
      throw new Error("Preview the current transfer area before downloading it");
    }

    downloadFile(
      new Blob([preview.geoJson], { type: "application/geo+json" }),
      "flytteomraade.geojson",
    );
  }

  async function downloadShapefile() {
    if (!hasCurrentPreview || !preview) {
      throw new Error("Preview the current transfer area before downloading it");
    }

    setIsWritingShapefile(true);
    setShapefileError(null);
    try {
      const zip = await createTransferAreaShapefileZip(preview.feature);
      const currentSelectionKey = getSelectedTeiger(
        useMatrikkelenheter.getState().matrikkelenheter.values(),
      )
        .map((teig) => teig.properties.lokalid)
        .sort((a, b) => a - b)
        .join(",");
      if (currentSelectionKey !== preview.selectionKey) {
        setShapefileError("Utvalget er endret. Forhåndsvis flytteområdet på nytt.");
        return;
      }

      downloadFile(zip, "flytteomraade.zip");
    } catch (error) {
      console.error("Failed to generate SSR shapefile archive", error);
      setShapefileError("Kunne ikke lage shapefilpakken.");
    } finally {
      setIsWritingShapefile(false);
    }
  }

  return hasCurrentPreview ? (
    <>
      <Button variant="secondary" data-size="sm" onClick={downloadGeoJson}>
        Last ned GeoJSON
      </Button>
      <Button
        variant="primary"
        data-size="sm"
        disabled={isWritingShapefile}
        onClick={() => void downloadShapefile()}
      >
        {isWritingShapefile ? "Lager shapefil …" : "Last ned shapefil (.zip)"}
      </Button>
      {shapefileError && <span role="alert">{shapefileError}</span>}
    </>
  ) : (
    <>
      <Button
        variant="secondary"
        data-size="sm"
        disabled={selectedTeigCount === 0}
        onClick={showPreview}
      >
        Forhåndsvis flytteområde ({selectedTeigCount} {selectedTeigCount === 1 ? "teig" : "teiger"})
      </Button>
      {shapefileError && <span role="alert">{shapefileError}</span>}
    </>
  );
}
