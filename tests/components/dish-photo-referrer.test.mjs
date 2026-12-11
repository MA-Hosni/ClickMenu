import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import "tsx/cjs";

const DishPhoto = createRequire(import.meta.url)("../../components/customer/shared/DishPhoto.tsx").default;
const render = (src, eager = false) => renderToStaticMarkup(createElement(DishPhoto, { src, eager, alt: "Dish" }));

it("suppresses referrers for external catalog references and external string sources", () => {
  const url = "https://photos.example/dish.jpg";
  for (const src of [{ kind: "external", url }, url, "//photos.example/dish.jpg"]) {
    assert.match(render(src), /<img\b[^>]*referrerPolicy="no-referrer"/iu);
    // React may start the eager request from a preload before parsing the img.
    for (const tag of render(src, true).match(/<(?:img|link)\b[^>]*>/giu)) {
      assert.match(tag, /referrerPolicy="no-referrer"/iu);
    }
  }
});

it("preserves inherited policy and loading for uploaded images and local string assets", () => {
  const imageId = "a".repeat(32);
  for (const src of [{ kind: "uploaded", imageId }, `/api/images/${imageId}`, "/images/coffee.jpg"]) {
    const markup = render(src);
    assert.doesNotMatch(markup, /referrerPolicy/iu);
    assert.match(markup, /loading="lazy" decoding="async"/u);
  }
  assert.doesNotMatch(render(null), /<img\b/iu);
});
