/* global globalThis */
import { strict as assert } from "node:assert";
import { after, before, describe, it } from "node:test";
import { act, createElement } from "react";
import { createRoot, Root } from "react-dom/client";
import { JSDOM } from "jsdom";
import type { ListValue, ObjectItem } from "mendix";
import type { AdvancedTreeContainerProps } from "../typings/AdvancedTreeProps";

type AdvancedTreeComponent = typeof import("./AdvancedTree").AdvancedTree;

let dom: JSDOM;
let AdvancedTree: AdvancedTreeComponent;
const originalCssLoader = require.extensions[".css"];

before(async () => {
    dom = new JSDOM("<!doctype html><html><body></body></html>");
    Object.defineProperty(globalThis, "window", { configurable: true, value: dom.window });
    Object.defineProperty(globalThis, "document", { configurable: true, value: dom.window.document });
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: dom.window.navigator });
    Object.defineProperty(globalThis, "HTMLElement", { configurable: true, value: dom.window.HTMLElement });
    Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { configurable: true, value: true });
    require.extensions[".css"] = () => undefined;
    AdvancedTree = (await import("./AdvancedTree")).AdvancedTree;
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

const parent: ObjectItem = { id: "parent-guid" as ObjectItem["id"] };
const child: ObjectItem = { id: "child-guid" as ObjectItem["id"] };
const labels: Record<string, string> = { [parent.id]: "Assembly", [child.id]: "Part" };

function createAction(execute: () => void, calls: ObjectItem[]): AdvancedTreeContainerProps["onClick"] {
    return {
        get: (item: ObjectItem) => {
            calls.push(item);
            return { canExecute: true, isExecuting: false, execute };
        }
    } as AdvancedTreeContainerProps["onClick"];
}

function createProps(overrides: Partial<AdvancedTreeContainerProps> = {}): AdvancedTreeContainerProps {
    const dataSource = {
        status: "available",
        offset: 0,
        limit: Number.POSITIVE_INFINITY,
        sortOrder: [],
        filter: undefined,
        items: [parent, child],
        hasMoreItems: false,
        totalCount: 2
    };
    const props = {
        class: "",
        style: undefined,
        dataSource,
        labelAttribute: {
            id: "Inventory.Part.Name",
            get: (item: ObjectItem) => ({ status: "available", value: labels[item.id] })
        },
        hierarchyMode: "association",
        parentAssociation: {
            id: "Inventory.Part_Parent",
            get: (item: ObjectItem) => ({ status: "available", value: item.id === child.id ? parent : undefined })
        },
        nodeIdStrategy: "objectGuid",
        nodeIdAttribute: undefined,
        parentIdAttribute: undefined,
        orphanHandling: "error",
        rootParentId: "",
        headerType: "text",
        customHeader: undefined,
        expandedContent: undefined,
        openNodeWhen: "icon",
        startExpanded: false,
        initialExpandDepth: 0,
        animate: false,
        showIcons: true,
        iconPlacement: "left",
        parentNodeIcon: undefined,
        leafNodeIcon: undefined,
        expandedIcon: undefined,
        collapsedIcon: undefined,
        iconSize: 16,
        iconColor: "",
        iconSpacing: 6,
        showToolbar: false,
        showSearch: false,
        showExpandAll: false,
        showCollapseAll: false,
        searchPlaceholder: "Search nodes...",
        onClick: undefined,
        onDoubleClick: undefined,
        onSelection: undefined,
        onExpand: undefined,
        onCollapse: undefined,
        selectionMode: "single",
        allowDeselection: false,
        selectedNodes: { type: "Single", selection: undefined, setSelection: () => undefined },
        selectedNodeId: { status: "available", readOnly: false, value: undefined, setValue: () => undefined },
        hierarchyCaption: { value: "Assembly" },
        ...overrides
    };
    return props as unknown as AdvancedTreeContainerProps;
}

function mount(props: AdvancedTreeContainerProps): MountedTree {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => root.render(createElement(AdvancedTree, props)));
    return { container, root };
}

function unmount(tree: MountedTree): void {
    act(() => tree.root.unmount());
    tree.container.remove();
}

