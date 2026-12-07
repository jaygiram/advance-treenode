import { CSSProperties, ReactElement } from "react";
import type { AdvancedTreePreviewProps } from "../typings/AdvancedTreeProps";

type PreviewGridStyle = CSSProperties & { "--advanced-tree-grid-columns": string };

const DEFAULT_HIERARCHY_CAPTION = "Tree / Level";
const AUTO_FILL_MIN_WIDTH = 120;
const MIN_MANUAL_WIDTH = 40;
const PREVIEW_ROWS: ReadonlyArray<{ level: number; expanded: boolean }> = [
    { level: 1, expanded: true },
    { level: 2, expanded: false },
    { level: 2, expanded: false },
    { level: 1, expanded: false }
];

type PreviewColumn = AdvancedTreePreviewProps["columns"][number];

function getColumnTitle(column: PreviewColumn, index: number): string {
    return column.header.trim() === "" ? `Column ${index + 1}` : column.header;
}

function getCellPlaceholder(column: PreviewColumn): string {
    switch (column.showContentAs) {
        case "customContent":
            return "Custom content";
        case "dynamicText":
            return "Dynamic text";
        default:
            // Attribute paths look like "Module.Entity.Attribute"; the attribute name is the useful part.
            return column.attribute === "" ? "Attribute" : column.attribute.split(".").pop() ?? column.attribute;
    }
}

function getGridTemplate(columns: AdvancedTreePreviewProps["columns"]): string {
    return [
        "minmax(260px, 320px)",
        ...columns.map(column =>
            column.width === "manual"
                ? `minmax(${Math.max(MIN_MANUAL_WIDTH, column.size ?? 150)}px, ${Math.max(
                      MIN_MANUAL_WIDTH,
                      column.size ?? 150
                  )}px)`
                : `minmax(${AUTO_FILL_MIN_WIDTH}px, 1fr)`
        )
    ].join(" ");
}

function getAlignmentClass(alignment: PreviewColumn["alignment"]): string {
    return alignment === "right" ? "end" : alignment === "center" ? "center" : "start";
}

export function preview(props: AdvancedTreePreviewProps): ReactElement {
    const gridStyle: PreviewGridStyle = { "--advanced-tree-grid-columns": getGridTemplate(props.columns) };
    const hierarchyCaption = props.hierarchyCaption.trim() === "" ? DEFAULT_HIERARCHY_CAPTION : props.hierarchyCaption;
    const hierarchyMode = props.hierarchyMode === "association" ? "Parent association" : "Parent ID attribute";

    return (
        <div className="advanced-tree__grid advanced-tree__preview">
            <div className="advanced-tree__viewport" role="treegrid" aria-label="Advanced Tree grid preview">
                <div className="advanced-tree__content" style={gridStyle}>
                    <div className="advanced-tree__header-group" role="rowgroup">
                        <div className="advanced-tree__header-row" role="row">
                            <div
                                className="advanced-tree__header-cell advanced-tree__hierarchy-header"
                                role="columnheader"
                                aria-colindex={1}
                            >
                                {hierarchyCaption}
                            </div>
                            {props.columns.map((column, index) => (
                                <div
                                    key={index}
                                    className={`advanced-tree__header-cell advanced-tree__header-cell--${getAlignmentClass(
                                        column.alignment
                                    )}`}
                                    role="columnheader"
                                    aria-colindex={index + 2}
                                >
                                    {getColumnTitle(column, index)}
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="advanced-tree__body" role="rowgroup">
                        {PREVIEW_ROWS.map((row, rowIndex) => (
                            <div
                                key={rowIndex}
                                className="advanced-tree__row advanced-tree__preview-row"
                                role="row"
                                aria-level={row.level}
                                aria-expanded={row.expanded || undefined}
                            >
                                <div className="advanced-tree__hierarchy-cell" role="gridcell" aria-colindex={1}>
                                    <span className="advanced-tree__indentation" aria-hidden="true">
                                        {Array.from({ length: row.level - 1 }, (_, level) => (
                                            <span key={level} className="advanced-tree__indent" />
                                        ))}
                                    </span>
                                    {row.expanded ? (
                                        <button
                                            type="button"
                                            className="advanced-tree__toggle"
                                            aria-label="Collapse"
                                            aria-expanded="true"
                                            tabIndex={-1}
                                        />
                                    ) : (
                                        <span className="advanced-tree__toggle-placeholder" aria-hidden="true" />
                                    )}
                                    <span className="advanced-tree__level">{row.level}</span>
                                    <span className="advanced-tree__custom-header">
                                        {props.headerType === "custom" ? "Custom node header" : "Label"}
                                    </span>
                                </div>
                                {props.columns.map((column, index) => (
                                    <div
                                        key={index}
                                        className={`advanced-tree__cell advanced-tree__cell--${getAlignmentClass(
                                            column.alignment
                                        )}`}
                                        role="gridcell"
                                        aria-colindex={index + 2}
                                    >
                                        {getCellPlaceholder(column)}
                                    </div>
                                ))}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            <div className="advanced-tree__preview-footnote">
                {hierarchyMode} ·{" "}
                {props.orphanHandling === "treatAsRoot"
                    ? "missing parents shown as roots"
                    : "missing parents are errors"}
            </div>
        </div>
    );
}

export function getPreviewCss(): string {
    return `${require("./ui/AdvancedTree.css")}\n${require("./components/TreeView/TreeGrid.css")}`;
}
