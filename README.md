# Motion Mac

A React laptop reveal with an opening lid, a zoom into the display, and a delayed chassis fade. Choose the CSS component for a lightweight reveal or use Three.js to project live React content onto a moving 3D display.

## Install

Use React 18.2 or 19 with the matching React DOM version. In an existing React app, run `npm install motion-mac motion`. For the 3D component, also run `npm install three@^0.187.0` and host a prepared GLB. The package exports ES modules and TypeScript declarations.

## Develop locally

```sh
npm ci
npm run dev
npm run check
npm test
npm run build:demo
```

The development server loads the 3D reveal on the main page. It switches to the interactive CSS example if the model is unavailable. Use `/?view=css` to open the CSS example directly.

### GitHub Pages

The Pages workflow builds the demo on pushes to `main` or `master` and can also run manually. In the GitHub repository settings, set Pages to use GitHub Actions. The prepared M5 model is included in `public/local-assets` so the deployed demo has a model. The optional PROLED comparison requires its model to be hosted separately or added to the public assets.

For a local production build under a repository path, run `npm run build:demo -- --base=/repository-name/`.

### Local 3D model

The demo includes a prepared M5 model. To prepare a replacement from the downloaded 14-inch M5 GLB with Blender:

```sh
mkdir -p public/local-assets
blender -b --python-exit-code 1 --python scripts/prepare-m5-model.py -- \
  /path/to/macbook_pro_14_inch_M5.glb public/local-assets/MacbookProM5.glb
```

Run `npm run dev` and open the server root. Use `VITE_LAPTOP_MODEL_URL` to point the demo to a prepared asset hosted elsewhere. The development route `/gpu.html` also opens the main demo.

Open **Settings** to move the key light, enable the interactive display, or choose **Display**, **Keyboard**, or **Front groove** as the final zoom target. Use `/?view=model&screen=react` to try the interactive display with the demo controls hidden. Use `/?model=proled` to compare the previous model if its GLB is present in `local-assets/`.

### Edit the scroll timeline

The demo reads [demo/m5-timeline.json](demo/m5-timeline.json). Each `at` value is a fraction of the scroll range, so `0.5` is halfway. The demo stays closed for a full turn, opens the lid, then zooms until the display fills the viewport.

```json
[
  { "at": 0, "lid": "closed", "rotation": [0, 0, 0] },
  { "at": 0.38, "rotation": [0, 360, 0] },
  { "at": 0.45 },
  { "at": 0.68, "lid": "open" },
  { "at": 0.72 },
  { "at": 0.97, "zoom": 1, "fitScreen": true },
  { "at": 1 }
]
```

Start at 0, end at 1, and put each step in increasing order. Omitted fields inherit the previous step. Rotation and numeric lid angles are in degrees. Set `easing` to `"linear"` on a step for a constant rate into that step. Import `parseModelTimeline` from `motion-mac/3d` to validate JSON, then pass the result as the component's `timeline` prop.

`fitScreen` controls the push into the model's display. The live section follows the lid while the camera moves, and grows as the camera approaches. Once the model fades, the same DOM nodes continue in page flow at the viewport edges. The prepared M5 asset includes the default `ScreenAnchor` node. For another model, place an anchor under its lid at the active display center with +Y up and +Z facing out, and set its local X and Y scale to the active display width and height. Use `screenName` for a different node name or `screenFit={false}` to keep a different zoom target.

The default preview uses the original asset and reflective materials. It lowers canvas resolution during scroll, restores a sharp frame after scrolling settles, and leaves that frame in place while idle. Add `?resolution=full` to keep the sharper resolution during scroll.

Add `?shading=soft` for a soft highlight, `?shading=baked` for unlit materials, or `?shading=light` for diffuse lighting. Add `?renderer=webgl` to force the WebGL 2 backend. With `?profile=1`, the stage exposes `data-draws` and `data-pixels` for testing.

## Use the 3D component in a React app

Install the package and its optional `three` peer to use the 3D entry point.

```tsx
import { ModelLaptopScroll } from "motion-mac/3d";
import "motion-mac/3d/styles.css";

export function ProductReveal() {
  return (
    <ModelLaptopScroll
      modelSrc="/models/laptop.glb"
      lidName="Lid"
      lightPosition={[-1, 2, 2]}
      zoomTarget={[0, 0.102, 0.012]}
    >
      <section aria-labelledby="preview-title">
        <h2 id="preview-title">Product preview</h2>
        <ProductPreview />
      </section>
    </ModelLaptopScroll>
  );
}
```

Use a Y-up GLB with the front facing +Z and a named lid node whose origin is on the hinge. Its exported rotation is the open pose. `closedAngle` sets the lid's closed rotation about its local X axis in degrees. `zoomOffset` sets the camera's position relative to `zoomTarget` at the end of the reveal. Zoom coordinates use the scene after scaling the laptop to 0.3557 units wide. Light and camera settings can change without reloading the model. The transparent canvas inherits the surrounding page's visual treatment. Set `--mm-model-scroll-height` through a custom class to tune the scroll length, and use `onStatusChange` to display your own loading or error state. The calling app hosts the GLB. The demo model lives in the repository and is excluded from the npm package.

Pass a page section as `children`. The section uses a viewport-sized layout and scales to fit the display while projected. The iframe stays mounted through the animation and the switch to normal page layout. In page flow, the section uses its own responsive styles and taller content scrolls with the page.

Keep the same child and key across view changes. Use `screenEnabled={false}` to hide the display while keeping its React state and iframe session. The component does not pause media, so audio may continue while hidden. Browser and player playback policies still apply. If the model fails to load, the children still appear as an ordinary page section.

The `screen` prop is also supported for callers that already use it. With either API, the model's original screen material shows through transparent areas, and projected content is excluded from keyboard navigation while hidden. Set `--mm-model-screen-clip` to a CSS clip path to preserve a notch or custom display outline while the content is projected onto the model.

## Use the CSS component in a React app

Import the stylesheet once in your app.

```tsx
import { LaptopScroll } from "motion-mac";
import "motion-mac/styles.css";

export function ProductReveal() {
  return (
    <LaptopScroll
      title="Meet our workspace"
      screen={<ProductPreview />}
      controlStrip={<PreviewControls />}
    />
  );
}
```

The display accepts live React content through `screen`. For an image, use `src` and `imageAlt`. The `controlStrip` is optional and fades with the chassis. Put essential controls on the display too so they remain available after the zoom and with reduced motion enabled.

The component uses the page scroll and a sticky viewport. Keep it outside ancestors that trap scrolling with `overflow: hidden` or `overflow: auto`. When the system requests reduced motion, the display appears open and steady.

Pass a `className` to set `--mm-glow` and `--mm-scroll-height` on an instance. The default scroll section is `280svh`.
