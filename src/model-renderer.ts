import {
  ACESFilmicToneMapping,
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Quaternion,
  RenderTarget,
  Scene,
  Texture,
  Vector3,
  WebGPURenderer,
} from "three/webgpu";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createScreenProjection } from "./model-screen.js";
import { createModelTimeline, type ModelKeyframe, type ModelPoint } from "./model-timeline.js";

export type ModelShading = "original" | "light" | "soft" | "baked";

export interface ModelView {
  lightPosition?: ModelPoint;
  zoomTarget?: ModelPoint;
  zoomOffset?: ModelPoint;
  screenFit?: boolean;
  hasScreen?: boolean;
}

interface ModelRendererOptions {
  track: HTMLElement;
  stage: HTMLElement;
  viewport: HTMLElement;
  screenLayer: HTMLElement;
  modelSrc: string;
  fallbackModelSrc?: string;
  lidName: string;
  closedAngle: number;
  screenName: string;
  timeline?: readonly ModelKeyframe[];
  shading: ModelShading;
  renderer: "auto" | "webgl";
  resolution: "adaptive" | "full";
  profile: boolean;
  initialView: ModelView;
  signal: AbortSignal;
  onReady: (backend: "WebGPU" | "WebGL 2") => void;
  onError: (error: unknown) => void;
}

function isModelResponse(response: Response) {
  return response.ok && !response.headers.get("content-type")?.includes("text/html");
}

