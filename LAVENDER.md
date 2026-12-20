# Airina · Lavender Hour

This archive contains the changes for the existing rosequartz-studio project. It leaves the approved VRMs, their checksums, the audio pipeline and the dependency lockfile untouched. To try the scene without a checkout, open Airina-Lavender-Hour.html in Chrome with WebGL 2 enabled.

## Apply in a local working copy

Start with the version of rosequartz-studio that includes the Happy eyelids, seated posture and the fix for continuing speech between behaviors. Extract the included src and tools paths into that project, reviewing any local differences before replacing existing files. Use the project's usual npm install and npm run setup if it is a fresh checkout. npm run dev opens the Playground. npm run build:offline emits the original project's offline filename.

## Controls

Live opens at the desk. Room gives an overview, Close frames the face and 9:16 previews a vertical stream. Drag to orbit, right-drag to pan, scroll or pinch to zoom. Click a preset again to reset the camera. The Lavender Hour switch returns to the original stage. Click 3D room to return. The desk pose is designed for the three included outfits. A standing-only animation exits the room. CPU fallback and local third-party VRMs use the regular stage.

## Scene

src/room/lavender.json contains the ready-to-render indexed meshes, lighting and eleven compressed texture maps. No asset request or separate lighting build is needed to run the room. The window view is an illustrated dusk skyline on a distant curved mesh. Indoor props have real depth, including the curtains, knitted throw, bedding, microphone, computer, desk, chair, cup, plants, shelves and lamp. The camera hides near walls and the monitor at blocking angles. The room's baked lighting is fixed. The lighting controls adjust the avatar. src/room/desk.ts blends low wrist positions into a supported desk pose. Unusual imported poses can still intersect furniture.

## Optional rebuild of the mesh and light data

The authoring scripts run independently of the web app. The included WebPs are the bake inputs. The optional textures.mjs regenerates every procedural tile except the illustrated dusk.webp and requires ImageMagick convert. The bake was run on Linux with Node 24, the project dependencies including meshoptimizer 1.1.1, g++ with OpenMP and Embree 4. The C++ helper uses the Embree 4 single-ray C ABI.

```sh
cd tools/room
g++ -std=c++17 -O3 -fopenmp light.cpp -l:libembree4.so.4 -o light
SAMPLES=92 node build.mjs
```

The script writes raw, lit and light locally. Only the regenerated src/room/lavender.json is needed at runtime. Edits to baked object transforms should be made before lighting in kit.mjs. The camera, decorative lamp halos and contact shadows live in src/room/Lavender.ts.
