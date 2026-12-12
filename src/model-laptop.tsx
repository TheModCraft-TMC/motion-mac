"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ModelShading, ModelView } from "./model-renderer.js";
import type { ModelKeyframe, ModelPoint } from "./model-timeline.js";

export type { ModelShading } from "./model-renderer.js";
export { parseModelTimeline, type ModelPoint, type ModelKeyframe } from "./model-timeline.js";

export type ModelLaptopStatus =
  | { state: "loading" }
  | { state: "ready"; backend: "WebGPU" | "WebGL 2" }
  | { state: "error"; message: string };

export interface ModelLaptopScrollProps {
  modelSrc: string;
  fallbackModelSrc?: string;
  /** The lid must pivot on its local X axis. */
  lidName?: string;
  /** Closed lid angle around the local X axis, in degrees. */
  closedAngle?: number;
  timeline?: readonly ModelKeyframe[];
  /** The screen anchor's +Z axis faces out. Its X and Y scale set the active area. */
  screenName?: string;
  screenFit?: boolean;
  /** Hide the live display without unmounting its content. */
  screenEnabled?: boolean;
  /** A page section that starts inside the display and continues in page flow. */
  children?: ReactNode;
  /** Live DOM content rendered on the model's display. */
  screen?: ReactNode;
  shading?: ModelShading;
  renderer?: "auto" | "webgl";
  resolution?: "adaptive" | "full";
  /** Key light position in scene space. Ignored with baked shading. */
  lightPosition?: ModelPoint;
  /** Camera aim at the end of the zoom, in normalized model coordinates. */
  zoomTarget?: ModelPoint;
  /** Camera position relative to the zoom target, in normalized model coordinates. */
  zoomOffset?: ModelPoint;
  label?: string;
  className?: string;
  fallback?: ReactNode;
  onStatusChange?: (status: ModelLaptopStatus) => void;
  profile?: boolean;
}

export function ModelLaptopScroll({
  modelSrc,
  fallbackModelSrc,
  lidName = "Lid",
  closedAngle = 90,
  timeline,
  screenName = "ScreenAnchor",
  screenFit,
  screenEnabled = true,
  children,
  screen,
  shading = "original",
  renderer = "auto",
  resolution = "adaptive",
  lightPosition,
  zoomTarget,
  zoomOffset,
  label = "3D laptop reveal",
  className,
  fallback,
  onStatusChange,
  profile = false,
}: ModelLaptopScrollProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<{ updateView: (view: ModelView) => void } | null>(null);
  const viewRef = useRef<ModelView>({});
  const [status, setStatus] = useState<ModelLaptopStatus>({ state: "loading" });
  const [enhanced, setEnhanced] = useState(false);
  const content = children ?? screen;
  const hasPageSection = children != null;
  const hasScreen = screenEnabled && content != null;
  const showStaticContent = hasScreen && hasPageSection && (!enhanced || status.state === "error");

  useEffect(() => {
    onStatusChange?.(status);
  }, [onStatusChange, status]);

  useEffect(() => {
    viewRef.current = { lightPosition, zoomTarget, zoomOffset, screenFit, hasScreen };
    rendererRef.current?.updateView(viewRef.current);
  }, [lightPosition, zoomTarget, zoomOffset, screenFit, hasScreen]);

  useEffect(() => {
    const track = trackRef.current;
    const stage = stageRef.current;
    const viewport = viewportRef.current;
    const screenLayer = screenRef.current;
    if (!track || !stage || !viewport || !screenLayer) return;

    const controller = new AbortController();
    const { signal } = controller;
    setEnhanced(true);
    setStatus({ state: "loading" });
    delete stage.dataset.renderer;
    delete stage.dataset.draws;
    delete stage.dataset.pixels;

    function onError(error: unknown) {
      if (signal.aborted) return;
      rendererRef.current = null;
      controller.abort();
      setStatus({
        state: "error",
        message: error instanceof Error ? error.message : "The 3D preview could not start.",
      });
    }

    let initialView = viewRef.current;
    void import("./model-renderer.js").then(({ mountModelRenderer }) => {
      if (signal.aborted) return;
      initialView = viewRef.current;
      return mountModelRenderer({
        track, stage, viewport, screenLayer, modelSrc, fallbackModelSrc, lidName, closedAngle, screenName, timeline,
        shading, renderer, resolution, profile, initialView, signal, onError,
        onReady: (backend) => setStatus({ state: "ready", backend }),
      });
    }).then((instance) => {
      if (!instance || signal.aborted) return;
      rendererRef.current = instance;
      if (viewRef.current !== initialView) instance.updateView(viewRef.current);
    }).catch(onError);

    return () => {
      rendererRef.current = null;
      controller.abort();
    };
  }, [modelSrc, fallbackModelSrc, lidName, closedAngle, screenName, timeline, shading, renderer, resolution, profile]);

  const useFallback = status.state === "error" && fallback != null && !hasPageSection;
  return (
    <>
      <section
        className={className ? `mm-model-sequence ${className}` : "mm-model-sequence"}
        aria-label={label}
        data-state={status.state}
        data-static={showStaticContent ? "" : undefined}
        hidden={useFallback}
      >
        <div className="mm-model-track" ref={trackRef}>
          <div className="mm-model-stage" ref={stageRef}>
            <div className="mm-model-viewport" aria-hidden="true" ref={viewportRef} />
            <div className="mm-model-screen" ref={screenRef}>
              <div className="mm-model-content">{content}</div>
              <div className="mm-model-glass" aria-hidden="true" />
            </div>
          </div>
        </div>
      </section>
      {useFallback ? fallback : null}
    </>
  );
}
