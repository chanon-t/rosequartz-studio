# Project animation files (VRMA)

Put permanent `.vrma` files here to ship them with the project. They are committed to Git
and appear automatically in the Animation Lab (no code changes).

Optional metadata goes in a sidecar file with the same name:

```
src/assets/animations/
  greeting-wave.vrma
  greeting-wave.json   ← optional
```

```json
{
  "id": "gesture.greeting-wave",
  "name": "Greeting wave",
  "description": "Right-hand wave, authored in …",
  "category": "Gesture",
  "loop": false,
  "speed": 1,
  "tags": ["greeting"],
  "status": "ready",
  "fade": 0.25
}
```

Only add animations you have the rights to redistribute. See docs/animation.md.
