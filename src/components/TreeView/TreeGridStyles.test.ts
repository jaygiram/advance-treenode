/* global process */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import postcss, { Declaration, Root, Rule } from "postcss";

function getCssRoot(file: string): Root {
    return postcss.parse(readFileSync(join(process.cwd(), file), "utf8"));
}

function findRule(root: Root, selector: string, property?: string): Rule {
    let result: Rule | undefined;
    root.walkRules(rule => {
        if (
            rule.selectors.includes(selector) &&
            (property === undefined || rule.nodes?.some(node => node.type === "decl" && node.prop === property))
        ) {
            result = rule;
        }
    });
    assert.ok(result, `Expected CSS rule ${selector}`);
    return result;
}

function getValue(rule: Rule, property: string): string | undefined {
    return rule.nodes?.find((node): node is Declaration => node.type === "decl" && node.prop === property)?.value;
}

describe("Advanced Tree grid CSS contracts", () => {
    it("keeps the header and first hierarchy column sticky with the intersection above rows", () => {
        const css = getCssRoot("src/components/TreeView/TreeGrid.css");
        const header = findRule(css, ".advanced-tree__header-group");
        const hierarchyHeader = findRule(css, ".advanced-tree__hierarchy-header", "z-index");
        const hierarchyCell = findRule(css, ".advanced-tree__hierarchy-cell", "z-index");

        assert.equal(getValue(header, "position"), "sticky");
        assert.equal(getValue(header, "top"), "0");
        assert.equal(getValue(hierarchyHeader, "position"), "sticky");
        assert.equal(getValue(hierarchyHeader, "left"), "0");
        assert.equal(Number(getValue(hierarchyHeader, "z-index")) > Number(getValue(hierarchyCell, "z-index")), true);
        assert.equal(getValue(hierarchyCell, "position"), "sticky");
        assert.equal(getValue(hierarchyCell, "left"), "0");
    });

    it("keeps the shared grid horizontally scrollable and offers explicit wrapping modes", () => {
        const css = getCssRoot("src/components/TreeView/TreeGrid.css");
        const viewport = findRule(css, ".advanced-tree__viewport", "overflow");
        const noWrap = findRule(css, ".advanced-tree__custom-header.advanced-tree__text--noWrap", "text-overflow");
        const wrap = findRule(css, ".advanced-tree__custom-header.advanced-tree__text--wrap", "white-space");
        assert.equal(getValue(viewport, "overflow"), "auto");
        assert.equal(getValue(noWrap, "text-overflow"), "ellipsis");
        assert.equal(getValue(wrap, "white-space"), "normal");
    });

    it("provides light and dark theme surfaces and inherited color-scheme declarations", () => {
        const css = getCssRoot("src/components/TreeView/TreeView.css");
        const light = findRule(css, ":root.theme-light .advanced-tree__grid");
        const dark = findRule(css, ":root.theme-dark .advanced-tree__grid");
        const grid = findRule(css, ".advanced-tree__grid");
        const declarations = new Map<string, string>();
        grid.walkDecls(declaration => {
            declarations.set(declaration.prop, declaration.value);
        });

        assert.equal(getValue(light, "color-scheme"), "light");
        assert.equal(getValue(dark, "color-scheme"), "dark");
        assert.match(declarations.get("--advanced-tree-background") ?? "", /light-dark\(/);
        assert.match(declarations.get("--advanced-tree-foreground") ?? "", /light-dark\(/);
        assert.match(declarations.get("--advanced-tree-header-background") ?? "", /light-dark\(/);
    });
});
