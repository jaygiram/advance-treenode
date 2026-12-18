/* global globalThis */
import { strict as assert } from "node:assert";
import { after, before, describe, it } from "node:test";
import { act, createElement } from "react";
import { createRoot, Root } from "react-dom/client";
import { JSDOM } from "jsdom";
import type { AdvancedTreePreviewProps, LabelsPreviewType } from "../typings/AdvancedTreeProps";
import { getPreview } from "./AdvancedTree.editorConfig";
import { preview } from "./AdvancedTree.editorPreview";

let dom: JSDOM;
let originalWindow: typeof globalThis.window | undefined;
let originalDocument: typeof globalThis.document | undefined;
let originalHTMLElement: typeof globalThis.HTMLElement | undefined;

before(() => {
    originalWindow = globalThis.window;
    originalDocument = globalThis.document;
    originalHTMLElement = globalThis.HTMLElement;
    dom = new JSDOM("<!doctype html><html><body></body></html>");
    Object.defineProperty(globalThis, "window", { configurable: true, value: dom.window });
    Object.defineProperty(globalThis, "document", { configurable: true, value: dom.window.document });
    Object.defineProperty(globalThis, "HTMLElement", { configurable: true, value: dom.window.HTMLElement });
    Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { configurable: true, value: true });
});

after(() => {
    dom.window.close();
    if (originalWindow === undefined) {
        delete (globalThis as { window?: typeof globalThis.window }).window;
    } else {
        Object.defineProperty(globalThis, "window", { configurable: true, value: originalWindow });
    }
    if (originalDocument === undefined) {
        delete (globalThis as { document?: typeof globalThis.document }).document;
    } else {
        Object.defineProperty(globalThis, "document", { configurable: true, value: originalDocument });
    }
    if (originalHTMLElement === undefined) {
        delete (globalThis as { HTMLElement?: typeof globalThis.HTMLElement }).HTMLElement;
    } else {
        Object.defineProperty(globalThis, "HTMLElement", { configurable: true, value: originalHTMLElement });
    }
    delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
});

interface MountedPreview {
    container: HTMLDivElement;
    root: Root;
}

function createLabel(overrides: Partial<LabelsPreviewType> = {}): LabelsPreviewType {
    return {
        caption: "Part ID",
        labelWidth: "autoFill",
        size: 150,
        content: { widgetCount: 0, renderer: () => null },
        ...overrides
    };
}

function createProps(overrides: Partial<AdvancedTreePreviewProps> = {}): AdvancedTreePreviewProps {
    return {
        className: "",
        class: "",
        style: "",
        styleObject: undefined,
        readOnly: false,
        renderMode: "design",
        translate: text => text,
        dataSource: null,
        labelAttribute: "Inventory.Part.Name",
        levelAttribute: "",
        hierarchyMode: "association",
        parentAssociation: "Inventory.Part_Parent",
        nodeIdStrategy: "objectGuid",
        nodeIdAttribute: "",
        parentIdAttribute: "",
        orphanHandling: "treatAsRoot",
        rootParentId: "",
        headerType: "text",
        customHeader: { widgetCount: 0, renderer: () => null },
        expandedContent: { widgetCount: 0, renderer: () => null },
        openNodeWhen: "icon",
        startExpanded: true,
        initialExpandDepth: 2,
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
        showToolbar: true,
        toolbarTitle: "",
        heightMode: "maxHeight",
        heightValue: 544,
        heightUnit: "pixels",
        showSearch: true,
        showExpandAll: true,
        showCollapseAll: true,
        searchPlaceholder: "Search nodes...",
        toolbarActionsPosition: "right",
        checkedAttribute: "",
        showCheckboxes: true,
        onCheckboxChange: null,
        onCheckboxEnter: null,
        onCheckboxLeave: null,
        checkboxEditable: "default",
        checkboxEditableExpression: "",
        checkboxReadOnlyStyle: "dataView",
        checkboxVisible: "",
        onClick: null,
        onDoubleClick: null,
        onSelection: null,
        onDeselection: null,
        onExpand: null,
        onCollapse: null,
        selectionMode: "single",
        allowDeselection: false,
        selectedNodes: "Single",
        selectedNodeId: "",
        hierarchyCaption: "Assembly / Level",
        hierarchyTextWrapping: "wrap",
        enableHierarchyColumnResize: true,
        hierarchyColumnDefaultWidth: 280,
        hierarchyColumnMinWidth: 180,
        hierarchyColumnMaxWidth: 600,
        persistHierarchyColumnWidth: true,
        labels: [],
        ...overrides
    };
}

function mountPreview(props: AdvancedTreePreviewProps): MountedPreview {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => root.render(createElement(preview, props)));
    return { container, root };
}

function unmountPreview(mounted: MountedPreview): void {
    act(() => mounted.root.unmount());
    mounted.container.remove();
}

