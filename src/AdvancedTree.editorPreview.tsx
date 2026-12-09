import { CSSProperties, ReactElement } from "react";
import type { AdvancedTreePreviewProps } from "../typings/AdvancedTreeProps";
import {
    CellPresentation,
    formatNumericValue,
    getCellPresentation as getPresentation
} from "./components/TreeView/columnPresentation";

type PreviewGridStyle = CSSProperties & {
    "--advanced-tree-grid-columns": string;
    "--advanced-tree-node-icon-size": string;
    "--advanced-tree-icon-spacing": string;
    "--advanced-tree-icon-color"?: string;
};
type PreviewIndentStyle = CSSProperties & {
    "--advanced-tree-indent-level": number;
    "--advanced-tree-indent-size": string;
};
type PreviewIcon = NonNullable<AdvancedTreePreviewProps["parentNodeIcon"]>;
type PreviewNode = {
    id: string;
    label: string;
    level: number;
    isParent: boolean;
    expanded: boolean;
    selected?: boolean;
};

const DEFAULT_HIERARCHY_CAPTION = "Tree / Level";
const AUTO_FILL_MIN_WIDTH = 120;
const MIN_MANUAL_WIDTH = 40;
const MAX_MANUAL_WIDTH = 1200;
const SAMPLE_NODES: readonly PreviewNode[] = [
    { id: "powertrain", label: "Powertrain assembly", level: 1, isParent: true, expanded: true },
    { id: "fuel", label: "Fuel system", level: 2, isParent: true, expanded: true },
    { id: "pump", label: "Injection pump", level: 3, isParent: false, expanded: false, selected: true },
    { id: "line", label: "Fuel line", level: 3, isParent: false, expanded: false },
    { id: "cooling", label: "Cooling system", level: 2, isParent: true, expanded: false },
    { id: "transmission", label: "Transmission", level: 1, isParent: true, expanded: false }
];
const SAMPLE_NUMBERS = [1, 2, 1, 4, 1, 1];
const SAMPLE_COSTS = [2480.5, 625.25, 420.5, 78.99, 315, 1435.75];
const SAMPLE_VARIANCES = [12.4, -3.5, 0, 5.25, -8, 2.1];

type PreviewColumn = AdvancedTreePreviewProps["columns"][number];

function getColumnTitle(column: PreviewColumn, index: number): string {
    const title = column.header?.trim();
    return title ? title : `Column ${index + 1}`;
}

function getGridTemplate(columns: readonly PreviewColumn[]): string {
    return [
        "minmax(260px, 320px)",
        ...columns.map(column => {
            if (column.width === "manual") {
                const size = Math.min(MAX_MANUAL_WIDTH, Math.max(MIN_MANUAL_WIDTH, column.size ?? 150));
                return `${size}px`;
            }
            return `minmax(${AUTO_FILL_MIN_WIDTH}px, 1fr)`;
        })
    ].join(" ");
}

function getAlignmentClass(alignment: PreviewColumn["alignment"]): string {
    return alignment === "right" ? "end" : alignment === "center" ? "center" : "start";
}

function getSampleValue(column: PreviewColumn, rowIndex: number): string | number {
    if (column.showContentAs === "customContent") {
        return "Configured widget";
    }
    if (column.showContentAs === "dynamicText") {
        return ["ASM-100", "FUEL-210", "PMP-042", "LIN-118", "CLG-014", "TRN-330"][rowIndex];
    }

    const attribute = (column.attribute ?? "").split(".").pop()?.toLocaleLowerCase() ?? "";
    if (column.formatType !== "none") {
        if (attribute.includes("variance") || column.varianceStyling) {
            return SAMPLE_VARIANCES[rowIndex];
        }
        if (attribute.includes("cost") || attribute.includes("price") || column.formatType === "currency") {
            return SAMPLE_COSTS[rowIndex];
        }
        return SAMPLE_NUMBERS[rowIndex];
    }
    if (attribute.includes("status")) {
        return ["In production", "Available", "On order", "Available", "In review", "Available"][rowIndex];
    }
    if (attribute.includes("date")) {
        return ["2026-05-12", "2026-05-14", "2026-05-14", "2026-05-16", "2026-05-20", "2026-05-22"][rowIndex];
    }
    if (attribute.includes("quantity") || attribute === "qty") {
        return SAMPLE_NUMBERS[rowIndex];
    }
    if (attribute.includes("cost") || attribute.includes("price")) {
        return SAMPLE_COSTS[rowIndex].toLocaleString();
    }
    return ["ASM-100", "FUEL-210", "PMP-042", "LIN-118", "CLG-014", "TRN-330"][rowIndex];
}

