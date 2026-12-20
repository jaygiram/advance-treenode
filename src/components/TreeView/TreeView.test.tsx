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
    dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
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
        const tree = mountTree(engine, { layout: "grid", animate: false });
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
        const tree = mountTree(engine, { layout: "grid", animate: false });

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

    it("keeps cell widget clicks and double-clicks from triggering tree-row actions", () => {
        const engine = createEngine([{ id: "root", parentId: null, label: "Root" }]);
        const clicked: string[] = [];
        const doubleClicked: string[] = [];
        const tree = mountTree(engine, {
            layout: "grid",
            labels: [{ id: "part", caption: "Part", width: 120, flexible: true, hasContent: true }],
            renderLabelContent: () =>
                createElement("button", { className: "cell-widget-button", type: "button" }, "Cell action"),
            onNodeClick: (node: { id: string }) => clicked.push(node.id),
            onNodeDoubleClick: (node: { id: string }) => doubleClicked.push(node.id)
        });

        try {
            const button = tree.container.querySelector(".cell-widget-button");
            assert.ok(button instanceof dom.window.HTMLButtonElement);
            click(button);
            act(() => {
                button.dispatchEvent(new dom.window.MouseEvent("dblclick", { bubbles: true, cancelable: true }));
            });
            assert.deepEqual(clicked, []);
            assert.deepEqual(doubleClicked, []);
        } finally {
            unmountTree(tree);
        }
    });

    describe("row-wide selection", () => {
        const gridLabels = [{ id: "part", caption: "Part", width: 120, flexible: true, hasContent: true }];
        const twoRoots = [
            { id: "a", parentId: null, label: "A" },
            { id: "b", parentId: null, label: "B" }
        ];

        it("selects the row when a data cell, the level or the header text is clicked", () => {
            const engine = createEngine(twoRoots);
            const tree = mountTree(engine, {
                layout: "grid",
                labels: gridLabels,
                renderLabelContent: (_label: unknown, node: { id: string }) =>
                    createElement("span", { className: "plain-cell" }, `cell ${node.id}`)
            });
            try {
                click(getRow(tree.container, "a").querySelector(".plain-cell") as HTMLElement);
                assert.deepEqual(Array.from(engine.getState().selectedNodeIds), ["a"]);
                click(getRow(tree.container, "b").querySelector(".advanced-tree__level") as HTMLElement);
                assert.deepEqual(Array.from(engine.getState().selectedNodeIds), ["b"]);
                click(getRow(tree.container, "a").querySelector(".advanced-tree__custom-header") as HTMLElement);
                assert.deepEqual(Array.from(engine.getState().selectedNodeIds), ["a"]);
            } finally {
                unmountTree(tree);
            }
        });

        it("selects the row when a Mendix container with its own On click (div role=button) is clicked, and still runs that click", () => {
            const engine = createEngine(twoRoots);
            let containerClicks = 0;
            const tree = mountTree(engine, {
                layout: "grid",
                labels: gridLabels,
                renderLabelContent: () =>
                    createElement(
                        "div",
                        { className: "mx-container", role: "button", tabIndex: 0, onClick: () => containerClicks++ },
                        createElement("span", { className: "inner" }, "x")
                    )
            });
            try {
                click(getRow(tree.container, "a").querySelector(".inner") as HTMLElement);
                assert.deepEqual(Array.from(engine.getState().selectedNodeIds), ["a"]);
                assert.equal(containerClicks, 1);
            } finally {
                unmountTree(tree);
            }
        });

        it("does not select when the click lands on an element opted out with advanced-tree-ignore-click", () => {
            const engine = createEngine(twoRoots);
            const tree = mountTree(engine, {
                layout: "grid",
                labels: gridLabels,
                renderLabelContent: () => createElement("span", { className: "advanced-tree-ignore-click" }, "skip")
            });
            try {
                click(getRow(tree.container, "a").querySelector(".advanced-tree-ignore-click") as HTMLElement);
                assert.equal(engine.getState().selectedNodeIds.size, 0);
            } finally {
                unmountTree(tree);
            }
        });

        it("does not toggle selection a second time on the 2nd click of a double-click", () => {
            const engine = createEngine(twoRoots);
            const tree = mountTree(engine, { layout: "grid", allowDeselection: true });
            try {
                const row = getRow(tree.container, "a");
                act(() => {
                    row.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true, detail: 1 }));
                    row.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true, detail: 2 }));
                });
                assert.deepEqual(Array.from(engine.getState().selectedNodeIds), ["a"]);
            } finally {
                unmountTree(tree);
            }
        });

        it("lets Ctrl/Cmd+click deselect even when Allow deselection is off", () => {
            const engine = createEngine(twoRoots);
            const tree = mountTree(engine, { layout: "grid", allowDeselection: false });
            try {
                const row = getRow(tree.container, "a");
                click(row);
                click(row);
                assert.deepEqual(Array.from(engine.getState().selectedNodeIds), ["a"]);
                act(() => {
                    row.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true, ctrlKey: true }));
                });
                assert.equal(engine.getState().selectedNodeIds.size, 0);
            } finally {
                unmountTree(tree);
            }
        });
    });

    describe("controlled selection", () => {
        const records = [
            { id: "a", parentId: null, label: "A" },
            { id: "b", parentId: null, label: "B" }
        ];

        it("derives highlighting from the selectedNodeIds prop and reports requested changes without mutating the engine", () => {
            const engine = createEngine(records);
            const changes: Array<{ nodeIds: string[]; type: string; node: string }> = [];
            const tree = mountTree(engine, {
                layout: "grid",
                selectedNodeIds: new Set(["a"]),
                onSelectionChange: (change: { nodeIds: string[]; type: string; node: { id: string } }) =>
                    changes.push({ nodeIds: change.nodeIds, type: change.type, node: change.node.id })
            });
            try {
                assert.equal(getRow(tree.container, "a").getAttribute("aria-selected"), "true");
                assert.equal(getRow(tree.container, "b").getAttribute("aria-selected"), "false");
                click(getRow(tree.container, "b"));
                assert.deepEqual(changes, [{ nodeIds: ["b"], type: "select", node: "b" }]);
                assert.equal(engine.getState().selectedNodeIds.size, 0);
                assert.equal(getRow(tree.container, "a").getAttribute("aria-selected"), "true");
            } finally {
                unmountTree(tree);
            }
        });

        it("builds rapid clicks on the last requested selection before the prop catches up (multiple mode)", () => {
            const engine = createEngine(records);
            const changes: string[][] = [];
            const tree = mountTree(engine, {
                layout: "grid",
                selectionMode: "multiple",
                selectedNodeIds: new Set<string>(),
                onSelectionChange: (change: { nodeIds: string[] }) => changes.push(change.nodeIds)
            });
            try {
                click(getRow(tree.container, "a"));
                click(getRow(tree.container, "b"));
                assert.deepEqual(changes, [["a"], ["a", "b"]]);
            } finally {
                unmountTree(tree);
            }
        });

        it("reports a deselect with the remaining selection", () => {
            const engine = createEngine(records);
            const changes: Array<{ nodeIds: string[]; type: string }> = [];
            const tree = mountTree(engine, {
                layout: "grid",
                allowDeselection: true,
                selectedNodeIds: new Set(["a"]),
                onSelectionChange: (change: { nodeIds: string[]; type: string }) => changes.push(change)
            });
            try {
                click(getRow(tree.container, "a"));
                assert.deepEqual(
                    changes.map(change => [change.nodeIds, change.type]),
                    [[[], "deselect"]]
                );
            } finally {
                unmountTree(tree);
            }
        });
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

    it("anchors Expand All / Collapse All to the configured side of the toolbar, regardless of DOM wrapping", () => {
        const records: FlatTreeRecord[] = [{ id: "root", parentId: null, label: "Root" }];

        const right = mountTree(createEngine(records), {
            layout: "grid",
            showToolbar: true,
            toolbarActionsPosition: "right"
        });
        const left = mountTree(createEngine(records), {
            layout: "grid",
            showToolbar: true,
            toolbarActionsPosition: "left"
        });

        try {
            // "right" (the default): the actions group comes after the search field in the toolbar, and
            // is the toolbar's last child, which is what the CSS fix keys off of to anchor it to the end
            // of whichever line it ends up on.
            const rightToolbar = right.container.querySelector(".advanced-tree__toolbar");
            const rightChildren = Array.from(rightToolbar?.children ?? []);
            assert.ok(rightChildren[0]?.classList.contains("advanced-tree__search"));
            assert.ok(rightChildren[1]?.classList.contains("advanced-tree__toolbar-actions"));
            assert.equal(rightToolbar?.lastElementChild, rightChildren[1]);

            // "left": the actions group comes first instead, so it anchors to the start edge.
            const leftToolbar = left.container.querySelector(".advanced-tree__toolbar");
            const leftChildren = Array.from(leftToolbar?.children ?? []);
            assert.ok(leftChildren[0]?.classList.contains("advanced-tree__toolbar-actions"));
            assert.ok(leftChildren[1]?.classList.contains("advanced-tree__search"));

            // Either way, both buttons are still present and functional.
            for (const tree of [right, left]) {
                const buttons = Array.from(tree.container.querySelectorAll("button")).map(button => button.textContent);
                assert.ok(buttons.includes("Expand all"));
                assert.ok(buttons.includes("Collapse all"));
            }
        } finally {
            unmountTree(right);
            unmountTree(left);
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

    it("keeps hierarchy indentation in the first cell and shares label tracks across rows", () => {
        const engine = createEngine([
            { id: "root", parentId: null, label: "Root", expanded: true },
            { id: "branch", parentId: "root", label: "Branch", expanded: true },
            {
                id: "deep",
                parentId: "branch",
                label: "A long label that should remain in one truncated grid cell"
            }
        ]);
        const labels = [
            { id: "node-id", caption: "Node ID", width: 120, flexible: true },
            {
                id: "parent-id",
                caption: "Parent ID",
                width: 160,
                flexible: false
            },
            { id: "label", caption: "Description", width: 120, flexible: true }
        ];
        const tree = mountTree(engine, { layout: "grid", labels });

        try {
            const grid = tree.container.querySelector('[role="treegrid"]');
            assert.ok(grid instanceof dom.window.HTMLElement);

            const content = grid.querySelector(".advanced-tree__content");
            assert.ok(content instanceof dom.window.HTMLElement);
            const gridTemplate = content.style.getPropertyValue("--advanced-tree-grid-columns");
            assert.equal(gridTemplate, "280px minmax(120px, 1fr) 160px minmax(120px, 1fr)");

            const headers = grid.querySelectorAll('[role="columnheader"]');
            assert.deepEqual(
                Array.from(headers, header => header.textContent),
                ["Level", "Node ID", "Parent ID", "Description"]
            );
            const deepRow = getRow(tree.container, "deep");
            const cells = deepRow.querySelectorAll('[role="gridcell"]');
            assert.equal(headers.length, 4);
            assert.equal(cells.length, 4);
            assert.equal(deepRow.getAttribute("aria-level"), "3");
            const indentation = deepRow.querySelector(".advanced-tree__indentation");
            assert.ok(indentation instanceof dom.window.HTMLElement);
            assert.equal(indentation.style.getPropertyValue("--advanced-tree-indent-level"), "2");
            assert.equal(indentation.children.length, 0);

            click(getToggle(tree.container, "root"));
            assert.equal(tree.container.querySelector('[data-tree-node-id="deep"]'), null);
            assert.equal(content.style.getPropertyValue("--advanced-tree-grid-columns"), gridTemplate);
            assert.deepEqual(
                Array.from(headers, header => header.getAttribute("style")),
                [null, "grid-column: 2;", "grid-column: 3;", "grid-column: 4;"]
            );
            click(getToggle(tree.container, "root"));
            assert.ok(tree.container.querySelector('[data-tree-node-id="deep"]'));
            assert.equal(content.style.getPropertyValue("--advanced-tree-grid-columns"), gridTemplate);
            assert.equal(getRow(tree.container, "deep").querySelectorAll('[role="gridcell"]').length, 4);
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

describe("TreeView header-only grid labels", () => {
    const records: FlatTreeRecord[] = [
        { id: "root", parentId: null, label: "Battery", expanded: true },
        { id: "child", parentId: "root", label: "Cell" }
    ];

    it("shows the node label in the hierarchy cell when no labels are configured", () => {
        const tree = mountTree(createEngine(records), { layout: "grid" });

        try {
            const hierarchyCell = getRow(tree.container, "root").querySelector(".advanced-tree__hierarchy-cell");
            assert.ok(hierarchyCell?.textContent?.includes("Battery"));
            assert.ok(getRow(tree.container, "child").textContent?.includes("Cell"));
        } finally {
            unmountTree(tree);
        }
    });

    it("preserves spanning legacy headers when labels have no per-column content", () => {
        for (const count of [1, 3, 8, 13]) {
            const labels = Array.from({ length: count }, (_, index) => ({
                id: `label-${index}`,
                caption: `Header ${index + 1}`,
                width: index === 1 ? 220 : 120,
                flexible: index !== 1
            }));
            const tree = mountTree(createEngine(records), {
                layout: "grid",
                hierarchyColumnTitle: "TREE / LEVEL",
                labels,
                renderNodeHeader: (node: { id: string }) =>
                    node.id === "root"
                        ? createElement("span", { className: "custom-header-value" }, "Configured widget value")
                        : null
            });

            try {
                const headers = Array.from(tree.container.querySelectorAll('[role="columnheader"]'));
                assert.deepEqual(
                    headers.map(header => header.textContent),
                    ["TREE / LEVEL", ...labels.map(label => label.caption)]
                );
                assert.equal(headers.length, count + 1);
                assert.equal(headers[1].getAttribute("style"), "grid-column: 2;");

                const content = tree.container.querySelector(".advanced-tree__content");
                assert.ok(content instanceof dom.window.HTMLElement);
                const gridTemplate = content.style.getPropertyValue("--advanced-tree-grid-columns");
                if (count > 1) {
                    assert.match(gridTemplate, /220px/);
                }
                assert.match(gridTemplate, /minmax\(120px, 1fr\)/);

                const row = getRow(tree.container, "root");
                const hierarchyCell = row.querySelector(".advanced-tree__hierarchy-cell");
                const customHeaderCells = row.querySelectorAll(".advanced-tree__custom-header-cell");
                assert.ok(hierarchyCell?.textContent?.includes("Battery"));
                assert.equal(customHeaderCells.length, 1);
                assert.equal(customHeaderCells[0].getAttribute("style"), `grid-column: 2 / span ${count};`);
                assert.equal(customHeaderCells[0].textContent, "Configured widget value");
                assert.equal(row.querySelectorAll(".advanced-tree__label-cell").length, 0);
                assert.equal(row.querySelectorAll('[data-advanced-tree-node-header="true"]').length, 1);
                const childRow = getRow(tree.container, "child");
                assert.equal(childRow.querySelectorAll(".advanced-tree__custom-header-cell").length, 1);
                assert.equal(childRow.querySelectorAll(".advanced-tree__label-cell").length, 0);
                assert.equal(childRow.querySelector(".advanced-tree__custom-header-cell")?.textContent, "");
            } finally {
                unmountTree(tree);
            }
        }
    });

    it("renders empty grid cells when labels have neither content nor a legacy header", () => {
        const labels = ["Part ID", "Description", "Status"].map((caption, index) => ({
            id: `label-${index}`,
            caption,
            width: 120,
            flexible: true
        }));
        const tree = mountTree(createEngine(records), { layout: "grid", labels });

        try {
            const row = getRow(tree.container, "root");
            assert.equal(row.querySelectorAll(".advanced-tree__label-cell").length, labels.length);
            assert.equal(row.querySelectorAll(".advanced-tree__cell-content").length, labels.length);
            assert.equal(row.querySelector(".advanced-tree__custom-header-cell"), null);
        } finally {
            unmountTree(tree);
        }
    });

    it("renders business-level strings at each hierarchy depth and retains numeric fallback", () => {
        const engine = createEngine([
            { id: "n1", parentId: null, label: "Assembly" },
            { id: "n2", parentId: "n1", label: "Subassembly" },
            { id: "n3", parentId: "n2", label: "Nested part" },
            { id: "n4", parentId: "n3", label: "Component" }
        ]);
        engine.expandToDepth(4);
        const levels = new Map([
            ["n1", "L1"],
            ["n2", "L2"],
            ["n3", "L2.1"],
            ["n4", "L3"]
        ]);
        const tree = mountTree(engine, {
            layout: "grid",
            renderHierarchyLevel: (node: { id: string }) => levels.get(node.id)
        });

        try {
            Array.from(levels).forEach(([nodeId, level]) => {
                assert.equal(getRow(tree.container, nodeId).querySelector(".advanced-tree__level")?.textContent, level);
            });
            const fallbackEngine = createEngine([{ id: "root", parentId: null, label: "Root" }]);
            const fallbackTree = mountTree(fallbackEngine, { layout: "grid" });
            try {
                assert.equal(
                    getRow(fallbackTree.container, "root").querySelector(".advanced-tree__level")?.textContent,
                    "1"
                );
            } finally {
                unmountTree(fallbackTree);
            }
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

    it("fills the hierarchy track only when there are no labels", () => {
        const withoutLabels = mountTree(createEngine(records), { layout: "grid" });
        const withLabels = mountTree(createEngine(records), {
            layout: "grid",
            labels: [{ id: "a", caption: "Part ID", width: 120, flexible: true }]
        });

        try {
            const soloContent = withoutLabels.container.querySelector(".advanced-tree__content");
            assert.ok(soloContent instanceof dom.window.HTMLElement);
            assert.equal(soloContent.style.getPropertyValue("--advanced-tree-grid-columns"), "280px");
            assert.ok(soloContent.classList.contains("advanced-tree__content--single-column"));

            const multiContent = withLabels.container.querySelector(".advanced-tree__content");
            assert.ok(multiContent instanceof dom.window.HTMLElement);
            assert.equal(
                multiContent.style.getPropertyValue("--advanced-tree-grid-columns"),
                "280px minmax(120px, 1fr)"
            );
            assert.equal(multiContent.classList.contains("advanced-tree__content--single-column"), false);
        } finally {
            unmountTree(withoutLabels);
            unmountTree(withLabels);
        }
    });
});

describe("TreeView independent checkboxes and hierarchy resizing", () => {
    const checkboxRecords: readonly FlatTreeRecord[] = [
        { id: "root", parentId: null, label: "Root", disabled: false, expanded: true },
        { id: "child", parentId: "root", label: "Child", disabled: false },
        { id: "disabled", parentId: null, label: "Disabled", disabled: true }
    ];

    it("checks nodes independently without changing row selection or expansion", () => {
        const engine = createEngine(checkboxRecords);
        const checkedChanges: Array<{ nodeIds: string[]; checked: boolean }> = [];
        let selectionChanges = 0;
        let expansionChanges = 0;
        const tree = mountTree(engine, {
            layout: "grid",
            showIcons: false,
            checkedNodeIds: new Set(),
            selectedNodeIds: new Set(["root"]),
            onCheckedChange: (change: { nodeIds: string[]; checked: boolean }) => checkedChanges.push(change),
            onSelectionChange: () => {
                selectionChanges++;
            },
            onNodeExpand: () => {
                expansionChanges++;
            }
        });

        try {
            const rootCheckbox = getRow(tree.container, "root").querySelector(
                ".advanced-tree__checkbox"
            ) as HTMLInputElement;
            const childCheckbox = getRow(tree.container, "child").querySelector(
                ".advanced-tree__checkbox"
            ) as HTMLInputElement;
            click(rootCheckbox);
            click(childCheckbox);

            assert.deepEqual(
                checkedChanges.map(change => change.nodeIds),
                [["root"], ["root", "child"]]
            );
            assert.equal(selectionChanges, 0);
            assert.equal(expansionChanges, 0);

            const disabledCheckbox = getRow(tree.container, "disabled").querySelector(
                ".advanced-tree__checkbox"
            ) as HTMLInputElement;
            assert.equal(disabledCheckbox.disabled, true);
            click(disabledCheckbox);
            assert.equal(checkedChanges.length, 2);
        } finally {
            unmountTree(tree);
        }
    });

    it("reflects external checked-node updates and unchecks independently", () => {
        const engine = createEngine(checkboxRecords);
        const tree = mountTree(engine, {
            layout: "grid",
            showIcons: false,
            checkedNodeIds: new Set(["root"])
        });

        try {
            const rootCheckbox = getRow(tree.container, "root").querySelector(
                ".advanced-tree__checkbox"
            ) as HTMLInputElement;
            const childCheckbox = getRow(tree.container, "child").querySelector(
                ".advanced-tree__checkbox"
            ) as HTMLInputElement;
            assert.equal(rootCheckbox.checked, true);
            assert.equal(childCheckbox.checked, false);

            act(() => {
                tree.root.render(
                    createElement(TreeViewComponent, {
                        engine,
                        layout: "grid",
                        showIcons: false,
                        checkedNodeIds: new Set(["child"])
                    })
                );
            });
            assert.equal(rootCheckbox.checked, false);
            assert.equal(childCheckbox.checked, true);
        } finally {
            unmountTree(tree);
        }
    });

    it("uses 280px initially and clamps drag widths to configured bounds", () => {
        const engine = createEngine(checkboxRecords);
        const storageKey = "advanced-tree:test-resize:hierarchy-width";
        dom.window.localStorage.removeItem(storageKey);
        const tree = mountTree(engine, {
            layout: "grid",
            hierarchyColumnStorageKey: storageKey,
            hierarchyColumnDefaultWidth: 280,
            hierarchyColumnMinWidth: 180,
            hierarchyColumnMaxWidth: 600
        });

        try {
            const content = tree.container.querySelector(".advanced-tree__content");
            assert.ok(content instanceof dom.window.HTMLElement);
            assert.equal(content.style.getPropertyValue("--advanced-tree-grid-columns").split(" ")[0], "280px");

            const handle = tree.container.querySelector(".advanced-tree__hierarchy-resize") as HTMLButtonElement;
            act(() => {
                handle.dispatchEvent(
                    new dom.window.MouseEvent("mousedown", { bubbles: true, clientX: 280, cancelable: true })
                );
                dom.window.dispatchEvent(
                    new dom.window.MouseEvent("pointermove", { bubbles: true, clientX: 100, cancelable: true })
                );
                dom.window.dispatchEvent(
                    new dom.window.MouseEvent("pointerup", { bubbles: true, clientX: 100, cancelable: true })
                );
            });
            assert.equal(content.style.getPropertyValue("--advanced-tree-grid-columns").split(" ")[0], "180px");
            assert.equal(dom.window.localStorage.getItem(storageKey), "180");

            act(() => {
                handle.dispatchEvent(
                    new dom.window.MouseEvent("mousedown", { bubbles: true, clientX: 180, cancelable: true })
                );
                dom.window.dispatchEvent(
                    new dom.window.MouseEvent("pointermove", { bubbles: true, clientX: 700, cancelable: true })
                );
                dom.window.dispatchEvent(
                    new dom.window.MouseEvent("pointerup", { bubbles: true, clientX: 700, cancelable: true })
                );
            });
            assert.equal(content.style.getPropertyValue("--advanced-tree-grid-columns").split(" ")[0], "600px");
            assert.equal(dom.window.localStorage.getItem(storageKey), "600");
        } finally {
            unmountTree(tree);
        }
    });

    it("restores valid widths and safely ignores invalid or separate instance values", () => {
        const engine = createEngine(checkboxRecords);
        const firstKey = "advanced-tree:first:hierarchy-width";
        const secondKey = "advanced-tree:second:hierarchy-width";
        dom.window.localStorage.setItem(firstKey, "420");
        dom.window.localStorage.setItem(secondKey, "not-a-width");

        const first = mountTree(engine, {
            layout: "grid",
            hierarchyColumnStorageKey: firstKey,
            persistHierarchyColumnWidth: true
        });
        const second = mountTree(engine, {
            layout: "grid",
            hierarchyColumnStorageKey: secondKey,
            persistHierarchyColumnWidth: true
        });

        try {
            const firstContent = first.container.querySelector(".advanced-tree__content");
            const secondContent = second.container.querySelector(".advanced-tree__content");
            assert.ok(firstContent instanceof dom.window.HTMLElement);
            assert.ok(secondContent instanceof dom.window.HTMLElement);
            assert.equal(firstContent.style.getPropertyValue("--advanced-tree-grid-columns").split(" ")[0], "420px");
            assert.equal(secondContent.style.getPropertyValue("--advanced-tree-grid-columns").split(" ")[0], "280px");
        } finally {
            unmountTree(first);
            unmountTree(second);
        }
    });
});

describe("TreeView checkbox visibility, editability and events", () => {
    const records: readonly FlatTreeRecord[] = [
        { id: "a", parentId: null, label: "Alpha", disabled: false },
        { id: "b", parentId: null, label: "Beta", disabled: false },
        { id: "c", parentId: null, label: "Gamma", disabled: false }
    ];
    const stateById: Record<string, { visible: boolean; editable: boolean; readOnlyStyle: "control" | "text" }> = {
        a: { visible: true, editable: true, readOnlyStyle: "control" },
        b: { visible: false, editable: true, readOnlyStyle: "control" },
        c: { visible: true, editable: false, readOnlyStyle: "text" }
    };

    it("hides, keeps aligned, and renders read-only checkboxes per node", () => {
        const tree = mountTree(createEngine(records), {
            layout: "grid",
            showIcons: false,
            checkedNodeIds: new Set(["c"]),
            getCheckboxState: (node: { id: string }) => stateById[node.id]
        });

        try {
            assert.ok(getRow(tree.container, "a").querySelector("input.advanced-tree__checkbox"));
            // Hidden: no input, but a placeholder keeps the columns aligned.
            assert.equal(getRow(tree.container, "b").querySelector("input.advanced-tree__checkbox"), null);
            assert.ok(getRow(tree.container, "b").querySelector(".advanced-tree__checkbox-placeholder"));
            // Read-only as text: shows Yes/No instead of a control.
            assert.equal(getRow(tree.container, "c").querySelector("input.advanced-tree__checkbox"), null);
            assert.equal(
                getRow(tree.container, "c").querySelector(".advanced-tree__checkbox-text")?.textContent,
                "Yes"
            );
        } finally {
            unmountTree(tree);
        }
    });

    it("renders a read-only checkbox as a disabled control and ignores changes to it", () => {
        const changes: string[] = [];
        const tree = mountTree(createEngine(records), {
            layout: "grid",
            showIcons: false,
            checkedNodeIds: new Set(),
            getCheckboxState: () => ({ visible: true, editable: false, readOnlyStyle: "control" }),
            onCheckedChange: (change: { node: { id: string } }) => changes.push(change.node.id)
        });

        try {
            const checkbox = getRow(tree.container, "a").querySelector("input.advanced-tree__checkbox");
            assert.ok(checkbox instanceof dom.window.HTMLInputElement);
            assert.equal(checkbox.disabled, true);
            click(checkbox);
            assert.deepEqual(changes, []);
        } finally {
            unmountTree(tree);
        }
    });

    it("reports checkbox enter and leave for the node whose checkbox gained or lost focus", () => {
        const events: string[] = [];
        const tree = mountTree(createEngine(records), {
            layout: "grid",
            showIcons: false,
            checkedNodeIds: new Set(),
            onCheckboxFocus: (node: { id: string }) => events.push(`enter:${node.id}`),
            onCheckboxBlur: (node: { id: string }) => events.push(`leave:${node.id}`)
        });

        try {
            const first = getRow(tree.container, "a").querySelector("input.advanced-tree__checkbox");
            const second = getRow(tree.container, "b").querySelector("input.advanced-tree__checkbox");
            assert.ok(first instanceof dom.window.HTMLInputElement);
            assert.ok(second instanceof dom.window.HTMLInputElement);
            focus(first);
            focus(second);
            assert.deepEqual(events, ["enter:a", "leave:a", "enter:b"]);
        } finally {
            unmountTree(tree);
        }
    });
});

describe("TreeView toolbar title and height modes", () => {
    const records: readonly FlatTreeRecord[] = [
        { id: "a", parentId: null, label: "Alpha", disabled: false },
        { id: "b", parentId: null, label: "Beta", disabled: false }
    ];

    it("shows the title at the start of the toolbar, even with no other controls", () => {
        const tree = mountTree(createEngine(records), {
            layout: "grid",
            showSearch: false,
            showExpandAll: false,
            showCollapseAll: false,
            toolbarTitle: "  Bill of materials  "
        });

        try {
            const title = tree.container.querySelector(".advanced-tree__toolbar > .advanced-tree__toolbar-title");
            assert.equal(title?.textContent, "Bill of materials");
            assert.equal(tree.container.querySelector(".advanced-tree__toolbar")?.firstElementChild, title);
        } finally {
            unmountTree(tree);
        }
    });

    it("renders no toolbar when the title is empty and all controls are off", () => {
        const tree = mountTree(createEngine(records), {
            layout: "grid",
            showSearch: false,
            showExpandAll: false,
            showCollapseAll: false,
            toolbarTitle: "   "
        });

        try {
            assert.equal(tree.container.querySelector(".advanced-tree__toolbar"), null);
        } finally {
            unmountTree(tree);
        }
    });

    it("maps each height mode to CSS variables on the grid root", () => {
        const cases: Array<[string, string | undefined, Record<string, string | null>, boolean]> = [
            [
                "maxHeight",
                "400px",
                { "--advanced-tree-grid-max-height": "400px", "--advanced-tree-grid-height": null },
                false
            ],
            [
                "auto",
                undefined,
                { "--advanced-tree-grid-max-height": "none", "--advanced-tree-grid-height": null },
                false
            ],
            [
                "fixed",
                "60vh",
                { "--advanced-tree-grid-max-height": "none", "--advanced-tree-grid-height": "60vh" },
                false
            ],
            ["fill", undefined, { "--advanced-tree-grid-max-height": "none", "--advanced-tree-height": "100%" }, true]
        ];

        for (const [heightMode, height, expected, fill] of cases) {
            const tree = mountTree(createEngine(records), { layout: "grid", heightMode, height });
            try {
                const root = tree.container.querySelector<HTMLElement>(".advanced-tree__grid");
                assert.ok(root);
                for (const [name, value] of Object.entries(expected)) {
                    assert.equal(root.style.getPropertyValue(name) || null, value, `${heightMode} ${name}`);
                }
                assert.equal(root.classList.contains("advanced-tree__grid--fill"), fill, `${heightMode} fill class`);
            } finally {
                unmountTree(tree);
            }
        }
    });
});
