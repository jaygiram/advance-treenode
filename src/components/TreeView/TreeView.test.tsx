/* global globalThis */
import { strict as assert } from "node:assert";
import { after, before, describe, it } from "node:test";
import { act, createElement } from "react";
import { createRoot, Root } from "react-dom/client";
import { JSDOM } from "jsdom";
import { buildTreeFromFlatRecords } from "../../core/utils/treeUtils";
import { FlatTreeRecord } from "../../core/types/TreeData";
import { TreeEngine } from "../../core/engine/TreeEngine";

type TreeViewComponentType = typeof import("./TreeView").TreeView;

let dom: JSDOM;
let TreeViewComponent: TreeViewComponentType;
const originalCssLoader = require.extensions[".css"];

before(async () => {
    dom = new JSDOM("<!doctype html><html><body></body></html>");
    Object.defineProperty(globalThis, "window", { configurable: true, value: dom.window });
    Object.defineProperty(globalThis, "document", { configurable: true, value: dom.window.document });
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: dom.window.navigator });
    Object.defineProperty(globalThis, "HTMLElement", { configurable: true, value: dom.window.HTMLElement });
    Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { configurable: true, value: true });

    require.extensions[".css"] = () => undefined;
    TreeViewComponent = (await import("./TreeView")).TreeView;
});

after(() => {
    dom.window.close();
    if (originalCssLoader === undefined) {
        delete require.extensions[".css"];
    } else {
        require.extensions[".css"] = originalCssLoader;
    }
});

interface MountedTree {
    container: HTMLDivElement;
    root: Root;
}

function createEngine(records: readonly FlatTreeRecord[]): TreeEngine {
    return new TreeEngine(buildTreeFromFlatRecords(records));
}

function mountTree(engine: TreeEngine, props: Record<string, unknown> = {}): MountedTree {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
        root.render(createElement(TreeViewComponent, { engine, ...props }));
    });

    return { container, root };
}

function unmountTree(tree: MountedTree): void {
    act(() => {
        tree.root.unmount();
    });
    tree.container.remove();
}

function getRow(container: HTMLElement, nodeId: string): HTMLElement {
    const row = container.querySelector(`[data-tree-node-id="${nodeId}"]`);
    assert.ok(row instanceof dom.window.HTMLElement);
    return row;
}

function getToggle(container: HTMLElement, nodeId: string): HTMLButtonElement {
    const row = getRow(container, nodeId);
    const toggle = row.querySelector("button");
    assert.ok(toggle instanceof dom.window.HTMLButtonElement);
    return toggle;
}

function click(element: HTMLElement): void {
    act(() => {
        element.click();
    });
}

function press(element: HTMLElement, key: string): KeyboardEvent {
    const event = new dom.window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    act(() => {
        element.dispatchEvent(event);
    });
    return event;
}

function focus(element: HTMLElement): void {
    act(() => {
        element.focus();
    });
}

