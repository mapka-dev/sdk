import * as maplibregl from "maplibre-gl";
import { resolveLayerIcon } from "./modules/icons.js";
import { exportMap } from "./modules/export.js";
import { closePopupsByIds, reconciliatePopups, closePopups } from "./modules/popup.js";
import {
  addMarkers,
  addStyleDiffMarkers,
  addStyleMarkers,
  removeMarkers,
  updateMarkers,
} from "./modules/markers.js";
import type {
  Marker,
  Popup,
  RequestTransformFunction,
  MapOptions,
  TransformStyleFunction,
  StyleSwapOptions,
  StyleOptions,
  StyleSpecification,
} from "maplibre-gl";
import type { MapkaMarkerOptions } from "./types/marker.js";
import type { MapkaExportOptions } from "./types/export.js";
import type { MapkaPopupOptions, MapkaPopupOptionsResolved } from "./types/popup.js";
import type { MapkaAddLayerObject } from "./types/layer.js";
import { closeHoverPopup } from "./modules/hoverPopup.js";
import { openClickPopups, updateHoverPopup, updateLayerMetadata } from "./modules/layerPopup.js";
import type { MapkaHoverPopup } from "./modules/hoverPopup.js";

export interface MapkaMapOptions extends MapOptions {
  maxPopups?: number;
  scrollPopups?: boolean;

  apiKey: string;
  env?: "dev" | "prod" | "local";
}

const noopTransformRequest: RequestTransformFunction = (url) => {
  return {
    url,
  };
};

const createTransformRequest =
  (apiKey: string, transformRequest?: RequestTransformFunction | null): RequestTransformFunction =>
    // oxlint-disable-next-line typescript/promise-function-async -- MapLibre takes a plain value too; a promise would delay every request
    (url) => {
      if (url.includes("mapka.dev") || url.includes("mapka.localhost")) {
        return {
          url,
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
        };
      }
      return transformRequest ? transformRequest(url) : noopTransformRequest(url);
    };

const noopTransformStyle: TransformStyleFunction = (_, next) => {
  return next;
};

export type MapMapkaPopup = {
  ids: string[];
  options: MapkaPopupOptionsResolved[];
  container: HTMLElement;
  popup: Popup;
};

export type MapMapkaMarker = {
  id: string;
  options: MapkaMarkerOptions;
  marker: Marker;
};

interface Logger {
  log: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
}

export class MapkaMap extends maplibregl.Map {
  public static env = "prod";

  public logger: Logger = console;
  public markers: MapMapkaMarker[] = [];

  public maxPopups = 1;
  public scrollPopups = true;
  public popups: MapMapkaPopup[] = [];
  public hoverPopup: MapkaHoverPopup | null = null;

  public constructor({
    transformRequest,
    apiKey,
    maxPopups = 1,
    scrollPopups = true,
    ...options
  }: MapkaMapOptions) {
    super({
      ...options,
      transformRequest: createTransformRequest(apiKey, transformRequest),
    });

    this.maxPopups = maxPopups;
    this.scrollPopups = scrollPopups;

    super.setMissingStyleImageResolver(async id => resolveLayerIcon(this, id));

    super.on("click", (event: maplibregl.MapMouseEvent) => {
      openClickPopups(this, event);
    });

    super.on("mousemove", (event: maplibregl.MapMouseEvent) => {
      updateHoverPopup(this, event);
    });

    super.on("mouseout", () => {
      closeHoverPopup(this);
    });

    super.on("zoomend", () => {
      reconciliatePopups(this);
    });

    super.on("style.load", () => {
      addStyleMarkers(this);
    });
  }

  public setStyle(
    style: string | StyleSpecification,
    options: StyleSwapOptions & StyleOptions = {},
  ) {
    const { transformStyle = noopTransformStyle, ...rest } = options;

    closeHoverPopup(this);

    super.setStyle(style, {
      ...rest,
      transformStyle: (prev, next) => {
        addStyleDiffMarkers(this, next);
        const transformed = transformStyle(prev, next);
        updateLayerMetadata(this, transformed);
        return transformed;
      },
    });

    return this;
  }

  public addMarkers(markers: MapkaMarkerOptions[]) {
    addMarkers(this, markers);
  }

  public updateMarkers(markers: MapkaMarkerOptions[]) {
    updateMarkers(this, markers);
  }

  public removeMarkers() {
    removeMarkers(this);
  }

  public openPopup(popup: MapkaPopupOptions | MapkaPopupOptions[]) {
    return reconciliatePopups(this, Array.isArray(popup) ? popup : [popup]);
  }

  public closePopup(id: string | string[]) {
    closePopupsByIds(this, Array.isArray(id) ? id : [id]);
  }

  public updatePopup(popup: MapkaPopupOptions) {
    return reconciliatePopups(this, Array.isArray(popup) ? popup : [popup]);
  }

  public getPopups() {
    return this.popups;
  }

  public removePopups() {
    closePopups(this);
    closeHoverPopup(this);
  }

  public async export(options?: MapkaExportOptions) {
    return exportMap(this, options);
  }

  public addLayer(layer: MapkaAddLayerObject, beforeId?: string): this {
    super.addLayer(layer, beforeId);
    return this;
  }
}
