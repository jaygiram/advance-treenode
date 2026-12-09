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
    const toggle = row.querySelector(".advanced-tree__toggle, .advanced-tree-view__toggle");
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
    it("filters to matches and their ancestors, highlights text, and restores rows when cleared", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root" },
            { id: "match", parentId: "root", label: "Needle child" },
            { id: "other", parentId: "root", label: "Other branch" },
            { id: "elsewhere", parentId: null, label: "Elsewhere" }
        ]);
        const tree = mountTree(engine, { layout: "grid", columns: [], animate: false });
        const search = tree.container.querySelector('input[aria-label="Search tree nodes"]');
        assert.ok(search instanceof dom.window.HTMLInputElement);
        act(() => engine.setSearchQuery(" needle "));
        assert.ok(tree.container.querySelector('[data-tree-node-id="root"]'));
        assert.ok(tree.container.querySelector('[data-tree-node-id="match"]'));
        assert.equal(tree.container.querySelector('[data-tree-node-id="other"]'), null);
        assert.equal(tree.container.querySelector('[data-tree-node-id="elsewhere"]'), null);
        assert.equal(tree.container.querySelector('[data-tree-node-id="match"] mark')?.textContent, "Needle");
        click(tree.container.querySelector('button[aria-label="Clear search"]') as HTMLButtonElement);
        assert.ok(tree.container.querySelector('[data-tree-node-id="elsewhere"]'));
        unmountTree(tree);
    });

    it("filters matching parent nodes case-insensitively and preserves hidden selection", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Assembly", expanded: true },
            { id: "branch", parentId: "root", label: "Paint shop" },
            { id: "child", parentId: "branch", label: "Primer" },
            { id: "other", parentId: "root", label: "Wheels" }
        ]);
        engine.selectNode("other");
        const tree = mountTree(engine, { layout: "grid", columns: [], animate: false });

        try {
            act(() => engine.setSearchQuery("PAINT"));
            assert.ok(getRow(tree.container, "root"));
            assert.ok(getRow(tree.container, "branch"));
            assert.equal(tree.container.querySelector('[data-tree-node-id="child"]'), null);
            assert.equal(tree.container.querySelector('[data-tree-node-id="other"]'), null);
            assert.equal(getRow(tree.container, "root").getAttribute("aria-expanded"), "true");
            assert.equal(engine.isSelected("other"), true);

            act(() => engine.setSearchQuery("no matching node"));
            assert.equal(tree.container.querySelector('[role="status"]')?.textContent, "No matching tree items.");
            assert.equal(tree.container.querySelectorAll('[role="row"]').length, 1);

            act(() => engine.setSearchQuery(""));
            assert.ok(getRow(tree.container, "other"));
            assert.equal(engine.isSelected("other"), true);
        } finally {
            unmountTree(tree);
        }
    });

    it("searches and highlights the formatted value shown in a column", () => {
        const engine = createEngine([{ id: "root", parentId: null, label: "Revenue" }]);
        const tree = mountTree(engine, {
            layout: "grid",
            columns: [
                {
                    id: "amount",
                    title: "Rate",
                    width: 120,
                    getValue: () => "0.125",
                    formatValue: () => "12.5%"
                }
            ]
        });
        try {
            act(() => engine.setSearchQuery("12.5%"));
            assert.ok(tree.container.querySelector('[data-tree-node-id="root"]'));
            assert.equal(tree.container.querySelector('[data-tree-node-id="root"] mark')?.textContent, "12.5%");
        } finally {
            unmountTree(tree);
        }
    });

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

    it("supports accessible multiple selection and optional deselection", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root", expanded: true },
            { id: "one", parentId: "root", label: "One" },
            { id: "two", parentId: "root", label: "Two" }
        ]);
        let selectionCalls = 0;
        const tree = mountTree(engine, {
            layout: "grid",
            selectionMode: "multiple",
            allowDeselection: true,
            onNodeSelect: () => selectionCalls++
        });

        try {
            assert.equal(
                tree.container.querySelector('[role="treegrid"]')?.getAttribute("aria-multiselectable"),
                "true"
            );
            click(getRow(tree.container, "one"));
            click(getRow(tree.container, "two"));
            assert.equal(engine.isSelected("one"), true);
            assert.equal(engine.isSelected("two"), true);
            click(getRow(tree.container, "one"));
            assert.equal(engine.isSelected("one"), false);
            assert.equal(engine.isSelected("two"), true);
            assert.equal(selectionCalls, 3);
        } finally {
            unmountTree(tree);
        }
    });

    it("clears a single selection when deselection is enabled", () => {
        const engine = createEngine([{ id: "one", parentId: null, label: "One" }]);
        const tree = mountTree(engine, { layout: "grid", allowDeselection: true });

        try {
            click(getRow(tree.container, "one"));
            assert.equal(engine.isSelected("one"), true);
            click(getRow(tree.container, "one"));
            assert.equal(engine.isSelected("one"), false);
            assert.equal(getRow(tree.container, "one").getAttribute("aria-selected"), "false");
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

    it("applies Expand All and Collapse All to eligible parents and disables inactive controls", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root" },
            { id: "child", parentId: "root", label: "Child" },
            { id: "leaf", parentId: "child", label: "Leaf" },
            { id: "other", parentId: null, label: "Other" }
        ]);
        const tree = mountTree(engine, {
            layout: "grid",
            showToolbar: true,
            showSearch: false,
            showExpandAll: true,
            showCollapseAll: true
        });

        try {
            const expand = Array.from(tree.container.querySelectorAll("button")).find(
                button => button.textContent === "Expand all"
            );
            const collapse = Array.from(tree.container.querySelectorAll("button")).find(
                button => button.textContent === "Collapse all"
            );
            assert.ok(expand instanceof dom.window.HTMLButtonElement);
            assert.ok(collapse instanceof dom.window.HTMLButtonElement);
            assert.equal(collapse.disabled, true);

            click(expand);
            assert.equal(engine.isExpanded("root"), true);
            assert.equal(engine.isExpanded("child"), true);
            assert.equal(engine.isExpanded("other"), false);
            assert.equal(expand.disabled, true);
            assert.equal(collapse.disabled, false);

            click(collapse);
            assert.equal(engine.isExpanded("root"), false);
            assert.equal(engine.isExpanded("child"), false);
            assert.equal(collapse.disabled, true);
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

describe("TreeView grid layout", () => {
    it("renders parent and leaf icons and updates the configured expansion icon immediately", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root" },
            { id: "leaf", parentId: "root", label: "Leaf" }
        ]);
        const tree = mountTree(engine, {
            layout: "grid",
            parentNodeIcon: { type: "glyph", iconClass: "custom-folder-icon" },
            leafNodeIcon: { type: "glyph", iconClass: "custom-file-icon" },
            expandedIcon: { type: "glyph", iconClass: "custom-expanded-icon" },
            collapsedIcon: { type: "glyph", iconClass: "custom-collapsed-icon" },
            iconSize: 20,
            iconSpacing: 10,
            iconColor: "rebeccapurple"
        });

        try {
            const rootRow = getRow(tree.container, "root");
            const toggle = getToggle(tree.container, "root");
            const gridRoot = tree.container.querySelector(".advanced-tree__grid");
            const hierarchyCell = rootRow.querySelector(".advanced-tree__hierarchy-cell");
            const nodeContent = hierarchyCell?.querySelector(".advanced-tree__node-content");
            assert.ok(gridRoot instanceof dom.window.HTMLElement);
            assert.ok(hierarchyCell instanceof dom.window.HTMLElement);
            assert.ok(nodeContent instanceof dom.window.HTMLElement);
            assert.ok(
                Array.from(hierarchyCell.children).indexOf(toggle) <
                    Array.from(hierarchyCell.children).indexOf(nodeContent)
            );
            assert.ok(rootRow.querySelector('[data-tree-icon="folder"].custom-folder-icon'));
            assert.ok(toggle.querySelector('[data-tree-icon="collapsed"].custom-collapsed-icon'));
            assert.equal(toggle.getAttribute("aria-label"), "Expand Root");
            assert.equal(rootRow.querySelector('[role="gridcell"]')?.getAttribute("aria-colindex"), "1");
            assert.equal(tree.container.querySelector('[data-tree-node-id="leaf"]'), null);
            assert.equal(gridRoot.style.getPropertyValue("--advanced-tree-node-icon-size"), "20px");
            assert.equal(gridRoot.style.getPropertyValue("--advanced-tree-icon-spacing"), "10px");
            assert.equal(gridRoot.style.getPropertyValue("--advanced-tree-icon-color"), "rebeccapurple");

            click(toggle);
            assert.ok(
                getToggle(tree.container, "root").querySelector('[data-tree-icon="expanded"].custom-expanded-icon')
            );
            const leafRow = getRow(tree.container, "leaf");
            assert.ok(leafRow.querySelector('[data-tree-icon="file"].custom-file-icon'));
            assert.equal(leafRow.querySelector(".advanced-tree__toggle"), null);
        } finally {
            unmountTree(tree);
        }
    });

    it("supports right and none placement without changing the hierarchy column", () => {
        const rightEngine = createEngine([
            { id: "root", parentId: null, label: "Root" },
            { id: "leaf", parentId: "root", label: "Leaf" }
        ]);
        const rightTree = mountTree(rightEngine, { layout: "grid", iconPlacement: "right" });

        try {
            const hierarchyCell = getRow(rightTree.container, "root").querySelector(".advanced-tree__hierarchy-cell");
            const toggle = getToggle(rightTree.container, "root");
            const nodeContent = hierarchyCell?.querySelector(".advanced-tree__node-content");
            assert.ok(hierarchyCell instanceof dom.window.HTMLElement);
            assert.ok(nodeContent instanceof dom.window.HTMLElement);
            const hierarchyChildren = Array.from(hierarchyCell.children);
            assert.ok(hierarchyChildren.indexOf(toggle) > hierarchyChildren.indexOf(nodeContent));
            assert.ok(toggle.querySelector(".advanced-tree__icon--collapsed:not(.advanced-tree__icon--custom)"));
            assert.match(
                rightTree.container.querySelector(".advanced-tree__content")?.getAttribute("style") ?? "",
                /--advanced-tree-grid-columns/
            );
        } finally {
            unmountTree(rightTree);
        }

        const noneEngine = createEngine([
            { id: "root", parentId: null, label: "Root" },
            { id: "leaf", parentId: "root", label: "Leaf" }
        ]);
        const noneTree = mountTree(noneEngine, {
            layout: "grid",
            iconPlacement: "none",
            openNodeWhen: "icon"
        });

        try {
            assert.equal(noneTree.container.querySelector(".advanced-tree__toggle"), null);
            assert.ok(getRow(noneTree.container, "root").querySelector('[data-tree-icon="folder"]'));
            const hierarchyCell = getRow(noneTree.container, "root").querySelector(".advanced-tree__hierarchy-cell");
            assert.ok(hierarchyCell instanceof dom.window.HTMLElement);
            click(hierarchyCell);
            assert.equal(noneEngine.isExpanded("root"), true);
            assert.ok(getRow(noneTree.container, "leaf"));
        } finally {
            unmountTree(noneTree);
        }
    });

    it("hides all icons when disabled and keeps keyboard expansion available", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root" },
            { id: "leaf", parentId: "root", label: "Leaf" }
        ]);
        const tree = mountTree(engine, { layout: "grid", showIcons: false, openNodeWhen: "icon" });

        try {
            assert.equal(tree.container.querySelector(".advanced-tree__icon"), null);
            assert.equal(tree.container.querySelector(".advanced-tree__toggle"), null);
            press(getRow(tree.container, "root"), "Enter");
            assert.equal(engine.isExpanded("root"), true);
            assert.ok(getRow(tree.container, "leaf"));
        } finally {
            unmountTree(tree);
        }
    });

    it("virtualizes large expanded grids and moves keyboard focus to an offscreen row", () => {
        const records = Array.from({ length: 1000 }, (_, index) => ({
            id: `node-${index}`,
            parentId: index === 0 ? null : "node-0",
            label: `Node ${index}`
        }));
        const engine = createEngine(records);
        act(() => engine.expandAll());
        const tree = mountTree(engine, {
            layout: "grid",
            showToolbar: false,
            hierarchyTextWrapping: "noWrap"
        });

        try {
            const viewport = tree.container.querySelector(".advanced-tree__viewport");
            assert.ok(viewport instanceof dom.window.HTMLElement);
            assert.equal(viewport.getAttribute("aria-rowcount"), "1001");
            assert.equal(getRow(tree.container, "node-0").getAttribute("aria-rowindex"), "2");
            assert.ok(tree.container.querySelectorAll(".advanced-tree__row").length < 60);
            assert.ok(tree.container.querySelectorAll(".advanced-tree__row--virtual").length < 50);

            press(getRow(tree.container, "node-0"), "End");

            assert.equal(document.activeElement?.getAttribute("data-tree-node-id"), "node-999");
            assert.equal(getRow(tree.container, "node-999").getAttribute("aria-rowindex"), "1001");
            assert.ok(getRow(tree.container, "node-999"));
            act(() => engine.setSearchQuery("Node 1"));
            assert.ok(tree.container.querySelectorAll(".advanced-tree__row").length > 0);
            act(() => engine.setSearchQuery(""));
            assert.ok(tree.container.querySelectorAll(".advanced-tree__row").length > 0);
        } finally {
            unmountTree(tree);
        }
    });

    it("keeps deep-tree indentation guides to one decorative element per node", () => {
        const records = Array.from({ length: 1000 }, (_, index) => ({
            id: `depth-${index}`,
            parentId: index === 0 ? null : `depth-${index - 1}`,
            label: `Depth ${index}`
        }));
        const engine = createEngine(records);
        act(() => engine.expandAll());
        const tree = mountTree(engine, { layout: "tree", showToolbar: false });

        try {
            assert.equal(tree.container.querySelectorAll(".advanced-tree-view__row").length, 1000);
            assert.equal(tree.container.querySelectorAll(".advanced-tree-view__indentation").length, 1000);
            assert.equal(tree.container.querySelectorAll(".advanced-tree-view__indentation > *").length, 0);
        } finally {
            unmountTree(tree);
        }
    });

    it("keeps custom grid content on the non-virtualized layout path", () => {
        const records = Array.from({ length: 350 }, (_, index) => ({
            id: `custom-${index}`,
            parentId: index === 0 ? null : "custom-0",
            label: `Custom ${index}`
        }));
        const engine = createEngine(records);
        act(() => engine.expandAll());
        const tree = mountTree(engine, {
            layout: "grid",
            showToolbar: false,
            columns: [
                {
                    id: "custom",
                    title: "Custom content",
                    width: 180,
                    getValue: (node: { label: string }) => node.label,
                    renderCell: (node: { label: string }) => createElement("span", null, node.label)
                }
            ]
        });

        try {
            assert.equal(tree.container.querySelectorAll(".advanced-tree__row").length, 350);
            assert.equal(tree.container.querySelector(".advanced-tree__row--virtual"), null);
            assert.equal(tree.container.querySelectorAll(".advanced-tree__cell span").length, 350);
        } finally {
            unmountTree(tree);
        }
    });

    it("notifies Collapse All with collapsed node snapshots without repeating subtree copies", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root" },
            { id: "child", parentId: "root", label: "Child" },
            { id: "leaf", parentId: "child", label: "Leaf" }
        ]);
        act(() => engine.expandAll());
        const collapsedNodes: Array<{ id: string; expanded: boolean; children: Array<{ id: string }> }> = [];
        const tree = mountTree(engine, {
            layout: "grid",
            onNodeCollapse: (node: { id: string; expanded: boolean; children: Array<{ id: string }> }) =>
                collapsedNodes.push(node)
        });

        try {
            const collapseAllButton = Array.from(tree.container.querySelectorAll("button")).find(
                button => button.textContent === "Collapse all"
            );
            assert.ok(collapseAllButton instanceof dom.window.HTMLButtonElement);
            click(collapseAllButton);

            assert.deepEqual(
                collapsedNodes.map(node => node.id),
                ["root", "child"]
            );
            assert.ok(collapsedNodes.every(node => !node.expanded));
            assert.equal(collapsedNodes[0].children[0].id, "child");
            assert.equal(collapsedNodes[1].children[0].id, "leaf");
        } finally {
            unmountTree(tree);
        }
    });

    it("animates descendant removal and cleans up animated collapse-all state", async () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root" },
            { id: "child", parentId: "root", label: "Child" }
        ]);
        act(() => engine.expandAll());
        const tree = mountTree(engine, { layout: "grid", animate: true });

        try {
            click(getToggle(tree.container, "root"));
            assert.ok(getRow(tree.container, "child").classList.contains("advanced-tree__row--collapsing"));
            assert.equal(engine.isExpanded("root"), true);

            await act(async () => new Promise(resolve => setTimeout(resolve, 180)));
            assert.equal(tree.container.querySelector('[data-tree-node-id="child"]'), null);
            assert.equal(engine.isExpanded("root"), false);

            act(() => engine.expandAll());
            const collapseAllButton = Array.from(tree.container.querySelectorAll("button")).find(
                button => button.textContent === "Collapse all"
            );
            assert.ok(collapseAllButton instanceof dom.window.HTMLButtonElement);
            click(collapseAllButton);
            assert.ok(getRow(tree.container, "child").classList.contains("advanced-tree__row--collapsing"));

            await act(async () => new Promise(resolve => setTimeout(resolve, 180)));
            assert.equal(tree.container.querySelector('[data-tree-node-id="child"]'), null);
            assert.equal(engine.getState().expandedNodeIds.size, 0);
        } finally {
            unmountTree(tree);
        }
    });

    it("renders per-node header and expanded widgets without toggling when a widget button is clicked", () => {
        const engine = new TreeEngine(buildTreeFromFlatRecords([{ id: "root", parentId: null, label: "Root" }]), {
            allowLeafExpansion: true
        });
        const tree = mountTree(engine, {
            layout: "grid",
            columns: [{ id: "label", title: "Label", width: 240, getValue: (node: { label: string }) => node.label }],
            openNodeWhen: "header",
            renderNodeHeader: () => createElement("button", { type: "button" }, "Header action"),
            renderExpandedContent: (node: { id: string }) =>
                createElement("div", { className: "configured-expanded-widget" }, `Expanded ${node.id}`)
        });

        try {
            const row = getRow(tree.container, "root");
            const headerCell = row.querySelector("[data-advanced-tree-node-header]");
            const headerButton = row.querySelector(".advanced-tree__custom-header button");
            assert.ok(headerCell instanceof dom.window.HTMLElement);
            assert.ok(headerButton instanceof dom.window.HTMLButtonElement);
            assert.equal(tree.container.querySelector(".configured-expanded-widget"), null);

            click(headerButton);
            assert.equal(engine.isExpanded("root"), false);
            assert.equal(tree.container.querySelector(".configured-expanded-widget"), null);

            click(headerCell);
            assert.equal(engine.isExpanded("root"), true);
            assert.equal(tree.container.querySelector(".configured-expanded-widget")?.textContent, "Expanded root");

            click(getToggle(tree.container, "root"));
            assert.equal(engine.isExpanded("root"), false);
            assert.equal(tree.container.querySelector(".configured-expanded-widget"), null);
        } finally {
            unmountTree(tree);
        }
    });

    it("renders expanded content for a leaf only while its icon-expanded state is open", () => {
        const engine = new TreeEngine(buildTreeFromFlatRecords([{ id: "leaf", parentId: null, label: "Leaf" }]), {
            allowLeafExpansion: true
        });
        let renderCount = 0;
        const tree = mountTree(engine, {
            layout: "grid",
            renderExpandedContent: () => {
                renderCount++;
                return createElement("div", { className: "leaf-expanded-content" }, "Leaf details");
            }
        });

        try {
            assert.equal(renderCount, 0);
            assert.equal(tree.container.querySelector(".leaf-expanded-content"), null);

            click(getToggle(tree.container, "leaf"));
            assert.equal(renderCount, 1);
            assert.equal(tree.container.querySelector(".leaf-expanded-content")?.textContent, "Leaf details");

            click(getToggle(tree.container, "leaf"));
            assert.equal(tree.container.querySelector(".leaf-expanded-content"), null);
            assert.equal(renderCount, 1);
        } finally {
            unmountTree(tree);
        }
    });

    it("keeps hierarchy indentation in the first cell and shares column tracks across rows", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root", expanded: true },
            { id: "branch", parentId: "root", label: "Branch", expanded: true },
            {
                id: "deep",
                parentId: "branch",
                label: "A long label that should remain in one truncated grid cell"
            }
        ]);
        const columns = [
            { id: "node-id", title: "Node ID", width: 160, getValue: (node: { id: string }) => node.id },
            {
                id: "parent-id",
                title: "Parent ID",
                width: 160,
                getValue: (node: { parentId: string | null }) => node.parentId ?? "-"
            },
            { id: "label", title: "Label", width: 320, getValue: (node: { label: string }) => node.label }
        ];
        const tree = mountTree(engine, { layout: "grid", columns });

        try {
            const grid = tree.container.querySelector('[role="treegrid"]');
            assert.ok(grid instanceof dom.window.HTMLElement);

            const content = grid.querySelector(".advanced-tree__content");
            assert.ok(content instanceof dom.window.HTMLElement);
            assert.equal(
                content.style.getPropertyValue("--advanced-tree-grid-columns"),
                "minmax(260px, 320px) 160px 160px 320px"
            );

            const headers = grid.querySelectorAll('[role="columnheader"]');
            const deepRow = getRow(tree.container, "deep");
            const cells = deepRow.querySelectorAll('[role="gridcell"]');
            assert.equal(headers.length, cells.length);
            assert.equal(deepRow.getAttribute("aria-level"), "3");
            const indentation = deepRow.querySelector(".advanced-tree__indentation");
            assert.ok(indentation instanceof dom.window.HTMLElement);
            assert.equal(indentation.style.getPropertyValue("--advanced-tree-indent-level"), "2");
            assert.equal(
                deepRow.querySelector('[aria-colindex="4"]')?.getAttribute("title"),
                "A long label that should remain in one truncated grid cell"
            );
            assert.equal(deepRow.querySelector('[aria-colindex="2"] .advanced-tree__indentation'), null);
            assert.equal(indentation.children.length, 0);

            click(getToggle(tree.container, "root"));
            assert.equal(tree.container.querySelector('[data-tree-node-id="deep"]'), null);
        } finally {
            unmountTree(tree);
        }
    });

    it("keeps the hierarchy header and empty state when there are no roots", () => {
        const tree = mountTree(new TreeEngine(), { layout: "grid" });

        try {
            assert.equal(tree.container.querySelectorAll('[role="columnheader"]').length, 1);
            assert.equal(tree.container.querySelector('[role="status"]')?.textContent, "No tree items to display.");
        } finally {
            unmountTree(tree);
        }
    });
});

