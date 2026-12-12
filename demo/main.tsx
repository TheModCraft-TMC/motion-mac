import { lazy, Suspense, useState } from "react";
import { createRoot } from "react-dom/client";
import { ModelLaptopScroll, parseModelTimeline, type ModelLaptopStatus, type ModelPoint } from "../src/model-laptop.js";
import { ModelSettings, zoomViews, type ZoomView } from "./model-settings.js";
import timelineJson from "./m5-timeline.json" with { type: "json" };
import "../src/model-styles.css";
import "./styles.css";

const CssDemo = lazy(() => import("./css-demo.js"));
const params = new URLSearchParams(location.search);
const m5Model = `${import.meta.env.BASE_URL}local-assets/MacbookProM5.glb`;
const previousModel = `${import.meta.env.BASE_URL}local-assets/MacbookProProledXDR4K.glb`;
const timeline = parseModelTimeline(timelineJson);
const requestedShading = params.get("shading");
const shading = requestedShading === "soft" || requestedShading === "baked" || requestedShading === "light"
  ? requestedShading : "original";

function DemoScreen() {
  return (
    <div className="demo-player-frame">
      <iframe
          src="https://www.youtube.com/embed/D9syciL3Xsg?si=XyozQci7Hh8buujH"
          title="YouTube video player"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          className="demo-player"
      />
    </div>
  );
}

function Demo() {
    const modelSrc = import.meta.env.VITE_LAPTOP_MODEL_URL
        || (params.get("model") === "proled" ? previousModel : m5Model);
    const defaultLight: ModelPoint = shading === "soft" ? [-0.8, 1.4, 1] : [-1, 2, 2];
    const [lightPosition, setLightPosition] = useState<ModelPoint>(defaultLight);
    const [zoomView, setZoomView] = useState<ZoomView>("display");
  const [interactiveScreen, setInteractiveScreen] = useState(params.get("screen") === "react");
  const [screenLoaded, setScreenLoaded] = useState(interactiveScreen);
  function toggleScreen(enabled: boolean) {
    if (enabled) setScreenLoaded(true);
    setInteractiveScreen(enabled);
  }
  const [status, setStatus] = useState<ModelLaptopStatus>({ state: "loading" });
  const zoom = zoomViews[zoomView];

  return (
    <main>
      <Suspense fallback={<p className="demo-header" role="status">Loading the CSS preview…</p>}>
        {params.get("view") === "css" ? <CssDemo /> : (
          <>
            <ModelLaptopScroll
              modelSrc={modelSrc}
              className={modelSrc === m5Model ? "demo-m5" : undefined}
              timeline={timeline}
              screenEnabled={interactiveScreen}
              screenFit={zoomView === "display"}
              shading={shading}
              renderer={params.get("renderer") === "webgl" ? "webgl" : "auto"}
              resolution={params.get("resolution") === "full" ? "full" : "adaptive"}
              lightPosition={lightPosition}
              zoomTarget={zoom.target}
              zoomOffset={zoom.offset}
              profile={params.has("profile")}
              label="MacBook Pro scroll reveal"
              fallback={<CssDemo />}
              onStatusChange={setStatus}
            >
              {screenLoaded ? <DemoScreen /> : undefined}
            </ModelLaptopScroll>
            {status.state === "ready" && params.get("view") !== "model" && (
              <aside className="demo-model-tools" aria-label="Model controls">
                <ModelSettings
                  zoomView={zoomView}
                  lightPosition={lightPosition}
                  lightEnabled={shading !== "baked"}
                  interactiveScreen={interactiveScreen}
                  onInteractiveScreenChange={toggleScreen}
                  onZoomViewChange={setZoomView}
                  onLightPositionChange={setLightPosition}
                  onReset={() => {
                    setZoomView("display");
                    setLightPosition(defaultLight);
                    toggleScreen(params.get("screen") === "react");
                  }}
                />
              </aside>
            )}
          </>
        )}
      </Suspense>
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Demo />);
