import { Popup } from "maplibre-gl";
import { render } from "preact";
import type { LngLat } from "maplibre-gl";
import { PopupContent } from "../components/PopupContent.js";
import type { MapkaMap } from "../map.js";
import type { MapkaPopupContent } from "../types/popup.js";

// Not in `map.popups`, so `maxPopups` and grouping ignore it
export interface MapkaHoverPopup {
  container: HTMLElement;
  popup: Popup;
}

function createHoverPopup(): MapkaHoverPopup {
  const container = document.createElement("div");
  const popup = new Popup({
    className: "mapka-popup-hover",
    closeButton: false,
    closeOnClick: false,
    focusAfterOpen: false,
  }).setDOMContent(container);

  return { container, popup };
}

export function showHoverPopup(map: MapkaMap, lngLat: LngLat, content: MapkaPopupContent) {
  const open = map.hoverPopup;
  const { container, popup } = open ?? createHoverPopup();

  // Rendered before placing: its size decides the anchor
  render(<PopupContent {...content} />, container);
  popup.setLngLat(lngLat);

  if (!open) {
    popup.addTo(map);
    map.hoverPopup = { container, popup };
  }
}

export function closeHoverPopup(map: MapkaMap) {
  if (!map.hoverPopup) {
    return;
  }
  const { container, popup } = map.hoverPopup;
  popup.remove();
  render(null, container);
  map.hoverPopup = null;
}
