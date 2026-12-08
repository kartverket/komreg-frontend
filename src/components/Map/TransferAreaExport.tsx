import { useEffect, useState } from "react";
import { Button } from "@kv-designsystem/react";
import GeoJSON from "ol/format/GeoJSON";
import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import Fill from "ol/style/Fill";
import Stroke from "ol/style/Stroke";
import Style from "ol/style/Style";
import { useMatrikkelenheter } from "@/hooks/useMatrikkelenheter";
import { getSelectedTeiger, serializeTransferArea } from "@/utils/TransferAreaGeoJson";
import { useMap } from "./MapContext";

const previewStyle = new Style({
  fill: new Fill({ color: "rgba(177, 64, 158, 0.12)" }),
  stroke: new Stroke({ color: "#b1409e", width: 4 }),
});

export function TransferAreaExport() {
  const map = useMap();
  const matrikkelenheter = useMatrikkelenheter((state) => state.matrikkelenheter);
  const selectedTeiger = getSelectedTeiger(matrikkelenheter.values());
  const selectedTeigCount = selectedTeiger.length;
  const selectionKey = selectedTeiger
    .map((teig) => teig.properties.lokalid)
    .sort((a, b) => a - b)
    .join(",");
  const [preview, setPreview] = useState<{ geoJson: string; selectionKey: string } | null>(null);
  const hasCurrentPreview = preview?.selectionKey === selectionKey && selectedTeigCount > 0;

  useEffect(() => {
    if (!preview || preview.selectionKey !== selectionKey) return;

    const feature = new GeoJSON().readFeature(preview.geoJson, {
      dataProjection: "EPSG:4326",
      featureProjection: "EPSG:3857",
    });
    const layer = new VectorLayer({
      source: new VectorSource({ features: [feature] }),
      style: previewStyle,
    });
    map.addLayer(layer);
    return () => map.removeLayer(layer);
  }, [map, preview, selectionKey]);

  function showPreview() {
    setPreview({
      geoJson: serializeTransferArea(matrikkelenheter.values()),
      selectionKey,
    });
  }

  function download() {
    if (!hasCurrentPreview || !preview) {
      throw new Error("Preview the current transfer area before downloading it");
    }

    const file = new Blob([preview.geoJson], {
      type: "application/geo+json",
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "flytteomraade.geojson";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return hasCurrentPreview ? (
    <Button variant="primary" data-size="sm" onClick={download}>
      Last ned GeoJSON
    </Button>
  ) : (
    <Button
      variant="secondary"
      data-size="sm"
      disabled={selectedTeigCount === 0}
      onClick={showPreview}
    >
      Forhåndsvis flytteområde ({selectedTeigCount}{" "}
      {selectedTeigCount === 1 ? "teig" : "teiger"})
    </Button>
  );
}