function getRow(container: HTMLElement, id: string): HTMLElement {
    const row = container.querySelector(`[data-tree-node-id="${id}"]`);
    assert.ok(row instanceof dom.window.HTMLElement);
    return row;
}

describe("Advanced Tree Mendix selection and actions", () => {
    it("preserves legacy custom-header rendering when Labels exist without per-label content", () => {
        const tree = mount(
            createProps({
                headerType: "custom",
                startExpanded: true,
                initialExpandDepth: 1,
                labels: [
                    { caption: "Part ID", labelWidth: "autoFill", size: 150 },
                    { caption: "Description", labelWidth: "manual", size: 240 }
                ],
                customHeader: {
                    get: (item: ObjectItem) =>
                        createElement("span", { className: "custom-header-value" }, `Header ${item.id}`)
                } as unknown as AdvancedTreeContainerProps["customHeader"]
            })
        );

        try {
            const headers = Array.from(tree.container.querySelectorAll('[role="columnheader"]'));
            assert.deepEqual(
                headers.map(header => header.textContent),
                ["Assembly", "Part ID", "Description"]
            );
            assert.equal(tree.container.querySelectorAll(".advanced-tree__custom-header-cell").length, 2);
            assert.equal(tree.container.querySelectorAll(".custom-header-value").length, 2);
            const parentRow = getRow(tree.container, parent.id);
            assert.equal(
                parentRow.querySelector(".advanced-tree__hierarchy-cell")?.textContent?.includes("Assembly"),
                true
            );
            assert.equal(parentRow.querySelectorAll(".advanced-tree__label-cell").length, 0);
            assert.equal(
                parentRow.querySelector(".advanced-tree__custom-header-cell")?.getAttribute("aria-colspan"),
                "2"
            );
        } finally {
            unmount(tree);
        }
    });

    it("renders each configured label widget for its corresponding node source", () => {
        const contentCalls: ObjectItem[] = [];
        const tree = mount(
            createProps({
                labels: [
                    {
                        caption: "Part ID",
                        labelWidth: "autoFill",
                        size: 150,
                        content: {
                            get: (item: ObjectItem) => {
                                contentCalls.push(item);
                                if (item.id === child.id) {
                                    return null;
                                }
                                return createElement(
                                    "span",
                                    { className: "part-cell-value" },
                                    `Part ${item.id}`,
                                    createElement("strong", null, ` child ${item.id}`)
                                );
                            }
                        }
                    },
                    { caption: "Description", labelWidth: "manual", size: 200 }
                ],
                startExpanded: true,
                initialExpandDepth: 1,
                headerType: "custom",
                customHeader: {
                    get: () => createElement("span", { className: "legacy-header-value" }, "Legacy")
                } as unknown as AdvancedTreeContainerProps["customHeader"]
            })
        );

        try {
            const parentRow = getRow(tree.container, parent.id);
            const childRow = getRow(tree.container, child.id);
            assert.equal(parentRow.querySelectorAll(".advanced-tree__label-cell").length, 2);
            assert.equal(childRow.querySelectorAll(".advanced-tree__label-cell").length, 2);
            assert.equal(
                parentRow.querySelector(".part-cell-value")?.textContent,
                `Part ${parent.id} child ${parent.id}`
            );
            assert.equal(childRow.querySelector(".part-cell-value"), null);
            assert.equal(childRow.querySelectorAll(".advanced-tree__cell-content")[0].textContent, "");
            assert.equal(childRow.querySelectorAll(".advanced-tree__label-cell")[0].getAttribute("aria-colindex"), "2");
            assert.deepEqual(new Set(contentCalls.map(item => item.id)), new Set([parent.id, child.id]));
            assert.equal(tree.container.querySelectorAll(".legacy-header-value").length, 0);
            assert.equal(parentRow.querySelectorAll(".advanced-tree__label-cell")[1].textContent, "");
        } finally {
            unmount(tree);
        }
    });

    it("renders configured business-level values and falls back when a value is unavailable", () => {
        const levels: Record<string, string | undefined> = { [parent.id]: "L1" };
        const tree = mount(
            createProps({
                startExpanded: true,
                initialExpandDepth: 1,
                levelAttribute: {
                    id: "Inventory.Part.Level",
                    get: (item: ObjectItem) => ({
                        status: levels[item.id] === undefined ? "unavailable" : "available",
                        value: levels[item.id]
                    })
                } as NonNullable<AdvancedTreeContainerProps["levelAttribute"]>
            })
        );

        try {
            assert.equal(getRow(tree.container, parent.id).querySelector(".advanced-tree__level")?.textContent, "L1");
            assert.equal(getRow(tree.container, child.id).querySelector(".advanced-tree__level")?.textContent, "2");
        } finally {
            unmount(tree);
        }
    });

    it("requests the full list and builds the hierarchy when Mendix publishes the completed datasource", () => {
        const limitChanges: Array<number | undefined> = [];
        const baseDatasource = createProps().dataSource;
        const partialDatasource = {
            ...baseDatasource,
            limit: 1,
            items: [parent],
            hasMoreItems: true,
            setLimit: (limit: number | undefined) => {
                limitChanges.push(limit);
            }
        } as unknown as ListValue;
        const props = createProps({ dataSource: partialDatasource });
        const tree = mount(props);

        try {
            assert.deepEqual(limitChanges, [undefined]);
            assert.match(tree.container.textContent ?? "", /Still loading the complete data set/);

            const completeDatasource = {
                ...partialDatasource,
                limit: undefined as unknown as number,
                items: [parent, child],
                hasMoreItems: false
            } as ListValue;
            act(() => tree.root.render(createElement(AdvancedTree, { ...props, dataSource: completeDatasource })));

            assert.equal(limitChanges.length, 1);
            assert.ok(tree.container.querySelector(`[data-tree-node-id="${parent.id}"]`));
            assert.equal(tree.container.querySelector('[role="status"]'), null);

            act(() => tree.root.render(createElement(AdvancedTree, { ...props, dataSource: completeDatasource })));
            assert.equal(limitChanges.length, 1);
            act(() => tree.container.querySelector<HTMLButtonElement>(".advanced-tree__toggle")?.click());
            assert.ok(tree.container.querySelector(`[data-tree-node-id="${child.id}"]`));
        } finally {
            unmount(tree);
        }
    });

    it("writes the selected ObjectItem and ID and supplies the row context to actions", () => {
        const selectedObjects: unknown[] = [];
        const selectedIds: unknown[] = [];
        const clickContexts: ObjectItem[] = [];
        const selectionContexts: ObjectItem[] = [];
        const doubleClickContexts: ObjectItem[] = [];
        const expandContexts: ObjectItem[] = [];
        const collapseContexts: ObjectItem[] = [];
        const tree = mount(
            createProps({
                selectedNodes: {
                    type: "Single",
                    selection: undefined,
                    setSelection: (value: ObjectItem | undefined) => {
                        selectedObjects.push(value);
                    },
                    setKeepSelection: () => undefined
                } as unknown as AdvancedTreeContainerProps["selectedNodes"],
                selectedNodeId: {
                    status: "available",
                    readOnly: false,
                    value: undefined,
                    setValue: (value: string | undefined) => {
                        selectedIds.push(value);
                    }
                } as unknown as AdvancedTreeContainerProps["selectedNodeId"],
                onClick: createAction(() => undefined, clickContexts),
                onSelection: createAction(() => undefined, selectionContexts),
                onDoubleClick: createAction(() => undefined, doubleClickContexts),
                onExpand: createAction(() => undefined, expandContexts),
                onCollapse: createAction(() => undefined, collapseContexts)
            })
        );

        try {
            act(() => tree.container.querySelector<HTMLButtonElement>(".advanced-tree__toggle")?.click());
            act(() => getRow(tree.container, child.id).click());
            assert.deepEqual(selectedObjects, [child]);
            assert.deepEqual(selectedIds, [child.id]);
            assert.deepEqual(clickContexts, [child]);
            assert.deepEqual(selectionContexts, [child]);

            act(() => {
                getRow(tree.container, parent.id).dispatchEvent(
                    new dom.window.MouseEvent("dblclick", { bubbles: true, cancelable: true })
                );
            });
            assert.deepEqual(doubleClickContexts, [parent]);

            act(() => tree.container.querySelector<HTMLButtonElement>(".advanced-tree__toggle")?.click());
            assert.deepEqual(expandContexts, [parent]);
            act(() => tree.container.querySelector<HTMLButtonElement>(".advanced-tree__toggle")?.click());
            assert.deepEqual(collapseContexts, [parent]);
        } finally {
            unmount(tree);
        }
    });

    it("clears both Mendix selection outputs when the selected row is deselected", () => {
        const selectionUpdates: unknown[] = [];
        const idUpdates: unknown[] = [];
        let currentSelection: ObjectItem | undefined;
        let currentId: string | undefined;
        const tree = mount(
            createProps({
                allowDeselection: true,
                selectedNodes: {
                    type: "Single",
                    get selection() {
                        return currentSelection;
                    },
                    setSelection: (value: ObjectItem | undefined) => {
                        currentSelection = value;
                        selectionUpdates.push(value);
                    },
                    setKeepSelection: () => undefined
                } as unknown as AdvancedTreeContainerProps["selectedNodes"],
                selectedNodeId: {
                    status: "available",
                    readOnly: false,
                    get value() {
                        return currentId;
                    },
                    setValue: (value: string | undefined) => {
                        currentId = value;
                        idUpdates.push(value);
                    }
                } as unknown as AdvancedTreeContainerProps["selectedNodeId"]
            })
        );

        try {
            act(() => getRow(tree.container, parent.id).click());
            act(() => getRow(tree.container, parent.id).click());
            assert.deepEqual(selectionUpdates, [parent, undefined]);
            assert.deepEqual(idUpdates, [parent.id, undefined]);
        } finally {
            unmount(tree);
        }
    });

    it("runs On deselection (not On selection) when a selected row is deselected", () => {
        const selected: ObjectItem[] = [];
        const deselected: ObjectItem[] = [];
        let currentSelection: ObjectItem | undefined;
        const tree = mount(
            createProps({
                allowDeselection: true,
                selectedNodes: {
                    type: "Single",
                    get selection() {
                        return currentSelection;
                    },
                    setSelection: (value: ObjectItem | undefined) => {
                        currentSelection = value;
                    },
                    setKeepSelection: () => undefined
                } as unknown as AdvancedTreeContainerProps["selectedNodes"],
                onSelection: createAction(() => undefined, selected),
                onDeselection: createAction(() => undefined, deselected)
            })
        );
        try {
            act(() => getRow(tree.container, parent.id).click());
            act(() => getRow(tree.container, parent.id).click());
            assert.deepEqual(selected, [parent]);
            assert.deepEqual(deselected, [parent]);
        } finally {
            unmount(tree);
        }
    });

    it("keeps a selection action requested while the previous one is still executing and runs it afterwards", () => {
        let executeCount = 0;
        const makeAction = (isExecuting: boolean): AdvancedTreeContainerProps["onSelection"] =>
            ({
                get: () => ({
                    canExecute: true,
                    isExecuting,
                    execute: () => {
                        executeCount++;
                    }
                })
            } as unknown as AdvancedTreeContainerProps["onSelection"]);
        const props = createProps({ onSelection: makeAction(true) });
        const tree = mount(props);
        try {
            act(() => getRow(tree.container, parent.id).click());
            assert.equal(executeCount, 0);
            act(() => tree.root.render(createElement(AdvancedTree, { ...props, onSelection: makeAction(false) })));
            assert.equal(executeCount, 1);
            act(() => tree.root.render(createElement(AdvancedTree, { ...props, onSelection: makeAction(false) })));
            assert.equal(executeCount, 1);
        } finally {
            unmount(tree);
        }
    });

    it("does not let a synchronous Mendix action error escape the interaction", () => {
        let executeCount = 0;
        let loggedCount = 0;
        const originalConsoleError = console.error;
        console.error = () => {
            loggedCount++;
        };
        const tree = mount(
            createProps({
                onClick: {
                    get: () => ({
                        canExecute: true,
                        isExecuting: false,
                        execute: () => {
                            executeCount++;
                            throw new Error("Action failed");
                        }
                    })
                } as unknown as AdvancedTreeContainerProps["onClick"]
            })
        );

        try {
            assert.doesNotThrow(() => act(() => getRow(tree.container, parent.id).click()));
            assert.equal(executeCount, 1);
            assert.equal(loggedCount, 1);
        } finally {
            console.error = originalConsoleError;
            unmount(tree);
        }
    });
});