describe("TreeView configurable grid columns", () => {
    const records: FlatTreeRecord[] = [
        { id: "root", parentId: null, label: "Battery", expanded: true },
        { id: "child", parentId: "root", label: "Cell" }
    ];

    it("shows the node label in the hierarchy cell when no label column is configured", () => {
        const tree = mountTree(createEngine(records), { layout: "grid" });

        try {
            const hierarchyCell = getRow(tree.container, "root").querySelector(".advanced-tree__hierarchy-cell");
            assert.ok(hierarchyCell?.textContent?.includes("Battery"));
            assert.ok(getRow(tree.container, "child").textContent?.includes("Cell"));
        } finally {
            unmountTree(tree);
        }
    });

    it("renders custom cell content without overriding its accessible name", () => {
        const columns = [
            {
                id: "column-0",
                title: "Actions",
                width: 120,
                getValue: () => "",
                renderCell: (node: { id: string }) => createElement("button", { type: "button" }, `Open ${node.id}`)
            }
        ];
        const tree = mountTree(createEngine(records), { layout: "grid", columns });

        try {
            const cell = getRow(tree.container, "root").querySelector('[aria-colindex="2"]');
            assert.equal(cell?.querySelector("button")?.textContent, "Open root");
            assert.equal(cell?.getAttribute("aria-label"), null);
            assert.equal(cell?.getAttribute("title"), null);
        } finally {
            unmountTree(tree);
        }
    });

    it("does not let conditional cell colors override selected row styling", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root", expanded: true },
            { id: "child", parentId: "root", label: "Child" }
        ]);
        engine.selectNode("root");
        const tree = mountTree(engine, {
            layout: "grid",
            columns: [
                {
                    id: "status",
                    title: "Status",
                    width: 120,
                    getValue: () => "Active",
                    getCellPresentation: () => ({ color: "red", backgroundColor: "pink" })
                }
            ]
        });
        try {
            const selectedCell = getRow(tree.container, "root").querySelector('[aria-colindex="2"]') as HTMLElement;
            const normalCell = getRow(tree.container, "child").querySelector('[aria-colindex="2"]') as HTMLElement;
            assert.equal(selectedCell.classList.contains("advanced-tree__cell--conditional"), false);
            assert.equal(selectedCell.style.backgroundColor, "");
            assert.equal(normalCell.classList.contains("advanced-tree__cell--conditional"), true);
            assert.equal(normalCell.style.backgroundColor, "pink");
        } finally {
            unmountTree(tree);
        }
    });

    it("keeps plain text cells labelled and titled", () => {
        const columns = [
            { id: "column-0", title: "Part", width: 120, getValue: (node: { id: string }) => `P-${node.id}` }
        ];
        const tree = mountTree(createEngine(records), { layout: "grid", columns });

        try {
            const cell = getRow(tree.container, "root").querySelector('[aria-colindex="2"]');
            assert.equal(cell?.textContent, "P-root");
            assert.equal(cell?.getAttribute("aria-label"), "Part: P-root");
            assert.equal(cell?.getAttribute("title"), "P-root");
        } finally {
            unmountTree(tree);
        }
    });

    it("uses safe caption fallbacks and applies wrapping modes to matching cells", () => {
        const tree = mountTree(createEngine(records), {
            layout: "grid",
            columns: [
                { id: "wrapped", title: "  ", width: 120, getValue: () => "A long value", textWrapping: "wrap" },
                { id: "fixed", title: "Code", width: 90, getValue: () => "A long code", textWrapping: "noWrap" }
            ]
        });

        try {
            const headers = [...tree.container.querySelectorAll('[role="columnheader"]')];
            assert.deepEqual(
                headers.map(header => header.textContent),
                ["Level", "Column 1", "Code"]
            );
            const row = getRow(tree.container, "root");
            assert.equal(
                row.querySelector('[aria-colindex="2"]')?.classList.contains("advanced-tree__text--wrap"),
                true
            );
            assert.equal(
                row.querySelector('[aria-colindex="3"]')?.classList.contains("advanced-tree__text--noWrap"),
                true
            );
        } finally {
            unmountTree(tree);
        }
    });

    it("falls back from fixed-height virtualization when wrapping can change row height", () => {
        const records = Array.from({ length: 301 }, (_, index) => ({
            id: `n-${index}`,
            parentId: null,
            label: `N ${index}`
        }));
        const tree = mountTree(createEngine(records), { layout: "grid", showToolbar: false });
        try {
            assert.equal(tree.container.querySelector(".advanced-tree__row--virtual"), null);
            assert.equal(
                tree.container.querySelector(".advanced-tree__viewport")?.getAttribute("aria-rowcount"),
                "302"
            );
        } finally {
            unmountTree(tree);
        }
    });

    it("lets flexible columns share remaining space while fixed columns keep their width", () => {
        const columns = [
            { id: "a", title: "A", width: 120, flexible: true, getValue: () => "" },
            { id: "b", title: "B", width: 90, getValue: () => "" }
        ];
        const tree = mountTree(createEngine(records), { layout: "grid", columns });

        try {
            const content = tree.container.querySelector(".advanced-tree__content");
            assert.ok(content instanceof dom.window.HTMLElement);
            assert.equal(
                content.style.getPropertyValue("--advanced-tree-grid-columns"),
                "minmax(260px, 320px) minmax(120px, 1fr) 90px"
            );
        } finally {
            unmountTree(tree);
        }
    });

    it("lets the hierarchy column fill the row when there are no extra columns, instead of capping it", () => {
        const withoutColumns = mountTree(createEngine(records), { layout: "grid" });
        const withColumns = mountTree(createEngine(records), {
            layout: "grid",
            columns: [{ id: "a", title: "A", width: 120, getValue: () => "" }]
        });

        try {
            const soloContent = withoutColumns.container.querySelector(".advanced-tree__content");
            assert.ok(soloContent instanceof dom.window.HTMLElement);
            assert.equal(soloContent.style.getPropertyValue("--advanced-tree-grid-columns"), "minmax(260px, 1fr)");
            assert.ok(soloContent.classList.contains("advanced-tree__content--single-column"));

            // Once there is at least one real column, the hierarchy column goes back to its normal capped
            // width, same as before this change, and the extra column takes the rest of the row.
            const multiContent = withColumns.container.querySelector(".advanced-tree__content");
            assert.ok(multiContent instanceof dom.window.HTMLElement);
            assert.equal(
                multiContent.style.getPropertyValue("--advanced-tree-grid-columns"),
                "minmax(260px, 320px) 120px"
            );
            assert.equal(multiContent.classList.contains("advanced-tree__content--single-column"), false);
        } finally {
            unmountTree(withoutColumns);
            unmountTree(withColumns);
        }
    });
});