export async function mountModelRenderer(options: ModelRendererOptions) {
  const {
    track, stage, viewport, screenLayer, modelSrc, fallbackModelSrc, lidName, closedAngle, screenName, timeline,
    shading, renderer: backend, resolution, profile: reportFrames, initialView, signal, onReady, onError,
  } = options;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const fullShading = shading === "original";
  const lightShading = shading === "light";
  const balancedShading = shading === "soft";
  const fixedResolution = resolution === "full";

  let response = await fetch(modelSrc, { signal });
  if (!isModelResponse(response) && fallbackModelSrc) {
    response = await fetch(fallbackModelSrc, { signal });
  }
  if (!isModelResponse(response)) throw new Error("The 3D model could not be loaded.");

  const renderer = new WebGPURenderer({
    alpha: true,
    antialias: fullShading,
    forceWebGL: backend === "webgl",
  });
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  let environment: RenderTarget | undefined;
  let resizeObserver: ResizeObserver | undefined;
  let frame: number | undefined;
  let settleTimer: number | undefined;
  let disposed = false;
  const screenProjection = createScreenProjection(screenLayer);

  function cleanup() {
    if (disposed) return;
    disposed = true;
    screenProjection.reset();
    viewport.style.opacity = "";
    resizeObserver?.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
    clearTimeout(settleTimer);
    renderer.domElement.remove();
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const texture of textures) texture.dispose();
    const images = new Set(Array.from(textures, (texture) => texture.source.data));
    for (const image of images) {
      if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) image.close();
    }
    environment?.dispose();
    void renderer.dispose().catch(() => {});
  }

  try {
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = ACESFilmicToneMapping;
    await renderer.init();
    signal.throwIfAborted();

    const modelUrl = response.url || new URL(modelSrc, document.baseURI).href;
    const bytes = await response.arrayBuffer();
    signal.throwIfAborted();
    const model = await new GLTFLoader().parseAsync(bytes, new URL(".", modelUrl).href);
    model.scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      geometries.add(object.geometry);
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        materials.add(material);
        for (const value of Object.values(material)) {
          if (value instanceof Texture) textures.add(value);
        }
      }
    });
    signal.throwIfAborted();

    const lid = model.scene.getObjectByName(lidName);
    if (!lid) throw new Error(`The 3D model is missing its "${lidName}" hinge node.`);
    const screenAnchor = model.scene.getObjectByName(screenName);
    const modelWidth = new Box3().setFromObject(model.scene).getSize(new Vector3()).x;
    if (modelWidth > 0) model.scene.scale.multiplyScalar(0.3557 / modelWidth);

    const scene = new Scene();
    if (fullShading) {
      const room = new RoomEnvironment();
      const environmentGenerator = new PMREMGenerator(renderer);
      environment = environmentGenerator.fromScene(room, 0.05);
      scene.environment = environment.texture;
      scene.environmentIntensity = 0.75;
      room.dispose();
      environmentGenerator.dispose();
    }
    if (!fullShading) {
      const replacements = new Map<MeshStandardMaterial, MeshBasicMaterial | MeshLambertMaterial | MeshPhongMaterial>();
      model.scene.traverse((object) => {
        if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return;
        const material = object.material;
        if (!replacements.has(material)) {
          const surface = {
            color: material.name.includes("SpaceBlack") && !material.map && !lightShading
              ? new Color(0x4a505b)
              : material.color,
            map: material.map,
            side: material.side,
            vertexColors: object.geometry.hasAttribute("color"),
          };
          let replacement: MeshBasicMaterial | MeshLambertMaterial | MeshPhongMaterial;
          if (object.name === "Display" || object.name === "Apple_Logo") {
            replacement = new MeshBasicMaterial({
              map: material.emissiveMap ?? material.map,
              color: object.name === "Apple_Logo" ? material.emissive : 0xffffff,
              toneMapped: false,
            });
          } else if (lightShading) {
            replacement = new MeshLambertMaterial({
              ...surface, emissive: material.emissive, emissiveMap: material.emissiveMap,
              emissiveIntensity: material.emissiveIntensity,
            });
          } else if (balancedShading) {
            replacement = new MeshPhongMaterial({
              ...surface,
              emissive: material.emissive,
              emissiveMap: material.emissiveMap,
              emissiveIntensity: material.emissiveIntensity,
              specular: 0x30343b,
              shininess: 24,
              toneMapped: false,
            });
          } else {
            replacement = new MeshBasicMaterial({ ...surface, toneMapped: false });
          }
          materials.add(replacement);
          replacements.set(material, replacement);
        }
        object.material = replacements.get(material);
      });
    }

    const key = shading === "baked" ? undefined : new DirectionalLight(
      balancedShading ? 0xe6f0ff : 0xe6f2ff,
      fullShading ? 2.3 : balancedShading ? 0.75 : 1.1,
    );
    if (key) scene.add(key);
    if (lightShading) scene.add(new HemisphereLight(0xe7efff, 0x59616b, 1.45));
    if (balancedShading) {
      scene.add(new HemisphereLight(0xf3f6ff, 0x929caf, 1.8));
    }
    scene.add(model.scene);
    viewport.append(renderer.domElement);

    const camera = new PerspectiveCamera(36, 1, 0.01, 5);
    const cameraTarget = new Vector3();
    const cameraOffset = new Vector3();
    const defaultZoomTarget = new Vector3(0, 0.102, 0.012);
    const zoomTarget = defaultZoomTarget.clone();
    const defaultZoomOffset = new Vector3(0.015, 0.08, 0.43);
    const zoomOffset = defaultZoomOffset.clone();
    const openAngle = MathUtils.radToDeg(lid.rotation.x);
    const { sample: sampleTimeline, zoomStart } = createModelTimeline(timeline, closedAngle, openAngle);
    const zoomStartPose = sampleTimeline(zoomStart);
    const hasAuthoredFit = timeline?.some((step) => step.fitScreen) ?? false;
    const screenCenter = new Vector3();
    const screenSize = new Vector3();
    const screenCamera = new Vector3();
    const screenRotation = new Quaternion();
    const reducedPose = { lid: openAngle, rx: 0, ry: 0, rz: 0, zoom: 0, fit: 0 };
    let useScreenFit = true;
    let showScreen = false;
    const activeBackend = "isWebGPUBackend" in renderer.backend ? "WebGPU" : "WebGL 2";
    stage.dataset.renderer = activeBackend;

    let framesRendered = 0;
    let ready = false;
    let previousProgress: number | undefined;
    let scrollStart = 0;
    let scrollRange = 1;
    let width = 0;
    let height = 0;
    let sharpRatio = 1;
    let movingRatio = 1;
    let moving = false;
    let appliedRatio: number | undefined;
    let startBounds: ReturnType<typeof screenProjection.measure>;

    function setPose(pose: typeof reducedPose, zoom: number) {
      const opening = openAngle === closedAngle ? 1
        : MathUtils.clamp((pose.lid - closedAngle) / (openAngle - closedAngle), 0, 1);
      lid!.rotation.x = MathUtils.degToRad(pose.lid);
      model.scene.rotation.set(MathUtils.degToRad(pose.rx), MathUtils.degToRad(pose.ry), MathUtils.degToRad(pose.rz));
      cameraTarget.set(0, MathUtils.lerp(0.018, 0.102, opening), 0.012).lerp(zoomTarget, zoom);
      cameraOffset.set(0.27, MathUtils.lerp(0.38, 0.22, opening), 0.66).lerp(zoomOffset, zoom);
      cameraOffset.multiplyScalar(Math.max(1, 0.96 / camera.aspect));
      camera.position.copy(cameraTarget).add(cameraOffset);
      camera.up.set(0, 1, 0);
      camera.lookAt(cameraTarget);
      return opening;
    }

    function render(firstFrame = false) {
      frame = undefined;
      if ((!firstFrame && document.hidden) || !width || !height) return;
      const scrollDistance = scrollY - scrollStart;
      const progress = reducedMotion.matches ? 0 : scrollDistance >= scrollRange - 1
        ? 1 : MathUtils.clamp(scrollDistance / scrollRange, 0, 1);
      const poseChanged = progress !== previousProgress;
      const pose = reducedMotion.matches ? reducedPose : sampleTimeline(progress);
      const screenFlow = showScreen && useScreenFit && !!screenAnchor;
      const handoff = !screenFlow ? 0 : reducedMotion.matches ? 1
        : hasAuthoredFit ? pose.fit : MathUtils.smoothstep(progress, zoomStart, Math.max(0.97, (1 + zoomStart) / 2));
      const screenFit = screenFlow ? MathUtils.smoothstep(handoff, 0, 0.7) : useScreenFit ? pose.fit : 0;
      const zoom = Math.max(pose.zoom, screenFlow ? screenFit : 0);
      const fade = MathUtils.smoothstep(handoff, 0.78, 1);
      if (poseChanged && previousProgress !== undefined && movingRatio < sharpRatio) {
        moving = true;
        clearTimeout(settleTimer);
        settleTimer = window.setTimeout(() => {
          moving = false;
          scheduleRender();
        }, 150);
      }
      const ratio = moving ? movingRatio : sharpRatio;
      if (fade < 1 && ratio !== appliedRatio) {
        renderer.setDrawingBufferSize(width, height, ratio);
        appliedRatio = ratio;
      } else if (!poseChanged) {
        return;
      }
      previousProgress = progress;

      camera.zoom = 1;
      camera.updateProjectionMatrix();
      if (screenFlow && screenFit > 0 && screenAnchor && !startBounds) {
        setPose(zoomStartPose, zoomStartPose.zoom);
        screenAnchor.updateWorldMatrix(true, false);
        startBounds = screenProjection.measure(screenAnchor, camera, width, height);
      }
      const opening = setPose(pose, zoom);
      const showScreenLayer = showScreen && opening >= 0.2;
      if (screenAnchor && (screenFit > 0 || showScreenLayer)) {
        // The anchor inherits the current lid and model pose.
        screenAnchor.updateWorldMatrix(true, false);
      }
      const alignment = MathUtils.smoothstep(screenFit, 0, 0.8);
      if (screenFit > 0 && screenAnchor) {
        screenAnchor.matrixWorld.decompose(screenCenter, screenRotation, screenSize);
        const tangent = Math.tan(MathUtils.degToRad(camera.fov / 2));
        const fillDistance = Math.max(screenSize.x / camera.aspect, screenSize.y) / (2 * tangent);
        const distance = MathUtils.lerp(cameraOffset.length(), fillDistance, screenFit);
        if (alignment === 1) camera.quaternion.copy(screenRotation);
        else camera.quaternion.slerp(screenRotation, alignment);
        cameraTarget.lerp(screenCenter, alignment);
        screenCamera.set(0, 0, distance).applyQuaternion(camera.quaternion);
        camera.position.copy(cameraTarget).add(screenCamera);
        if (screenFlow && startBounds) {
          const bounds = screenProjection.measure(screenAnchor, camera, width, height);
          if (bounds) {
            // Hold the display's framing on a steady path as perspective changes.
            const startSize = Math.max(startBounds.width / width, startBounds.height / height);
            const size = Math.max(bounds.width / width, bounds.height / height);
            camera.zoom = MathUtils.lerp(startSize, 1, screenFit) / size;
            camera.updateProjectionMatrix();
            const projection = camera.projectionMatrix.elements;
            projection[8] += bounds.x * camera.zoom - startBounds.x * (1 - screenFit);
            projection[9] += bounds.y * camera.zoom - startBounds.y * (1 - screenFit);
            camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
          }
        }
      }
      viewport.style.opacity = fade ? String(1 - fade) : "";
      if (fade < 1) {
        renderer.render(scene, camera);
        framesRendered++;
      }
      // Switch layout in the same frame as the camera, keeping the iframe connected.
      if (screenFlow && fade === 1) {
        screenProjection.page();
      } else if (showScreenLayer && screenAnchor) {
        screenProjection.draw(screenAnchor, camera, width, height, fade, key, screenFlow ? 1 - screenFit : 1);
      } else {
        screenProjection.hide();
      }
      if (!ready) {
        ready = true;
        onReady(activeBackend);
      }
      if (reportFrames) {
        stage.dataset.draws = String(framesRendered);
        stage.dataset.pixels = String(renderer.domElement.width * renderer.domElement.height);
      }
    }

    function scheduleRender() {
      if (signal.aborted || document.hidden || frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        try {
          render();
        } catch (error) {
          onError(error);
        }
      });
    }

    function invalidate() {
      startBounds = undefined;
      previousProgress = undefined;
      scheduleRender();
    }

    function resize() {
      width = viewport.clientWidth;
      height = viewport.clientHeight;
      if (!width || !height) return;
      const budgetRatio = Math.sqrt(1_350_000 / (width * height));
      sharpRatio = Math.min(devicePixelRatio, fullShading ? 1.5 : budgetRatio);
      movingRatio = fixedResolution ? sharpRatio : Math.min(sharpRatio * 0.75, budgetRatio);
      appliedRatio = undefined;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      scrollStart = scrollY + track.getBoundingClientRect().top;
      scrollRange = Math.max(1, track.offsetHeight - stage.offsetHeight);
      if (!ready) render(true);
      else invalidate();
    }

    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(viewport);
    window.addEventListener("scroll", scheduleRender, { passive: true, signal });
    document.addEventListener("visibilitychange", invalidate, { signal });
    reducedMotion.addEventListener("change", resize, { signal });
    signal.addEventListener("abort", cleanup, { once: true });
    function applyView(view: ModelView) {
      const { lightPosition, zoomTarget: target, zoomOffset: offset } = view;
      useScreenFit = view.screenFit ?? true;
      showScreen = view.hasScreen ?? false;
      const defaultLight: ModelPoint = balancedShading ? [-0.8, 1.4, 1] : [-1, 2, 2];
      key?.position.set(...(lightPosition ?? defaultLight));
      if (target) zoomTarget.set(...target);
      else zoomTarget.copy(defaultZoomTarget);
      if (offset) zoomOffset.set(...offset);
      else zoomOffset.copy(defaultZoomOffset);
    }
    applyView(initialView);
    resize();
    function updateView(view: ModelView) {
      applyView(view);
      invalidate();
    }
    return { updateView };
  } catch (error) {
    cleanup();
    throw error;
  }
}
