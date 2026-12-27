import { beforeEach, describe, expect, it, vi } from "vitest";
import { Popup } from "maplibre-gl";
import type { MapMouseEvent } from "maplibre-gl";
import { closeHoverPopup } from "../hoverPopup.js";
import { openClickPopups, updateHoverPopup } from "../layerPopup.js";
import type { MapkaMap } from "../../map.js";
import type { MapkaLayerPopupOptions } from "../../types/popup.js";

interface TestLayer {
  id: string;
  popup?: MapkaLayerPopupOptions | boolean;
}

const canvas = document.createElement("canvas");

const metadataOf = ({ popup }: TestLayer) => ({ mapka: { popup } });

function createMap(layers: TestLayer[], properties: Record<string, unknown> | null) {
  const map = {
    hoverPopup: null as MapkaMap["hoverPopup"],
    popups: [],
    getCanvas: () => canvas,
    getZoom: () => 5,
    isMoving: vi.fn(() => false),
    getLayersOrder: () => layers.map(({ id }) => id),
    getLayer: (id: string) => {
      const layer = layers.find(candidate => candidate.id === id);
      return layer && { id, metadata: metadataOf(layer) };
    },
    queryRenderedFeatures: vi.fn((_point: unknown, options?: { layers?: string[] }) =>
      properties
        ? layers
            .filter(({ id }) => options?.layers?.includes(id) ?? true)
            .map(layer => ({
              geometry: { type: "Polygon", coordinates: [] },
              properties,
              state: {},
              layer: { id: layer.id, metadata: metadataOf(layer) },
            }))
        : []),
    openPopup: vi.fn(),
  };
  return map as typeof map & MapkaMap;
}

const pointer = (target: HTMLElement = canvas) =>
  ({
    point: { x: 1, y: 1 },
    lngLat: { lng: 10, lat: 20, toArray: () => [10, 20] },
    originalEvent: { target },
  }) as unknown as MapMouseEvent;

const hover = (content: MapkaLayerPopupOptions["content"]): MapkaLayerPopupOptions => ({
  trigger: "hover",
  content,
});

const price = hover({
  title: ["get", "name"],
  description: ["concat", ["number-format", ["get", "price"], { locale: "en-US" }], " PLN"],
});

const textOf = (map: MapkaMap) => map.hoverPopup?.container.textContent;