function getDisplayValue(column: PreviewColumn, value: string | number): string {
    if (typeof value !== "number" || column.formatType === "none") {
        return String(value);
    }
    return (
        formatNumericValue(value, {
            formatType: column.formatType,
            locale: column.locale || undefined,
            currencyCode: column.currencyCode || "USD",
            minimumFractionDigits: column.minimumFractionDigits ?? undefined,
            maximumFractionDigits: column.maximumFractionDigits ?? undefined,
            useGrouping: column.useGrouping
        }) ?? String(value)
    );
}

function getCellPresentation(
    column: PreviewColumn,
    value: string | number,
    selected: boolean
): CellPresentation | undefined {
    if (selected || typeof value !== "number") {
        return undefined;
    }
    return getPresentation(value, {
        enabled: column.conditionalStyling,
        operator: column.conditionOperator,
        comparisonValue: column.comparisonValue,
        textColor: column.conditionalTextColor,
        backgroundColor: column.conditionalBackgroundColor,
        fontWeight: column.conditionalFontWeight,
        showStatusIndicator: column.showStatusIndicator,
        varianceEnabled: column.varianceStyling,
        positiveTextColor: column.positiveTextColor,
        positiveBackgroundColor: column.positiveBackgroundColor,
        negativeTextColor: column.negativeTextColor,
        negativeBackgroundColor: column.negativeBackgroundColor,
        zeroTextColor: column.zeroTextColor,
        zeroBackgroundColor: column.zeroBackgroundColor
    });
}

function PreviewIcon({
    kind,
    icon,
    className
}: {
    kind: "folder" | "file" | "expanded" | "collapsed";
    icon?: PreviewIcon;
    className?: string;
}): ReactElement {
    const iconClass = icon !== undefined && "iconClass" in icon ? icon.iconClass : undefined;
    const iconUrl = icon !== undefined && icon.type === "image" ? icon.iconUrl || icon.imageUrl : undefined;
    if (iconUrl) {
        return (
            <img
                className={`advanced-tree__icon advanced-tree__icon--${kind} ${className ?? ""}`}
                src={iconUrl}
                alt=""
            />
        );
    }
    if (iconClass) {
        return (
            <span
                className={`advanced-tree__icon advanced-tree__icon--${kind} advanced-tree__icon--custom ${iconClass} ${
                    className ?? ""
                }`}
                aria-hidden="true"
            />
        );
    }
    if (kind === "expanded" || kind === "collapsed") {
        return <span className={`advanced-tree__icon advanced-tree__icon--${kind}`} aria-hidden="true" />;
    }
    return (
        <svg
            className={`advanced-tree__icon advanced-tree__icon--${kind} ${className ?? ""}`}
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
        >
            {kind === "folder" ? (
                <path d="M1.5 4.25h4.2l1.35 1.5h7.45v6.9h-13z" />
            ) : (
                <path d="M4 1.75h5l3 3v9.5H4z M9 1.75v3h3 M6 8h4 M6 10.5h4" />
            )}
        </svg>
    );
}

