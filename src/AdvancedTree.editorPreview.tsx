import { CSSProperties, ReactElement } from "react";
import type { AdvancedTreePreviewProps } from "../typings/AdvancedTreeProps";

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
type PreviewLabel = AdvancedTreePreviewProps["labels"][number];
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
function getLabelTitle(label: PreviewLabel, index: number): string {
    return label.caption?.trim() || `Label ${index + 1}`;
}

function getGridTemplate(labels: readonly PreviewLabel[], hasCustomHeader: boolean): string {
    const hierarchyTrack = labels.length === 0 && !hasCustomHeader ? "minmax(260px, 1fr)" : "minmax(260px, 320px)";
    return [
        hierarchyTrack,
        ...labels.map(label =>
            label.labelWidth === "manual"
                ? `${Math.min(MAX_MANUAL_WIDTH, Math.max(MIN_MANUAL_WIDTH, label.size ?? 150))}px`
                : `minmax(${AUTO_FILL_MIN_WIDTH}px, 1fr)`
        ),
        ...(labels.length === 0 && hasCustomHeader ? ["minmax(180px, 1fr)"] : [])
    ].join(" ");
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
    const labels = Array.isArray(props.labels) ? props.labels : [];
    const placement = props.iconPlacement ?? "left";
    const showIcons = props.showIcons ?? true;
    const hasCustomHeader = props.headerType === "custom";
    const customHeaderTrackCount = hasCustomHeader && labels.length === 0 ? 1 : 0;
    const customHeaderSpan = hasCustomHeader ? Math.max(1, labels.length) : 0;
    const gridTemplate = getGridTemplate(labels, hasCustomHeader);
    const gridStyle: PreviewGridStyle = {
        ...props.styleObject,
        "--advanced-tree-grid-columns": gridTemplate,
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
                    style={{ "--advanced-tree-grid-columns": gridTemplate } as PreviewGridStyle}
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
                            {labels.map((label, index) => (
                                <div
                                    key={`${getLabelTitle(label, index)}-${index}`}
                                    className="advanced-tree__header-cell advanced-tree__label-header"
                                    role="columnheader"
                                    aria-colindex={index + 2}
                                    title={getLabelTitle(label, index)}
                                    style={{ gridColumn: `${index + 2}` }}
                                >
                                    {getLabelTitle(label, index)}
                                </div>
                            ))}
                            {labels.length === 0 && hasCustomHeader && (
                                <div className="advanced-tree__header-cell" aria-hidden="true" />
                            )}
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
                                            {node.label}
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
                                {labels.map((label, columnIndex) => (
                                    <div
                                        key={`cell-${columnIndex}`}
                                        className="advanced-tree__label-cell"
                                        role="gridcell"
                                        aria-colindex={columnIndex + 2}
                                        style={{ gridColumn: `${columnIndex + 2}` }}
                                    >
                                        <div className="advanced-tree__cell-content">
                                            <span className="advanced-tree__preview-header-widget">
                                                {getLabelTitle(label, columnIndex)} content
                                            </span>
                                        </div>
                                    </div>
                                ))}
                                {labels.length === 0 && hasCustomHeader && (
                                    <div
                                        className="advanced-tree__custom-header-cell"
                                        style={{ gridColumn: `2 / span ${customHeaderSpan}` }}
                                        role="gridcell"
                                        aria-colindex={2}
                                        aria-colspan={labels.length || customHeaderTrackCount || 1}
                                    >
                                        <div className="advanced-tree__custom-header">
                                            <span className="advanced-tree__preview-header-widget">
                                                Configured node header
                                            </span>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            <div className="advanced-tree__preview-footnote">
                {labels.length === 0 ? "No labels configured. · " : ""}
                {hierarchyMode} ·{" "}
                {props.orphanHandling === "treatAsRoot" ? "missing parents shown as roots" : "orphan errors"}
            </div>
        </div>
    );
}

export function getPreviewCss(): string {
    return `${require("./ui/AdvancedTree.css")}\n${require("./components/TreeView/TreeView.css")}\n${require("./components/TreeView/TreeGrid.css")}`;
}