describe("updateHoverPopup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows what the layer's expressions make of the feature under the pointer, at the pointer", () => {
    const map = createMap([{ id: "prices", popup: price }], { name: "Sopot", price: 19384 });

    updateHoverPopup(map, pointer());

    expect(textOf(map)).toBe("Sopot19,384 PLN");
    expect(map.hoverPopup?.popup.setLngLat).toHaveBeenLastCalledWith({
      lng: 10,
      lat: 20,
      toArray: expect.any(Function) as unknown,
    });
  });

  it("evaluates rows, and takes a value that is no expression as it is", () => {
    const popup = hover({
      rows: [
        { name: "Price", value: ["get", "price"] },
        { name: ["concat", "In ", ["get", "name"]], value: "yes" },
      ],
    });
    const map = createMap([{ id: "prices", popup }], { name: "Sopot", price: 7 });

    updateHoverPopup(map, pointer());

    expect(textOf(map)).toBe("Price7In Sopotyes");
  });

  it("follows the pointer with one popup, whatever features it passes", () => {
    const map = createMap([{ id: "prices", popup: price }], { name: "Sopot", price: 1 });

    updateHoverPopup(map, pointer());
    map.queryRenderedFeatures.mockReturnValue([
      {
        geometry: { type: "Polygon", coordinates: [] },
        properties: { name: "Gdynia", price: 2 },
        state: {},
        layer: { id: "prices", metadata: metadataOf({ id: "prices", popup: price }) },
      },
    ]);
    updateHoverPopup(map, pointer());

    expect(Popup).toHaveBeenCalledOnce();
    expect(textOf(map)).toBe("Gdynia2 PLN");
  });

  it("closes once the pointer is off the features", () => {
    const map = createMap([{ id: "prices", popup: price }], { name: "Sopot", price: 1 });
    updateHoverPopup(map, pointer());
    const popup = map.hoverPopup?.popup;

    map.queryRenderedFeatures.mockReturnValue([]);
    updateHoverPopup(map, pointer());

    expect(popup?.remove).toHaveBeenCalledOnce();
    expect(map.hoverPopup).toBeNull();
  });

  it("closes over a marker, which has a popup of its own", () => {
    const map = createMap([{ id: "prices", popup: price }], { name: "Sopot", price: 1 });
    updateHoverPopup(map, pointer());

    updateHoverPopup(map, pointer(document.createElement("div")));

    expect(map.hoverPopup).toBeNull();
  });

  it("shows the topmost of the features drawn at the pointer", () => {
    const layers = [
      { id: "top", popup: hover({ title: "Top" }) },
      { id: "bottom", popup: hover({ title: "Bottom" }) },
    ];
    const map = createMap(layers, {});

    updateHoverPopup(map, pointer());

    expect(textOf(map)).toBe("Top");
  });

  it("asks only for the features of layers with a hover popup, and opens none without such a layer", () => {
    const click: TestLayer = { id: "click", popup: { content: { title: "Click" } } };
    const generic: TestLayer = { id: "generic", popup: true };
    const plain: TestLayer = { id: "plain" };
    const map = createMap([click, generic, plain, { id: "prices", popup: price }], {});
    const withoutHover = createMap([click, generic, plain], {});

    updateHoverPopup(map, pointer());
    updateHoverPopup(withoutHover, pointer());

    expect(map.queryRenderedFeatures).toHaveBeenCalledWith(expect.anything(), {
      layers: ["prices"],
    });
    expect(withoutHover.hoverPopup).toBeNull();
  });

  it("opens nothing for a feature its content says nothing of", () => {
    const map = createMap([{ id: "prices", popup: hover({ title: ["get", "name"] }) }], {});

    updateHoverPopup(map, pointer());

    expect(map.hoverPopup).toBeNull();
  });

  it("warns of a broken expression once, however far the pointer goes", () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue();
    const broken = ["get"] as unknown as string;
    const popup = hover({ title: "Sopot", description: broken });
    const map = createMap([{ id: "prices", popup }], {});

    updateHoverPopup(map, pointer());
    updateHoverPopup(map, pointer());

    expect(textOf(map)).toBe("Sopot");
    expect(warn).toHaveBeenCalledOnce();
  });

  it("evaluates the geometry type as paint expressions do, and the feature's state", () => {
    const popup = hover({ title: ["geometry-type"], description: ["feature-state", "note"] });
    const map = createMap([{ id: "prices", popup }], {});
    map.queryRenderedFeatures.mockReturnValue([
      {
        geometry: { type: "MultiPolygon", coordinates: [] },
        properties: {},
        state: { note: "Selected" },
        layer: { id: "prices", metadata: metadataOf({ id: "prices", popup }) },
      },
    ]);

    updateHoverPopup(map, pointer());

    expect(textOf(map)).toBe("PolygonSelected");
  });

  it("stays on its feature while the map moves", () => {
    const map = createMap([{ id: "prices", popup: price }], { name: "Sopot", price: 1 });
    updateHoverPopup(map, pointer());

    map.isMoving.mockReturnValue(true);
    map.queryRenderedFeatures.mockReturnValue([]);
    updateHoverPopup(map, pointer());

    expect(textOf(map)).toBe("Sopot1 PLN");
  });
});

describe("closeHoverPopup", () => {
  it("does nothing without an open popup", () => {
    const map = createMap([], null);

    expect(() => {
      closeHoverPopup(map);
    }).not.toThrow();
  });
});

describe("openClickPopups", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("opens the popup a layer describes, on click unless it says otherwise", () => {
    const popup = {
      id: ["get", "code"],
      content: { title: ["get", "name"] },
    } as MapkaLayerPopupOptions;
    const map = createMap([{ id: "prices", popup }], { code: 7, name: "Sopot" });

    openClickPopups(map, pointer());

    expect(map.openPopup).toHaveBeenCalledWith([
      { id: "7", lngLat: [10, 20], content: { title: "Sopot" } },
    ]);
  });

  it("lists the properties of a layer that only turns its popup on", () => {
    const map = createMap([{ id: "prices", popup: true }], { id: "a", name: "Sopot" });

    openClickPopups(map, pointer());

    expect(map.openPopup).toHaveBeenCalledWith([
      expect.objectContaining({
        content: {
          title: "prices",
          rows: [
            { name: "id", value: "a" },
            { name: "name", value: "Sopot" },
          ],
        },
      }),
    ]);
  });

  it("opens nothing for a feature its content says nothing of", () => {
    const popup: MapkaLayerPopupOptions = { content: { title: ["get", "name"] } };
    const map = createMap([{ id: "prices", popup }], {});

    openClickPopups(map, pointer());

    expect(map.openPopup).not.toHaveBeenCalled();
  });

  it("leaves a hover popup to the pointer", () => {
    const map = createMap([{ id: "prices", popup: price }], { name: "Sopot", price: 1 });

    openClickPopups(map, pointer());

    expect(map.openPopup).not.toHaveBeenCalled();
  });
});
