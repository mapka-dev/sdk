import "@mapka/maplibre-gl-sdk/styles.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { setWorkerUrl, Map, MapStyle } from "@mapka/maplibre-gl-sdk";

setWorkerUrl(workerUrl);

const map = new Map({
  apiKey: import.meta.env.VITE_MAPKA_PUBLIC_API_KEY as string,
  container: "map",
  style: MapStyle.MaputnikOSMLiberty,
  center: [16, 51],
  zoom: 10,
});

map.on("load", () => {
  map.addSource("points", {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: {
            name: "Wrocław",
            description: "Capital of Lower Silesia",
          },
          geometry: {
            type: "Point",
            coordinates: [17.0385, 51.1079],
          },
        },
        {
          type: "Feature",
          properties: {
            name: "Opole",
            description: "City on the Oder River",
          },
          geometry: {
            type: "Point",
            coordinates: [17.9213, 50.6751],
          },
        },
        {
          type: "Feature",
          properties: {
            name: "Opole 2",
            description: "City on the Oder River 2",
          },
          geometry: {
            type: "Point",
            coordinates: [17.9213, 50.6751],
          },
        },
        {
          type: "Feature",
          properties: {
            name: "Opole 3",
            description: "City on the Oder River 3",
          },
          geometry: {
            type: "Point",
            coordinates: [17.9213, 50.6751],
          },
        },
        {
          type: "Feature",
          properties: {
            name: "Legnica",
            description: "Historic copper mining town",
          },
          geometry: {
            type: "Point",
            coordinates: [16.1619, 51.207],
          },
        },
      ],
    },
  });

  map.addLayer({
    id: "points-layer",
    type: "circle",
    source: "points",
    paint: {
      "circle-radius": 8,
      "circle-color": "#007cbf",
      "circle-stroke-width": 2,
      "circle-stroke-color": "#ffffff",
    },
    metadata: {
      mapka: {
        popup: true,
      },
    },
  });

  map.addLayer({
    id: "points-hover-layer",
    type: "circle",
    source: "points",
    paint: {
      "circle-radius": 24,
      "circle-color": "#007cbf",
      "circle-opacity": 0.15,
    },
    metadata: {
      mapka: {
        popup: {
          trigger: "hover",
          content: {
            title: ["get", "name"],
            description: ["get", "description"],
          },
        },
      },
    },
  });
});
