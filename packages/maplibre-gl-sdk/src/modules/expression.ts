import { createExpression, isExpression } from "@maplibre/maplibre-gl-style-spec";
import type { Feature, StyleExpression } from "@maplibre/maplibre-gl-style-spec";
import type { MapGeoJSONFeature } from "maplibre-gl";

// A broken expression warns once, not on every mousemove
const parsed = new WeakMap<object, StyleExpression | null>();

function parse(expression: object) {
  if (!parsed.has(expression)) {
    const { result, value } = createExpression(expression, "metadata.mapka.popup");
    if (result === "error") {
      console.warn("Invalid popup expression", expression, value);
      parsed.set(expression, null);
    }
    else {
      parsed.set(expression, result === "success" ? value : null);
    }
  }
  return parsed.get(expression);
}

export function evaluate(value: unknown, feature: MapGeoJSONFeature, zoom: number): unknown {
  if (!Array.isArray(value) || !isExpression(value)) {
    return value;
  }
  const { id, properties, geometry, state } = feature;
  const type = geometry.type.replace("Multi", "");
  return parse(value)?.evaluate({ zoom }, { id, properties, type } as Feature, state);
}