describe("TreeView selection and events", () => {
    it("keeps the first selected node in tree order without firing selection callbacks", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root", expanded: true },
            { id: "earlier", parentId: "root", label: "Earlier" },
            { id: "later", parentId: "root", label: "Later" }
        ]);
        engine.selectNode("later");
        engine.selectNode("earlier");
        let selectionCalls = 0;
        const tree = mountTree(engine, { onNodeSelect: () => selectionCalls++ });

        try {
            assert.deepEqual(Array.from(engine.getState().selectedNodeIds), ["earlier"]);
            assert.equal(getRow(tree.container, "earlier").getAttribute("aria-selected"), "true");
            assert.equal(getRow(tree.container, "later").getAttribute("aria-selected"), "false");
            assert.equal(tree.container.querySelector('[role="tree"]')?.getAttribute("aria-multiselectable"), "false");
            assert.equal(selectionCalls, 0);
        } finally {
            unmountTree(tree);
        }
    });

    it("selects one enabled node at a time and ignores disabled node selection", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root", expanded: true },
            { id: "one", parentId: "root", label: "One" },
            { id: "two", parentId: "root", label: "Two" },
            { id: "disabled", parentId: "root", label: "Disabled", disabled: true }
        ]);
        let selectionCalls = 0;
        const tree = mountTree(engine, { onNodeSelect: () => selectionCalls++ });

        try {
            click(getRow(tree.container, "one"));
            assert.equal(engine.isSelected("one"), true);
            assert.equal(
                tree.container.querySelector('[data-tree-node-id="one"]')?.getAttribute("aria-selected"),
                "true"
            );
            assert.equal(selectionCalls, 1);

            click(getRow(tree.container, "one"));
            assert.equal(selectionCalls, 1);

            click(getRow(tree.container, "two"));
            assert.equal(engine.isSelected("one"), false);
            assert.equal(engine.isSelected("two"), true);
            assert.equal(selectionCalls, 2);

            click(getRow(tree.container, "disabled"));
            assert.equal(engine.isSelected("two"), true);
            assert.equal(engine.isSelected("disabled"), false);
            assert.equal(selectionCalls, 2);
        } finally {
            unmountTree(tree);
        }
    });

    it("calls node callbacks once and does not bubble toggle clicks to the row", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root" },
            { id: "child", parentId: "root", label: "Child" }
        ]);
        const clicked: string[] = [];
        const doubleClicked: string[] = [];
        const selected: string[] = [];
        const expanded: boolean[] = [];
        const collapsed: boolean[] = [];
        const tree = mountTree(engine, {
            onNodeClick: (node: { id: string }) => clicked.push(node.id),
            onNodeDoubleClick: (node: { id: string }) => doubleClicked.push(node.id),
            onNodeSelect: (node: { id: string }) => selected.push(node.id),
            onNodeExpand: (node: { expanded: boolean }) => expanded.push(node.expanded),
            onNodeCollapse: (node: { expanded: boolean }) => collapsed.push(node.expanded)
        });

        try {
            click(getRow(tree.container, "root"));
            assert.deepEqual(clicked, ["root"]);
            assert.deepEqual(selected, ["root"]);

            act(() => {
                getRow(tree.container, "root").dispatchEvent(
                    new dom.window.MouseEvent("dblclick", { bubbles: true, cancelable: true })
                );
            });
            assert.deepEqual(doubleClicked, ["root"]);

            click(getToggle(tree.container, "root"));
            assert.deepEqual(expanded, [true]);
            assert.deepEqual(clicked, ["root"]);
            assert.deepEqual(selected, ["root"]);

            click(getToggle(tree.container, "root"));
            assert.deepEqual(collapsed, [false]);
            assert.deepEqual(clicked, ["root"]);
            assert.deepEqual(doubleClicked, ["root"]);
        } finally {
            unmountTree(tree);
        }
    });
});

