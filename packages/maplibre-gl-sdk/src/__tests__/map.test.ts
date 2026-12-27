import { describe, expect, it, vi } from "vitest";
import type { StyleSpecification } from "maplibre-gl";
import { MapkaMap } from "../map.js";
import type { MapkaLayerPopupOptions } from "../types/popup.js";

type Listener = (event: object) => void;

const canvas = document.createElement("canvas");

vi.mock("maplibre-gl", () => ({
  Popup: class {
    public setDOMContent = () => this;
    public setLngLat = () => this;
    public addTo = () => this;
    public remove = vi.fn();
  },
  /** Keeps its layers across setStyle, as MapLibre does when only their metadata changes */
  Map: class {
    public listeners: Record<string, Listener> = {};
    public layers: Record<string, { metadata: unknown }> = { prices: { metadata: {} } };
    public getCanvas = vi.fn(() => canvas);
    public getZoom = vi.fn(() => 5);
    public isMoving = vi.fn(() => false);
    public getLayersOrder = () => Object.keys(this.layers);
    public getLayer = (id: string) => this.layers[id];
    public queryRenderedFeatures = vi.fn(() => [
      { geometry: { type: "Point" }, properties: {}, state: {}, layer: { id: "prices" } },
    ]);

    // oxlint-disable-next-line class-methods-use-this -- MapkaMap calls it through super, which needs a prototype method
    public setMissingStyleImageResolver() {}

    public on(type: string, listener: Listener) {
      this.listeners[type] = listener;
    }

    // oxlint-disable-next-line class-methods-use-this -- MapkaMap calls it through super, which needs a prototype method
    public setStyle(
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
  const point = () => {
    listeners.mousemove({
      lngLat: { toArray: () => [0, 0] },
      point: { x: 0, y: 0 },
      originalEvent: { target: canvas },
    });
  };
  const text = () => map.hoverPopup?.container.textContent;
  return { map, listeners, point, text };
}

describe("MapkaMap", () => {
  it("opens the hover popup a style describes, and closes it when the pointer leaves the map", () => {
    const { map, listeners, point, text } = createMap();
    map.setStyle(styleWith({ trigger: "hover", content: { title: "Old" } }));

    point();
    expect(text()).toBe("Old");

    listeners.mouseout({});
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
