import { Matrix4, Vector3, type DirectionalLight, type Object3D, type PerspectiveCamera } from "three/webgpu";

const screenCorners = [-0.5, 0.5] as const;
export function createScreenProjection(layer: HTMLElement) {
  const glass = layer.lastElementChild as HTMLElement;
  const lightDirection = new Vector3();
  const halfVector = new Vector3();
  const axis = new Vector3();
  const center = new Vector3();
  const towardCamera = new Vector3();
  const normal = new Vector3();
  const corner = new Vector3();
  const pixelScale = new Vector3();
  const local = new Matrix4();
  const viewport = new Matrix4();
  const transform = new Matrix4();

  function reset() {
    layer.removeAttribute("data-page");
    layer.style.transform = "";
    layer.style.opacity = "";
    glass.style.opacity = "0";
    layer.style.visibility = "";
    layer.inert = false;
  }

  function page() {
    layer.style.transform = "";
    layer.style.opacity = "1";
    layer.style.visibility = "visible";
    layer.inert = false;
    glass.style.opacity = "0";
    layer.setAttribute("data-page", "");
  }

  function hide() {
    layer.removeAttribute("data-page");
    layer.inert = true;
    layer.style.opacity = "0";
  }

  function measure(anchor: Object3D, camera: PerspectiveCamera, width: number, height: number) {
    camera.updateMatrixWorld();
    let left = Infinity;
    let right = -Infinity;
    let bottom = Infinity;
    let top = -Infinity;
    for (const x of screenCorners) {
      for (const y of screenCorners) {
        corner.set(x, y, 0).applyMatrix4(anchor.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        if (corner.z >= -camera.near) return;
        corner.applyMatrix4(camera.projectionMatrix);
        left = Math.min(left, corner.x);
        right = Math.max(right, corner.x);
        bottom = Math.min(bottom, corner.y);
        top = Math.max(top, corner.y);
      }
    }
    return {
      width: (right - left) * width / 2,
      height: (top - bottom) * height / 2,
      x: (left + right) / 2,
      y: (top + bottom) / 2,
    };
  }

  function shade(anchor: Object3D, light: DirectionalLight | undefined, amount: number) {
    glass.style.opacity = String(amount);
    if (!amount) return;

    // The DOM sits above the lit canvas. Approximate the glass reflection in
    // display coordinates without sampling or filtering the live video.
    const grazing = 1 - normal.dot(towardCamera);
    if (light) lightDirection.subVectors(light.position, light.target.position).normalize();
    else lightDirection.set(0, 0, 0);
    const incidence = Math.max(0, normal.dot(lightDirection));
    halfVector.addVectors(towardCamera, lightDirection).normalize();
    const x = halfVector.dot(axis.setFromMatrixColumn(anchor.matrixWorld, 0).normalize());
    const y = halfVector.dot(axis.setFromMatrixColumn(anchor.matrixWorld, 1).normalize());
    const shine = incidence * Math.min(1, (light?.intensity ?? 0) / 2);
    glass.style.setProperty("--mm-shade", String(0.28 + grazing * 0.65 - shine * 0.12));
    glass.style.setProperty("--mm-shine", String(0.06 + grazing * 0.16 + shine * 0.22));
    glass.style.setProperty("--mm-glint", `translate(${x * 48}%, ${-y * 56}%)`);
  }

  function draw(
    anchor: Object3D, camera: PerspectiveCamera, width: number, height: number,
    handoff: number, light: DirectionalLight | undefined, glassAmount: number,
  ) {
    camera.updateMatrixWorld();
    center.setFromMatrixPosition(anchor.matrixWorld);
    normal.set(0, 0, 1).transformDirection(anchor.matrixWorld);
    if (normal.dot(towardCamera.subVectors(camera.position, center).normalize()) <= 0.08) {
      hide();
      return;
    }

    const projected = measure(anchor, camera, width, height);
    if (!projected) {
      hide();
      return;
    }

    shade(anchor, light, glassAmount);

    // Once face-on, expand the centered panel to the page bounds as the
    // chassis fades. The iframe keeps its viewport-sized layout throughout.
    if (layer.hasAttribute("data-page")) layer.removeAttribute("data-page");
    const scaleX = 1 + (width / projected.width - 1) * handoff;
    const scaleY = 1 + (height / projected.height - 1) * handoff;

    // CSS pixels -> screen plane -> camera clip space -> viewport CSS pixels.
    // Keeping the homogeneous W term makes the perspective hit-testable.
    local.makeTranslation(-0.5, 0.5, 0)
      .scale(pixelScale.set(1 / width, -1 / height, 1));
    viewport.set(
      width * scaleX / 2, 0, 0, width / 2,
      0, -height * scaleY / 2, 0, height / 2,
      0, 0, 1, 0,
      0, 0, 0, 1,
    );
    transform.copy(viewport)
      .multiply(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse)
      .multiply(anchor.matrixWorld)
      .multiply(local);
    layer.style.transform = `matrix3d(${transform.elements.join(",")})`;
    layer.style.visibility = "visible";
    layer.style.opacity = "1";
    layer.inert = false;
  }

  return { draw, hide, measure, page, reset };
}