describe("TreeView keyboard navigation", () => {
    it("uses the current row ID for keyboard navigation instead of stale focus state", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root", expanded: true },
            { id: "first", parentId: "root", label: "First" },
            { id: "second", parentId: "root", label: "Second" },
            { id: "third", parentId: "root", label: "Third" }
        ]);
        const tree = mountTree(engine);

        try {
            const first = getRow(tree.container, "first");
            assert.equal(getRow(tree.container, "root").tabIndex, 0);
            press(first, "ArrowDown");
            assert.equal(document.activeElement, getRow(tree.container, "second"));
        } finally {
            unmountTree(tree);
        }
    });

    it("uses visible-node order for arrows, Home, and End", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root", expanded: true },
            { id: "alpha", parentId: "root", label: "Alpha" },
            { id: "branch", parentId: "root", label: "Branch" },
            { id: "leaf", parentId: "branch", label: "Leaf" },
            { id: "other-root", parentId: null, label: "Other" }
        ]);
        const tree = mountTree(engine);

        try {
            const root = getRow(tree.container, "root");
            assert.equal(root.tabIndex, 0);
            focus(root);
            press(root, "ArrowDown");
            assert.equal(document.activeElement, getRow(tree.container, "alpha"));
            assert.equal(getRow(tree.container, "alpha").tabIndex, 0);

            press(getRow(tree.container, "alpha"), "ArrowUp");
            assert.equal(document.activeElement, getRow(tree.container, "root"));

            press(getRow(tree.container, "root"), "ArrowRight");
            assert.equal(document.activeElement, getRow(tree.container, "alpha"));

            press(getRow(tree.container, "alpha"), "Home");
            assert.equal(document.activeElement, getRow(tree.container, "root"));
            press(getRow(tree.container, "root"), "End");
            assert.equal(document.activeElement, getRow(tree.container, "other-root"));
        } finally {
            unmountTree(tree);
        }
    });

    it("expands and collapses with arrows and focuses visible parents", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root" },
            { id: "branch", parentId: "root", label: "Branch" },
            { id: "leaf", parentId: "branch", label: "Leaf" }
        ]);
        const tree = mountTree(engine);

        try {
            const root = getRow(tree.container, "root");
            focus(root);

            const expandEvent = press(root, "ArrowRight");
            assert.equal(expandEvent.defaultPrevented, true);
            assert.equal(engine.isExpanded("root"), true);
            assert.equal(document.activeElement, getRow(tree.container, "root"));

            press(getRow(tree.container, "root"), "ArrowRight");
            assert.equal(document.activeElement, getRow(tree.container, "branch"));
            press(getRow(tree.container, "branch"), "ArrowRight");
            assert.equal(engine.isExpanded("branch"), true);
            assert.equal(document.activeElement, getRow(tree.container, "branch"));

            press(getRow(tree.container, "branch"), "ArrowRight");
            assert.equal(document.activeElement, getRow(tree.container, "leaf"));
            press(getRow(tree.container, "leaf"), "ArrowLeft");
            assert.equal(document.activeElement, getRow(tree.container, "branch"));

            press(getRow(tree.container, "branch"), "ArrowLeft");
            assert.equal(engine.isExpanded("branch"), false);
            assert.equal(document.activeElement, getRow(tree.container, "branch"));
            assert.equal(tree.container.querySelector('[data-tree-node-id="leaf"]'), null);
            press(getRow(tree.container, "branch"), "ArrowLeft");
            assert.equal(document.activeElement, getRow(tree.container, "root"));
        } finally {
            unmountTree(tree);
        }
    });

    it("selects the focused node with Enter and Space but not when disabled", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root", expanded: true },
            { id: "enabled", parentId: "root", label: "Enabled" },
            { id: "disabled", parentId: "root", label: "Disabled", disabled: true }
        ]);
        const tree = mountTree(engine);

        try {
            const enabled = getRow(tree.container, "enabled");
            focus(enabled);
            assert.equal(press(enabled, "Enter").defaultPrevented, true);
            assert.equal(engine.isSelected("enabled"), true);

            const disabled = getRow(tree.container, "disabled");
            focus(disabled);
            assert.equal(press(disabled, " ").defaultPrevented, true);
            assert.equal(engine.isSelected("disabled"), false);
            assert.equal(engine.isSelected("enabled"), true);
            assert.equal(disabled.tabIndex, 0);
        } finally {
            unmountTree(tree);
        }
    });

    it("restores focus to a visible ancestor when the focused descendant is hidden", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root", expanded: true },
            { id: "branch", parentId: "root", label: "Branch", expanded: true },
            { id: "leaf", parentId: "branch", label: "Leaf" }
        ]);
        const tree = mountTree(engine);

        try {
            focus(getRow(tree.container, "leaf"));
            assert.equal(document.activeElement, getRow(tree.container, "leaf"));

            act(() => {
                engine.collapseNode("root");
            });

            assert.equal(tree.container.querySelector('[data-tree-node-id="branch"]'), null);
            assert.equal(document.activeElement, getRow(tree.container, "root"));
            assert.equal(getRow(tree.container, "root").tabIndex, 0);
        } finally {
            unmountTree(tree);
        }
    });
});
