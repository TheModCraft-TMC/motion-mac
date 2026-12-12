import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { LaptopScroll } from "motion-mac";
import { ModelLaptopScroll, parseModelTimeline } from "motion-mac/3d";
import { createModelTimeline } from "../dist/model-timeline.js";

test("both public stylesheets resolve and both entries retain the client directive", () => {
  for (const entry of ["motion-mac", "motion-mac/3d"]) {
    const read = (name) => readFileSync(new URL(import.meta.resolve(name)), "utf8");
    assert.match(read(entry), /^["']use client["']/);
    assert.match(read(entry + "/styles.css"), /\.mm-/);
  }
});

test("CSS reveal renders an accessible image or custom screen with controls", () => {
  const props = { src: "/image.png", imageAlt: "Desktop", controlStrip: h("button", null, "Switch") };
  const image = renderToString(h(LaptopScroll, props));
  assert.match(image, /alt="Desktop"/);
  assert.match(image, /<button>Switch<\/button>/);
  const custom = renderToString(h(LaptopScroll, { ...props, screen: "Workspace" }));
  assert.match(custom, /Workspace/);
  assert.doesNotMatch(custom, /<img/);
});

test("3D reveal renders page content exactly once before hydration", () => {
  const html = renderToString(h(ModelLaptopScroll, { modelSrc: "/model.glb", screen: "Legacy" }, "Preview"));
  assert.equal(html.split("Preview").length, 2);
  assert.doesNotMatch(html, /Legacy/);
  assert.match(html, /data-static/);
});

test("timeline validates order, ranges and rotations and interpolates the hinge", () => {
  for (const value of [[], [{ at: 0 }, { at: 0 }, { at: 1 }], [{ at: 0 }, { at: 1, zoom: 2 }],
    [{ at: 0, rotation: [1, 2] }, { at: 1 }]]) {
    assert.throws(() => parseModelTimeline(value), /keyframes/);
  }
  const { sample } = createModelTimeline([{ at: 0 }, { at: 1, lid: "open", easing: "linear" }], 90, -10);
  assert.equal(sample(0.25).lid, 65);
  assert.equal(sample(1).lid, -10);
});
