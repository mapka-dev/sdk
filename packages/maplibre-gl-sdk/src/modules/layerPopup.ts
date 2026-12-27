import { evaluate } from "./expression.js";
import { closeHoverPopup, showHoverPopup } from "./hoverPopup.js";
import { closeOnMapClickPopups, getPopupId } from "./popup.js";
import type { MapMouseEvent, MapGeoJSONFeature, LngLat, StyleSpecification } from "maplibre-gl";
import type { MapkaMap } from "../map.js";
import type {
  MapkaLayerPopupContent,
  MapkaLayerPopupOptions,
  MapkaPopupContent,
  MapkaPopupOptions,
} from "../types/popup.js";

type LayerPopup = MapkaLayerPopupOptions | boolean | undefined;

const layerPopup = (metadata: unknown) => (metadata as { mapka?: { popup?: LayerPopup } } | undefined)?.mapka?.popup;

/** MapLibre's style diff ignores the metadata of the layers it keeps */
export function updateLayerMetadata(map: MapkaMap, { layers }: StyleSpecification) {
  for (const { id, metadata } of layers) {
    const layer = map.getLayer(id);
    if (layer) {
      layer.metadata = metadata;
    }
  }
}

function genericPropertiesToPopup(feature: MapGeoJSONFeature, lngLat: LngLat): MapkaPopupOptions {
  const { id, properties, layer } = feature;

  return {
    id: (id ?? properties.id ?? getPopupId(layer)) as string,
    lngLat: lngLat.toArray(),
    content: {
      title: layer.id,
      rows: Object.entries<unknown>(properties).map(([key, value]) => ({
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
): MapkaPopupContent | null {
  const text = (value: unknown) => {
    const evaluated = evaluate(value, feature, zoom) as string | number | boolean | null | undefined;
    return evaluated == null ? undefined : String(evaluated);
  };

  const content = {
    title: text(title),
    description: text(description),
    rows: rows?.map(({ name, value }) => ({
      name: text(name) ?? "",
      value: evaluate(value, feature, zoom),
    })),
  };
  return content.title || content.description || content.rows?.length ? content : null;
}

export function openClickPopups(map: MapkaMap, { lngLat, point }: MapMouseEvent) {
  closeOnMapClickPopups(map);

  const zoom = map.getZoom();
  const popups: MapkaPopupOptions[] = [];

  for (const feature of map.queryRenderedFeatures(point)) {
    const popup = layerPopup(map.getLayer(feature.layer.id)?.metadata);
    if (popup === true) {
      popups.push(genericPropertiesToPopup(feature, lngLat));
    }
    else if (popup && popup.trigger !== "hover") {
      const id = evaluate(popup.id, feature, zoom) as string | number | null | undefined;
      const content = popupContent(popup.content, feature, zoom);
      if (content) {
        popups.push({
          id: id == null ? getPopupId({}) : String(id),
          lngLat: lngLat.toArray(),
          content,
        });
      }
    }
  }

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
  const feature = map.queryRenderedFeatures(point, { layers: [...contents.keys()] }).at(0);
  const configured = feature && contents.get(feature.layer.id);
  const content = configured && popupContent(configured, feature, map.getZoom());

  if (content) {
    showHoverPopup(map, lngLat, content);
  }
  else {
    closeHoverPopup(map);
  }
}
