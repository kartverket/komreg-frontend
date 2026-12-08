import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { useEffect } from "react";
import { Map as OlMap } from "@/components/Map/_Map";
import { useMap } from "@/components/Map/MapContext";
import type { Map as OlMapType } from "ol";
import type { Matrikkelenhet } from "@/types/Matrikkelenhet";
import type { Teig } from "@/types/TeigResponse";
import { useMatrikkelenheter } from "@/hooks/useMatrikkelenheter";
import { TransferAreaExport } from "./TransferAreaExport";

function MapCapture({ onMap }: { onMap: (map: OlMapType) => void }) {
  const map = useMap();
  useEffect(() => onMap(map), [map, onMap]);
  return null;
}

function teig(id: number, x: number): Teig {
  return {
    type: "Feature",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [500000 + x, 6600000],
          [500010 + x, 6600000],
          [500010 + x, 6600010],
          [500000 + x, 6600010],
          [500000 + x, 6600000],
        ],
      ],
    },
    properties: { lokalid: id },
  };
}

function matrikkelenhet(id: string, selectedTeig: Teig): Matrikkelenhet {
  return {
    id,
    features: [selectedTeig],
    matrikkelnummer: { kommunenummer: "0301", gardsnummer: 1, bruksnummer: 1 },
  };
}

describe("TransferAreaExport", () => {
  beforeEach(() => {
    useMatrikkelenheter.getState().clearMatrikkelenheter();
  });

  it("requires a current map preview before download and invalidates it when selection changes", async () => {
    useMatrikkelenheter
      .getState()
      .addMatrikkelenhet("0301/1/1", matrikkelenhet("0301/1/1", teig(1, 0)));
    let map: OlMapType | undefined;
    const onMap = (instance: OlMapType) => {
      map = instance;
    };

    render(
      <OlMap>
        <MapCapture onMap={onMap} />
        <TransferAreaExport />
      </OlMap>,
    );

    const previewButton = await screen.findByRole("button", {
      name: "Forhåndsvis flytteområde (1 teig)",
    });
    expect(screen.queryByRole("button", { name: "Last ned GeoJSON" })).not.toBeInTheDocument();

    fireEvent.click(previewButton);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Last ned GeoJSON" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Last ned shapefil (.zip)" })).toBeEnabled();
      expect(map?.getLayers().getLength()).toBe(1);
    });

    useMatrikkelenheter
      .getState()
      .addMatrikkelenhet("0301/1/2", matrikkelenhet("0301/1/2", teig(2, 20)));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Forhåndsvis flytteområde (2 teiger)" }),
      ).toBeEnabled();
      expect(screen.queryByRole("button", { name: "Last ned GeoJSON" })).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Last ned shapefil (.zip)" }),
      ).not.toBeInTheDocument();
      expect(map?.getLayers().getLength()).toBe(0);
    });
  });
});
