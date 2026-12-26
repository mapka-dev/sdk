import { get } from "es-toolkit/compat";
import { evaluate } from "./expression.js";
import { closeHoverPopup, showHoverPopup } from "./hoverPopup.js";
import { closeOnMapClickPopups, getPopupId } from "./popup.js";
import type { MapMouseEvent, MapGeoJSONFeature, LngLat } from "maplibre-gl";
import type { MapkaMap } from "../map.js";
import type {
  MapkaLayerPopupContent,
  MapkaLayerPopupOptions,
  MapkaPopupContent,
  MapkaPopupOptions,
} from "../types/popup.js";

type LayerPopup = MapkaLayerPopupOptions | boolean | undefined;

const layerPopup = (metadata: unknown) => get(metadata, "mapka.popup") as LayerPopup;

function genericPropertiesToPopup(feature: MapGeoJSONFeature, lngLat: LngLat): MapkaPopupOptions {
  const { id, properties, layer } = feature;

  return {
    id: id ?? properties.id ?? getPopupId(layer),
    lngLat: lngLat.toArray(),
    content: {
      title: layer.id,
      rows: Object.entries(properties).map(([key, value]) => ({
        name: key,
        value: value,
      })),
    },
  };
}

function popupContent(
  { title, description, rows }: MapkaLayerPopupContent,
  feature: MapGeoJSONFeature,
  zoom: number,
): MapkaPopupContent {
  const text = (value: unknown) => {
    const evaluated = evaluate(value, feature, zoom);
    return evaluated == null ? undefined : String(evaluated);
  };

  return {
    title: text(title),
    description: text(description),
    rows: rows?.map(({ name, value }) => ({
      name: text(name) ?? "",
      value: evaluate(value, feature, zoom),
    })),
  };
}

export function openClickPopups(map: MapkaMap, { lngLat, point }: MapMouseEvent) {
  closeOnMapClickPopups(map);

  const zoom = map.getZoom();
  const popups = map.queryRenderedFeatures(point).flatMap((feature): MapkaPopupOptions[] => {
    const popup = layerPopup(feature.layer.metadata);
    if (!popup) {
      return [];
    }
    if (popup === true) {
      return [genericPropertiesToPopup(feature, lngLat)];
    }
    if (popup.trigger === "hover") {
      return [];
    }
    const id = evaluate(popup.id, feature, zoom);
    return [
      {
        id: id == null ? getPopupId({}) : String(id),
        lngLat: lngLat.toArray(),
        content: popupContent(popup.content, feature, zoom),
      },
    ];
  });

  if (popups.length > 0) {
    map.openPopup(popups);
  }
}

function hoverContents(map: MapkaMap): Map<string, MapkaLayerPopupContent> {
  const contents = new Map<string, MapkaLayerPopupContent>();
  for (const id of map.getLayersOrder()) {
    const popup = layerPopup(map.getLayer(id)?.metadata);
    if (typeof popup === "object" && popup.trigger === "hover") {
      contents.set(id, popup.content);
    }
  }
  return contents;
}

export function updateHoverPopup(map: MapkaMap, { lngLat, point, originalEvent }: MapMouseEvent) {
  if (map.isMoving()) {
    return;
  }

  const overMarker = originalEvent.target !== map.getCanvas();
  if (overMarker) {
    closeHoverPopup(map);
    return;
  }

  const contents = hoverContents(map);
  const [feature] = map.queryRenderedFeatures(point, { layers: [...contents.keys()] });
  const content = feature && contents.get(feature.layer.id);

  if (content) {
    showHoverPopup(map, lngLat, popupContent(content, feature, map.getZoom()));
  } else {
    closeHoverPopup(map);
  }
}
