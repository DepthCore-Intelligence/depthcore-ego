# DepthCore Ego

[Open the interactive 3D replay](https://depthcore-intelligence.github.io/depthcore-ego/demo-realcap/)

[![Two reconstructed hands at a workstation and the synchronized headset view](demo-realcap/assets/share.jpg)](https://depthcore-intelligence.github.io/depthcore-ego/demo-realcap/)

Explore 92.6 seconds of a real stereo headset recording. Follow the hands, hold a fixed viewpoint, or zoom out to see the headset trajectory. Select a highlight to jump to a specific interaction. The viewer opens in English. Use **ZH / EN** in the upper right to switch languages.

## Reading the replay

Stereo depth and camera tracking place the headset, hands and 921,926 scene points in a common coordinate system. The headset view shows the rectified left camera image with a 778-vertex MANO mesh per hand. Blue marks the left hand and orange marks the right.

This research demo combines model predictions, additional fisheye views and manual corrections. Pale meshes show poses inferred from nearby frames and scene cues. Positions during full occlusion are estimates. The 3D view draws hands through obstacles so their motion remains visible.

## Controls

- Drag to orbit, right-drag to pan, and scroll or pinch to zoom.
- Press Space to play or pause. Use the left and right arrows to step through the 2,778 frames.
- Press R to restore the follow view.
- Select **Full** or **Lite** above the headset view to switch video quality at the same frame.

## Progressive loading

A still preview appears first. The interactive scene starts with nearby points, the camera track and a complete pair of hand meshes. The scene then fills in up to the full 921,926 points. Two-second segments keep hand and depth data synchronized during playback and seeking. The browser can cache previously viewed segments.

**Full** uses the original 768 × 576 replay video. **Lite** uses a 512 × 384 copy for slower connections. Both use identical frame timestamps, hand meshes, camera poses and depth data. To set the initial video quality, open the [full recording](https://depthcore-intelligence.github.io/depthcore-ego/demo-realcap/?quality=source) or [lightweight recording](https://depthcore-intelligence.github.io/depthcore-ego/demo-realcap/?quality=compact).

## Updating the player

Edit the layout in `src/viewer.template.html` and the styles or scripts in `demo-realcap/viewer.css` and `demo-realcap/viewer.js`. Run `node src/build.mjs` from the repository root to refresh `demo-realcap/index.html`. The generated document embeds the initial preview and player code to avoid additional round trips before the viewer opens. The build uses only Node.js built-ins.

## Running locally

Serve the repository with `python3 -m http.server 8000 --bind 127.0.0.1` and open [the demo](http://127.0.0.1:8000/demo-realcap/). Use a browser with WebGL 2, H.264 video and DecompressionStream. The lightweight video uses byte ranges when supported and falls back to native MP4 playback.

The static site is published from the root of the main branch with GitHub Pages. All runtime assets are served from this repository. Geist and Geist Mono are distributed under the SIL Open Font License. License texts are included in [assets](demo-realcap/assets/).
