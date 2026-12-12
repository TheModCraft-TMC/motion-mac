export type ModelPoint = readonly [x: number, y: number, z: number];

export interface ModelKeyframe {
  /** Normalized scroll progress from 0 to 1. */
  at: number;
  lid?: number | "closed" | "open";
  /** Absolute model Euler angles in degrees. Values can exceed one revolution. */
  rotation?: ModelPoint;
  zoom?: number;
  fitScreen?: boolean;
  /** Interpolation from the previous keyframe into this one. */
  easing?: "smooth" | "linear";
}

function isKeyframe(value: unknown): value is ModelKeyframe {
  if (!value || typeof value !== "object") return false;
  const { at, lid, rotation, zoom, fitScreen, easing } = value as Partial<ModelKeyframe>;
  return typeof at === "number" && Number.isFinite(at)
    && (lid === undefined || lid === "closed" || lid === "open" || Number.isFinite(lid))
    && (rotation === undefined || (Array.isArray(rotation) && rotation.length === 3
      && [...rotation].every(Number.isFinite)))
    && (zoom === undefined || (Number.isFinite(zoom) && zoom >= 0 && zoom <= 1))
    && (fitScreen === undefined || typeof fitScreen === "boolean")
    && (easing === undefined || easing === "smooth" || easing === "linear");
}

export function parseModelTimeline(value: unknown): readonly ModelKeyframe[] {
  if (!Array.isArray(value) || value.length < 2 || !value.every(isKeyframe)
    || value[0].at !== 0 || value.at(-1)?.at !== 1
    || value.some((frame, index) => index > 0 && frame.at <= value[index - 1].at)) {
    throw new Error("The model timeline needs valid keyframes in ascending order from 0 to 1.");
  }
  return value;
}

const defaultTimeline: readonly ModelKeyframe[] = [
  { at: 0, lid: "closed" },
  { at: 0.55, lid: "open" },
  { at: 0.57 },
  { at: 1, zoom: 1 },
];

export function createModelTimeline(
  timeline: readonly ModelKeyframe[] | undefined,
  closedAngle: number,
  openAngle: number,
) {
  let lid = closedAngle;
  let rotation: ModelPoint = [0, 0, 0];
  let zoom = 0;
  let fit = 0;
  const poses = (timeline ? parseModelTimeline(timeline) : defaultTimeline).map((frame) => {
    if (frame.lid !== undefined) {
      lid = frame.lid === "closed" ? closedAngle : frame.lid === "open" ? openAngle : frame.lid;
    }
    rotation = frame.rotation ?? rotation;
    zoom = frame.zoom ?? zoom;
    if (frame.fitScreen !== undefined) fit = Number(frame.fitScreen);
    return { at: frame.at, lid, rotation, zoom, fit, easing: frame.easing };
  });

  const firstZoom = poses.findIndex((pose) => pose.zoom > 0 || pose.fit > 0);
  const zoomStart = firstZoom < 0 ? 0.72 : poses[Math.max(0, firstZoom - 1)].at;

  function sample(progress: number) {
    const index = poses.findIndex((pose, index) => index > 0 && progress <= pose.at);
    const next = poses[index === -1 ? poses.length - 1 : index];
    const previous = poses[index === -1 ? poses.length - 2 : index - 1];
    const fraction = Math.max(0, Math.min((progress - previous.at) / (next.at - previous.at), 1));
    const mix = next.easing === "linear" ? fraction : fraction * fraction * (3 - 2 * fraction);
    const lerp = (a: number, b: number) => a + (b - a) * mix;
    return {
      lid: lerp(previous.lid, next.lid),
      rx: lerp(previous.rotation[0], next.rotation[0]),
      ry: lerp(previous.rotation[1], next.rotation[1]),
      rz: lerp(previous.rotation[2], next.rotation[2]),
      zoom: lerp(previous.zoom, next.zoom),
      fit: lerp(previous.fit, next.fit),
    };
  }

  return { sample, zoomStart };
}