describe("Advanced Tree editor preview", () => {
    it("shows the hierarchy header and an empty-label message", () => {
        const mounted = mountPreview(createProps({ headerType: "custom" }));
        try {
            assert.equal(mounted.container.querySelector('[role="columnheader"]')?.textContent, "Assembly / Level");
            assert.match(mounted.container.textContent ?? "", /No labels configured\./);
        } finally {
            unmountPreview(mounted);
        }
    });

    it("renders static label captions in order with manual and auto-fill widths", () => {
        const mounted = mountPreview(
            createProps({
                labels: [
                    createLabel(),
                    createLabel({ caption: "Parent Part ID", labelWidth: "manual", size: 220 }),
                    createLabel({ caption: "Part Description" })
                ],
                headerType: "custom"
            })
        );
        try {
            const headers = Array.from(mounted.container.querySelectorAll('[role="columnheader"]'));
            assert.deepEqual(
                headers.map(header => header.textContent),
                ["Assembly / Level", "Part ID", "Parent Part ID", "Part Description"]
            );
            assert.equal((headers[2] as HTMLElement).style.gridColumn, "3");
            assert.match(
                mounted.container.querySelector(".advanced-tree__content")?.getAttribute("style") ?? "",
                /220px/
            );
            assert.equal(mounted.container.querySelectorAll(".advanced-tree__custom-header-cell").length, 0);
            assert.equal(mounted.container.querySelectorAll(".advanced-tree__label-cell").length, 18);
        } finally {
            unmountPreview(mounted);
        }
    });

    it("previews the Tree / Level heading and compact label widths before separate content areas", () => {
        const editorPreview = getPreview(
            createProps({
                labels: [
                    createLabel({ caption: "Part ID" }),
                    createLabel({ caption: "Price Basis", labelWidth: "manual", size: 245 })
                ],
                headerType: "custom"
            }),
            false,
            []
        );
        assert.equal(editorPreview.type, "Datasource");
        if (editorPreview.type !== "Datasource" || editorPreview.child?.type !== "Container") {
            assert.fail("Expected datasource with a container preview");
        }
        const content = editorPreview.child.children;
        const labelRow = content[1];
        assert.equal(labelRow.type, "RowLayout");
        if (labelRow.type !== "RowLayout") {
            assert.fail("Expected a single horizontal label preview row");
        }
        const rowText = labelRow.children.map(child =>
            child.type === "Container"
                ? child.children.map(item => (item.type === "Text" ? item.content : "")).join(" ")
                : ""
        );
        assert.deepEqual(rowText, ["TREE / LEVEL", "Part ID Auto fill", "Price Basis Manual · 245px"]);
        assert.equal(content[2].type === "Text" ? content[2].content : "", "Custom node header");
        assert.equal(content[4].type === "Text" ? content[4].content : "", "Expanded node content");
    });

    it("preserves icons and toolbar controls with header-only labels", () => {
        const props = createProps({
            parentNodeIcon: { type: "icon", iconClass: "custom-folder" },
            leafNodeIcon: { type: "icon", iconClass: "custom-file" },
            expandedIcon: { type: "icon", iconClass: "custom-expanded" },
            collapsedIcon: { type: "icon", iconClass: "custom-collapsed" },
            iconColor: "#345678",
            labels: [createLabel({ caption: "Part ID" })]
        });
        const mounted = mountPreview(props);
        try {
            const headers = mounted.container.querySelectorAll('[role="columnheader"]');
            assert.equal(headers.length, 2);
            assert.equal(headers[0].textContent, "Assembly / Level");
            assert.equal(headers[1].textContent, "Part ID");
            assert.equal(
                mounted.container.querySelector('input[type="search"]')?.getAttribute("placeholder"),
                "Search nodes..."
            );
            assert.ok(
                Array.from(mounted.container.querySelectorAll("button")).some(
                    button => button.textContent === "Expand all"
                )
            );
            assert.ok(
                Array.from(mounted.container.querySelectorAll("button")).some(
                    button => button.textContent === "Collapse all"
                )
            );
            assert.ok(mounted.container.querySelector(".custom-folder"));
            assert.ok(mounted.container.querySelector(".custom-file"));
            assert.ok(mounted.container.querySelector(".custom-expanded"));
            assert.ok(mounted.container.querySelector(".custom-collapsed"));
            assert.ok(mounted.container.querySelector('[data-tree-node-id="pump"]'));
            assert.equal(mounted.container.querySelector('[aria-selected="true"]')?.getAttribute("aria-level"), "3");
            assert.equal(mounted.container.querySelector(".advanced-tree__preview-toolbar") !== null, true);
        } finally {
            unmountPreview(mounted);
        }
    });

    it("reacts to label, toolbar, and icon configuration without datasource data", () => {
        const mounted = mountPreview(
            createProps({
                dataSource: null,
                labels: [createLabel(), createLabel({ caption: "Status" })]
            })
        );

        try {
            assert.equal(mounted.container.querySelectorAll('[role="columnheader"]').length, 3);
            act(() =>
                mounted.root.render(
                    createElement(
                        preview,
                        createProps({
                            dataSource: null,
                            showToolbar: false,
                            showIcons: false,
                            iconPlacement: "none",
                            labels: [createLabel({ caption: "Part ID" })]
                        })
                    )
                )
            );

            assert.equal(mounted.container.querySelectorAll('[role="columnheader"]').length, 2);
            assert.equal(mounted.container.querySelector(".advanced-tree__preview-toolbar"), null);
            assert.equal(mounted.container.querySelector(".advanced-tree__icon"), null);
            assert.equal(mounted.container.querySelector(".advanced-tree__toggle"), null);
            assert.equal(mounted.container.textContent?.includes("Part ID"), true);
        } finally {
            unmountPreview(mounted);
        }
    });

    it("places expansion indicators to the right when configured", () => {
        const mounted = mountPreview(createProps({ iconPlacement: "right" }));
        try {
            const row = mounted.container.querySelector('[aria-level="1"]');
            assert.ok(row instanceof dom.window.HTMLElement);
            const nodeContent = row.querySelector(".advanced-tree__node-content");
            const toggle = row.querySelector(".advanced-tree__toggle");
            assert.ok(nodeContent instanceof dom.window.HTMLElement);
            assert.ok(toggle instanceof dom.window.HTMLElement);
            assert.ok(
                Array.from(nodeContent.parentElement?.children ?? []).indexOf(toggle) >
                    Array.from(nodeContent.parentElement?.children ?? []).indexOf(nodeContent)
            );
        } finally {
            unmountPreview(mounted);
        }
    });
});
