/* global globalThis */
import { strict as assert } from "node:assert";
import { after, before, describe, it } from "node:test";
import { act, createElement } from "react";
import { createRoot, Root } from "react-dom/client";
import { JSDOM } from "jsdom";
import type { AdvancedTreePreviewProps, ColumnsPreviewType } from "../typings/AdvancedTreeProps";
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

function createColumn(overrides: Partial<ColumnsPreviewType> = {}): ColumnsPreviewType {
    return {
        header: "Part number",
        showContentAs: "attribute",
        attribute: "Inventory.Part.PartNumber",
        dynamicText: "",
        content: { widgetCount: 0, renderer: () => null },
        width: "manual",
        size: 190,
        alignment: "left",
        textWrapping: "wrap",
        formatType: "none",
        locale: "en-US",
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
        currencyCode: "USD",
        useGrouping: true,
        conditionalStyling: false,
        conditionOperator: "positive",
        comparisonValue: "0",
        conditionalTextColor: "",
        conditionalBackgroundColor: "",
        conditionalFontWeight: "normal",
        showStatusIndicator: false,
        varianceStyling: false,
        positiveTextColor: "",
        positiveBackgroundColor: "",
        negativeTextColor: "",
        negativeBackgroundColor: "",
        zeroTextColor: "",
        zeroBackgroundColor: "",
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
        showSearch: true,
        showExpandAll: true,
        showCollapseAll: true,
        searchPlaceholder: "Search nodes...",
        onClick: null,
        onDoubleClick: null,
        onSelection: null,
        onExpand: null,
        onCollapse: null,
        selectionMode: "single",
        allowDeselection: false,
        selectedNodes: "Single",
        selectedNodeId: "",
        hierarchyCaption: "Assembly / Level",
        hierarchyTextWrapping: "wrap",
        columns: [],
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
    it("renders configured columns, formatting, conditional styling, icons, and toolbar controls", () => {
        const props = createProps({
            parentNodeIcon: { type: "icon", iconClass: "custom-folder" },
            leafNodeIcon: { type: "icon", iconClass: "custom-file" },
            expandedIcon: { type: "icon", iconClass: "custom-expanded" },
            collapsedIcon: { type: "icon", iconClass: "custom-collapsed" },
            iconColor: "#345678",
            columns: [
                createColumn({
                    header: "Unit cost",
                    attribute: "Inventory.Part.UnitCost",
                    formatType: "currency",
                    currencyCode: "USD",
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                    alignment: "right"
                }),
                createColumn({
                    header: "Variance",
                    attribute: "Inventory.Part.Variance",
                    formatType: "decimal",
                    conditionalStyling: true,
                    conditionOperator: "positive",
                    conditionalTextColor: "#008000",
                    showStatusIndicator: true,
                    alignment: "center"
                })
            ]
        });
        const mounted = mountPreview(props);
        try {
            const headers = mounted.container.querySelectorAll('[role="columnheader"]');
            assert.equal(headers.length, 3);
            assert.equal(headers[0].textContent, "Assembly / Level");
            assert.equal(headers[1].textContent, "Unit cost");
            assert.equal(headers[2].classList.contains("advanced-tree__header-cell--center"), true);
            assert.match(
                mounted.container.querySelector(".advanced-tree__content")?.getAttribute("style") ?? "",
                /190px/
            );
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
            assert.equal(mounted.container.querySelector('[title="$2,480.50"]')?.textContent, "$2,480.50");
            const styledCell = Array.from(mounted.container.querySelectorAll('[role="gridcell"]')).find(
                cell => cell.getAttribute("title") === "12.4"
            );
            assert.equal(styledCell?.getAttribute("style")?.includes("color"), true);
            assert.ok(mounted.container.querySelector('[data-tree-node-id="pump"]'));
            assert.equal(mounted.container.querySelector('[aria-selected="true"]')?.getAttribute("aria-level"), "3");
            assert.equal(mounted.container.querySelector(".advanced-tree__preview-toolbar") !== null, true);
        } finally {
            unmountPreview(mounted);
        }
    });

    it("reacts to hidden columns, toolbar toggles, and icon placement without datasource data", () => {
        const mounted = mountPreview(
            createProps({
                dataSource: null,
                columns: [createColumn(), createColumn({ header: "Status", attribute: "Inventory.Part.Status" })]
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
                            columns: [createColumn({ header: "Only visible column" })]
                        })
                    )
                )
            );

            assert.equal(mounted.container.querySelectorAll('[role="columnheader"]').length, 2);
            assert.equal(mounted.container.querySelector(".advanced-tree__preview-toolbar"), null);
            assert.equal(mounted.container.querySelector(".advanced-tree__icon"), null);
            assert.equal(mounted.container.querySelector(".advanced-tree__toggle"), null);
            assert.equal(mounted.container.textContent?.includes("Only visible column"), true);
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
