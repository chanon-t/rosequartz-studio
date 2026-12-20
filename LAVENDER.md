# Airina · Lavender Hour

Open **Playground** (`#/playground`) and choose the 3D room. The bundled room and the Studio's registry scene both use the `lavender-v1` renderer. The original room file and all three VRMs retain their approved checksums.

## Cameras and seating

**Room** shows the floating Broadcast Orb above the desk. Drag to orbit, right-drag to pan, and scroll or pinch to zoom. **Desk** and **Close** look towards Airina from directly behind the Orb. The housing disappears on that sightline and when passing through it.

The Orb is a visual prop. Its hover runs in the viewer's existing frame loop. Camera presets remain stable. Live Simulation, Live Studio and broadcast output lock the camera and hide the Orb, even on wide shots. Only orbitable views can show it.

The right hand rests on top of the left in Lavender Hour. `src/room/desk.ts` releases the desk support separately for each gesturing arm. The regular stage keeps its original lap pose. Imported clips can still intersect furniture.

## Scene data

The v1 file includes the original workstation. `src/room/Lavender.ts` skips its four mesh groups and unused textures during decoding. `src/room/BroadcastOrb.ts` builds the pearl shell, glass and illuminated trim in Three.js. The scene's existing materials, textures, dusk panorama and furniture remain in place.

The old screen light and equipment shadows are baked into surrounding surfaces. `src/room/orbLighting.json` holds compressed colour differences for the floor, desk, chair and cup, applied only to the exact packed mesh in the bundled v1 file. The room test verifies the source digest and byte ranges. No registry change or separate lighting build is needed to run the room.

## Optional lighting rebuild

The authoring scripts use the included WebPs. The bake uses Node 24, project dependencies, g++ with OpenMP and the Embree 4 single-ray C ABI on Linux.

```sh
cd tools/room
g++ -std=c++17 -O3 -fopenmp light.cpp -l:libembree4.so.4 -o light
SAMPLES=92 node build.mjs --orb-lighting
```

This command omits the four equipment groups from ray intersections and disables the screen emitter. It writes the lighting differences against the original vertex layout. The intermediates `raw`, `lit` and `light` stay local. Running without `--orb-lighting` rebuilds the legacy base file, changing its checksum. Reserve that for a separately versioned scene.