function renderToolbar(props: AdvancedTreePreviewProps): ReactElement | null {
    if (!props.showToolbar || (!props.showSearch && !props.showExpandAll && !props.showCollapseAll)) {
        return null;
    }
    return (
        <div
            className="advanced-tree__toolbar advanced-tree__preview-toolbar"
            role="toolbar"
            aria-label="Tree controls"
        >
            {props.showSearch && (
                <label className="advanced-tree__search">
                    <span className="advanced-tree__preview-search-icon" aria-hidden="true">
                        ⌕
                    </span>
                    <input
                        type="search"
                        aria-label="Search tree preview"
                        placeholder={props.searchPlaceholder || "Search nodes..."}
                        readOnly
                        tabIndex={-1}
                    />
                </label>
            )}
            {props.showExpandAll && (
                <button type="button" tabIndex={-1} aria-label="Expand all nodes">
                    Expand all
                </button>
            )}
            {props.showCollapseAll && (
                <button type="button" tabIndex={-1} aria-label="Collapse all nodes">
                    Collapse all
                </button>
            )}
        </div>
    );
}

export function preview(props: AdvancedTreePreviewProps): ReactElement {
    const columns = Array.isArray(props.columns) ? props.columns : [];
    const placement = props.iconPlacement ?? "left";
    const showIcons = props.showIcons ?? true;
    const gridStyle: PreviewGridStyle = {
        ...props.styleObject,
        "--advanced-tree-grid-columns": getGridTemplate(columns),
        "--advanced-tree-node-icon-size": `${Math.min(48, Math.max(8, props.iconSize ?? 16))}px`,
        "--advanced-tree-icon-spacing": `${Math.min(24, Math.max(0, props.iconSpacing ?? 6))}px`,
        ...(props.iconColor?.trim() ? { "--advanced-tree-icon-color": props.iconColor } : {})
    };
    const hierarchyCaption = props.hierarchyCaption?.trim() || DEFAULT_HIERARCHY_CAPTION;
    const hierarchyWrapping = props.hierarchyTextWrapping === "noWrap" ? "noWrap" : "wrap";
    const hierarchyMode = props.hierarchyMode === "association" ? "Parent association" : "Parent ID attribute";

    return (
        <div className={`advanced-tree__grid advanced-tree__preview ${props.class ?? ""}`} style={gridStyle}>
            {renderToolbar(props)}
            <div
                className="advanced-tree__viewport"
                role="treegrid"
                aria-label="Advanced Tree preview"
                aria-rowcount={SAMPLE_NODES.length + 1}
            >
                <div
                    className="advanced-tree__content"
                    style={{ "--advanced-tree-grid-columns": getGridTemplate(columns) } as PreviewGridStyle}
                >
                    <div className="advanced-tree__header-group" role="rowgroup">
                        <div className="advanced-tree__header-row" role="row" aria-rowindex={1}>
                            <div
                                className="advanced-tree__header-cell advanced-tree__hierarchy-header"
                                role="columnheader"
                                aria-colindex={1}
                            >
                                {hierarchyCaption}
                            </div>
                            {columns.map((column, index) => (
                                <div
                                    key={`${getColumnTitle(column, index)}-${index}`}
                                    className={`advanced-tree__header-cell advanced-tree__header-cell--${getAlignmentClass(
                                        column.alignment
                                    )}`}
                                    role="columnheader"
                                    aria-colindex={index + 2}
                                    title={getColumnTitle(column, index)}
                                >
                                    {getColumnTitle(column, index)}
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="advanced-tree__body" role="rowgroup">
                        {SAMPLE_NODES.map((node, rowIndex) => (
                            <div
                                key={node.id}
                                className={`advanced-tree__row advanced-tree__preview-row${
                                    node.selected ? " advanced-tree__preview-row--selected" : ""
                                }`}
                                role="row"
                                data-tree-node-id={node.id}
                                aria-rowindex={rowIndex + 2}
                                aria-level={node.level}
                                aria-expanded={node.isParent ? node.expanded : undefined}
                                aria-selected={node.selected || undefined}
                            >
                                <div className="advanced-tree__hierarchy-cell" role="gridcell" aria-colindex={1}>
                                    <span
                                        className="advanced-tree__indentation"
                                        style={
                                            {
                                                "--advanced-tree-indent-level": node.level - 1,
                                                "--advanced-tree-indent-size": "14px"
                                            } as PreviewIndentStyle
                                        }
                                        aria-hidden="true"
                                    />
                                    {showIcons &&
                                        placement === "left" &&
                                        (node.isParent ? (
                                            <span className="advanced-tree__toggle" aria-hidden="true">
                                                <PreviewIcon
                                                    kind={node.expanded ? "expanded" : "collapsed"}
                                                    icon={node.expanded ? props.expandedIcon : props.collapsedIcon}
                                                />
                                            </span>
                                        ) : (
                                            <span className="advanced-tree__toggle-placeholder" aria-hidden="true" />
                                        ))}
                                    <span className="advanced-tree__level" aria-hidden="true">
                                        {node.level}
                                    </span>
                                    <span
                                        className={`advanced-tree__node-content advanced-tree__node-content--${hierarchyWrapping}`}
                                    >
                                        {showIcons && (
                                            <PreviewIcon
                                                kind={node.isParent ? "folder" : "file"}
                                                icon={node.isParent ? props.parentNodeIcon : props.leafNodeIcon}
                                            />
                                        )}
                                        <span
                                            className={`advanced-tree__custom-header advanced-tree__text--${hierarchyWrapping}`}
                                            title={node.label}
                                        >
                                            {props.headerType === "custom" ? "Configured node header" : node.label}
                                        </span>
                                    </span>
                                    {showIcons &&
                                        placement === "right" &&
                                        (node.isParent ? (
                                            <span className="advanced-tree__toggle" aria-hidden="true">
                                                <PreviewIcon
                                                    kind={node.expanded ? "expanded" : "collapsed"}
                                                    icon={node.expanded ? props.expandedIcon : props.collapsedIcon}
                                                />
                                            </span>
                                        ) : (
                                            <span className="advanced-tree__toggle-placeholder" aria-hidden="true" />
                                        ))}
                                </div>
                                {columns.map((column, columnIndex) => {
                                    const value = getSampleValue(column, rowIndex);
                                    const presentation = getCellPresentation(column, value, node.selected === true);
                                    const displayValue = getDisplayValue(column, value);
                                    const cellStyle: CSSProperties | undefined = presentation
                                        ? {
                                              color: presentation.color,
                                              backgroundColor: presentation.backgroundColor,
                                              fontWeight: presentation.fontWeight
                                          }
                                        : undefined;
                                    return (
                                        <div
                                            key={`${columnIndex}-${node.id}`}
                                            className={`advanced-tree__cell advanced-tree__cell--${getAlignmentClass(
                                                column.alignment
                                            )} advanced-tree__text--${
                                                column.textWrapping === "noWrap" ? "noWrap" : "wrap"
                                            }${presentation ? " advanced-tree__cell--conditional" : ""}`}
                                            style={cellStyle}
                                            role="gridcell"
                                            aria-colindex={columnIndex + 2}
                                            title={displayValue}
                                        >
                                            {presentation?.statusColor && (
                                                <span
                                                    className="advanced-tree__status-indicator"
                                                    aria-hidden="true"
                                                    style={{ color: presentation.statusColor }}
                                                />
                                            )}
                                            {displayValue}
                                        </div>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            <div className="advanced-tree__preview-footnote">
                {hierarchyMode} ·{" "}
                {props.orphanHandling === "treatAsRoot" ? "missing parents shown as roots" : "orphan errors"}
            </div>
        </div>
    );
}

export function getPreviewCss(): string {
    return `${require("./ui/AdvancedTree.css")}\n${require("./components/TreeView/TreeView.css")}\n${require("./components/TreeView/TreeGrid.css")}`;
}
