import assert from "node:assert/strict";
import { register } from "tsx/esm/api";
import { describe, it } from "node:test";

register();

const React = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { Button } = await import("../../components/ui/button.tsx");
const { default: MenuCategoryNavigation } = await import(
  "../../components/customer/menu/MenuCategoryNavigation.tsx"
);

function renderButton(props = {}) {
  return renderToStaticMarkup(React.createElement(Button, props));
}

function buttonClasses(markup) {
  return markup.match(/<button\b[^>]*class="([^"]*)"/u)?.[1] ?? "";
}

describe("shared Button server rendering", () => {
  it("renders the default variant and size classes", () => {
    const classes = buttonClasses(renderButton({ children: "Default" }));

    assert.match(classes, /group\/button/u);
    assert.match(classes, /bg-primary/u);
    assert.match(classes, /h-9/u);
    assert.match(classes, /px-3/u);
  });

  it("merges caller classes with the selected variant and size", () => {
    const classes = buttonClasses(
      renderButton({
        variant: "outline",
        size: "sm",
        className: "h-12 px-8 text-red-500",
        children: "Custom",
      }),
    );

    assert.match(classes, /border-border/u);
    assert.match(classes, /bg-input\/30/u);
    assert.match(classes, /h-12/u);
    assert.doesNotMatch(classes, /(?:^| )h-8(?: |$)/u);
    assert.match(classes, /px-8/u);
    assert.doesNotMatch(classes, /(?:^| )px-3(?: |$)/u);
    assert.match(classes, /text-red-500/u);
  });

  it("renders each supported variant and size combination", () => {
    const variants = [
      ["default", /bg-primary/u],
      ["outline", /bg-input\/30/u],
      ["secondary", /bg-secondary/u],
      ["ghost", /hover:bg-muted/u],
      ["destructive", /bg-destructive\/10/u],
      ["link", /underline-offset-4/u],
    ];
    const sizes = [
      ["default", /h-9/u],
      ["xs", /h-6/u],
      ["sm", /h-8/u],
      ["lg", /h-10/u],
      ["icon", /size-9/u],
      ["icon-xs", /size-6/u],
      ["icon-sm", /size-8/u],
      ["icon-lg", /size-10/u],
    ];

    for (const [variant, variantClass] of variants) {
      for (const [size, sizeClass] of sizes) {
        const classes = buttonClasses(
          renderButton({ variant, size, children: `${variant}-${size}` }),
        );

        assert.match(classes, variantClass, `${variant} variant`);
        assert.match(classes, sizeClass, `${size} size`);
      }
    }
  });

  it("keeps caller classes without adding shadcn styling for unstyled buttons", () => {
    const classes = buttonClasses(
      renderButton({
        variant: "unstyled",
        size: "lg",
        className: "rounded-full px-5",
        children: "Unstyled",
      }),
    );

    assert.equal(classes, "rounded-full px-5");
    assert.doesNotMatch(classes, /group\/button|bg-primary|h-10/u);
  });

  it("forwards native props and gives the computed class precedence", () => {
    const markup = renderButton({
      type: "submit",
      disabled: true,
      "aria-label": "Save",
      "data-testid": "save-button",
      className: "h-12",
      children: "Save",
    });

    assert.match(markup, /type="submit"/u);
    assert.match(markup, /disabled=""/u);
    assert.match(markup, /aria-label="Save"/u);
    assert.match(markup, /data-testid="save-button"/u);
    assert.match(markup, /class="[^"]* h-12"/u);
    assert.doesNotMatch(buttonClasses(markup), /(?:^| )h-9(?: |$)/u);
  });

  it("produces identical initial HTML for repeated server renders", () => {
    const props = {
      variant: "unstyled",
      className: "rounded-[30px] px-5 text-primary-foreground",
      "aria-pressed": false,
      children: "Everything",
    };

    assert.equal(renderButton(props), renderButton(props));
  });

  it("server-renders menu category buttons with their caller classes", () => {
    const markup = renderToStaticMarkup(
      React.createElement(MenuCategoryNavigation, {
        categories: [{ id: "all", label: "Everything" }],
        activeCategory: "all",
        label: "Menu",
        moreLabel: "More categories",
        firstLabel: "Back to first category",
        onSelect: () => {},
      }),
    );
    const classes = buttonClasses(markup);

    assert.match(markup, />Everything<\/button>/u);
    assert.match(markup, /aria-pressed="true"/u);
    assert.match(classes, /border-b-2/u);
    assert.match(classes, /border-primary/u);
    assert.match(classes, /bg-primary-tint/u);
    assert.doesNotMatch(classes, /group\/button/u);
  });
});
