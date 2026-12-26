import { describe, expect, it, vi } from "vitest";
import type { StyleSpecification } from "maplibre-gl";
import { MapkaMap } from "../map.js";
import type { MapkaHoverPopup } from "../modules/hoverPopup.js";
import type { MapkaLayerPopupOptions } from "../types/popup.js";

type Listener = (event: object) => void;

const canvas = document.createElement("canvas");

vi.mock("maplibre-gl", () => ({
  Popup: class {
    setDOMContent = () => this;
    setLngLat = () => this;
    addTo = () => this;
    remove = vi.fn();
  },
  /** Keeps its layers across setStyle, as MapLibre does when only their metadata changes */
  Map: class {
    listeners: Record<string, Listener> = {};
    layers: Record<string, { metadata: unknown }> = { prices: { metadata: {} } };
    getCanvas = () => canvas;
    getZoom = () => 5;
    isMoving = () => false;
    getLayersOrder = () => Object.keys(this.layers);
    getLayer = (id: string) => this.layers[id];
    queryRenderedFeatures = () => [
      { geometry: { type: "Point" }, properties: {}, state: {}, layer: { id: "prices" } },
    ];
    setMissingStyleImageResolver() {}
    on(type: string, listener: Listener) {
      this.listeners[type] = listener;
    }
    setStyle(
      style: StyleSpecification,
      { transformStyle }: { transformStyle: (prev: undefined, next: StyleSpecification) => void },
    ) {
      transformStyle(undefined, style);
    }
  },
}));

const styleWith = (popup: MapkaLayerPopupOptions): StyleSpecification => ({
  version: 8,
  sources: {},
  layers: [{ id: "prices", type: "circle", source: "s", metadata: { mapka: { popup } } }],
});

function createMap() {
  const map = new MapkaMap({ apiKey: "key", container: "map" });
  const { listeners } = map as unknown as { listeners: Record<string, Listener> };
  const point = () =>
    listeners.mousemove?.({
      lngLat: { toArray: () => [0, 0] },
      point: { x: 0, y: 0 },
      originalEvent: { target: canvas },
    });
  const text = () => (map.hoverPopup as MapkaHoverPopup | null)?.container.textContent;
  return { map, listeners, point, text };
}

describe("MapkaMap", () => {
  it("opens the hover popup a style describes, and closes it when the pointer leaves the map", () => {
    const { map, listeners, point, text } = createMap();
    map.setStyle(styleWith({ trigger: "hover", content: { title: "Old" } }));

    point();
    expect(text()).toBe("Old");

    listeners.mouseout?.({});
    expect(map.hoverPopup).toBeNull();
  });

  it("closes the hover popup on a new style, and shows what that one says of a layer both have", () => {
    const { map, point, text } = createMap();
    map.setStyle(styleWith({ trigger: "hover", content: { title: "Old" } }));
    point();

    map.setStyle(styleWith({ trigger: "hover", content: { title: "New" } }));
    expect(map.hoverPopup).toBeNull();

    point();
    expect(text()).toBe("New");
  });

  it("closes the hover popup with the others", () => {
    const { map, point } = createMap();
    map.setStyle(styleWith({ trigger: "hover", content: { title: "Old" } }));
    point();

    map.removePopups();

    expect(map.hoverPopup).toBeNull();
  });
});
