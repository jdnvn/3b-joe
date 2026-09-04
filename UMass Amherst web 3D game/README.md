ZooMass 3D — a browser-based first-person 3D game rendered over the real world, built with Three.js. Served at the `/zoomass` route.

The [ZooMass 3D](<ZooMass 3D/README.md>) step renders Google Photorealistic 3D Tiles (the Google Earth mesh) streamed through the [Tile proxy](<Tile proxy/README.md>) step, which holds the Google Maps API key server-side via a connector. A campus picker (or `?campus=` URL param, including raw `lat,lon`) selects which school to explore — UMass Amherst by default. Landmark names come from OpenStreetMap. If the tile service is unavailable, the game falls back to a stylized world extruded from OSM footprints.

Controls: WASD + mouse (pointer lock) on desktop; joystick, drag-look, Jump/Sprint buttons on mobile. Terrain-following physics walks the photogrammetry mesh, with step-height blocking against building walls.
