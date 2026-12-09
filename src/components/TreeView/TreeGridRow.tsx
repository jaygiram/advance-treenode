import { CSSProperties, ReactElement, ReactNode } from "react";
import { TreeIcon } from "./TreeIcon";
import { TreeGridColumn, TreeNodeRowProps } from "./TreeView.types";

type TreeGridIndentStyle = CSSProperties & {
    "--advanced-tree-indent-size": string;
    "--advanced-tree-indent-level": string;
};

interface TreeGridRowProps<TMetadata = unknown, TSource = unknown>
    extends Omit<TreeNodeRowProps<TMetadata, TSource>, "positionInSet" | "setSize"> {
    columns: ReadonlyArray<TreeGridColumn<TMetadata, TSource>>;
    rowStyle?: CSSProperties;
    ariaRowIndex?: number;
    hierarchyWrapping: "wrap" | "noWrap";
}

const MAX_HIERARCHY_INDENT_WIDTH = 180;
const DEFAULT_HIERARCHY_INDENT_SIZE = 14;

export function TreeGridRow<TMetadata, TSource>({
    node,
    headerContent,
    expandedContent,
    columns,
    onFocus,
    onKeyDown,
    onRowClick,
    onRowDoubleClick,
    onToggle,
    collapsing = false,
    icons,
    isParent,
    rowRef,
    selected = node.selected,
    tabIndex,
    searchQuery = "",
    rowStyle,
    ariaRowIndex,
    hierarchyWrapping
}: TreeGridRowProps<TMetadata, TSource>): ReactElement {
    const indentSize =
        node.level > 0
            ? Math.min(DEFAULT_HIERARCHY_INDENT_SIZE, MAX_HIERARCHY_INDENT_WIDTH / node.level)
            : DEFAULT_HIERARCHY_INDENT_SIZE;
    const indentStyle: TreeGridIndentStyle = {
        "--advanced-tree-indent-size": `${indentSize}px`,
        "--advanced-tree-indent-level": String(node.level)
    };

    const hasLabelColumn = columns.some(column => column.id === "label");
    const hasExpandedContent = expandedContent !== undefined && expandedContent !== null && expandedContent !== false;
    const nodeIcon = icons.showIcons ? (
        <TreeIcon kind={isParent ? "folder" : "file"} icon={isParent ? icons.parentIcon : icons.leafIcon} />
    ) : null;
    const toggle =
        !icons.showIcons || icons.placement === "none" ? null : node.expandable ? (
            <button
                type="button"
                className="advanced-tree__toggle"
                aria-label={`${node.expanded ? "Collapse" : "Expand"} ${node.label}`}
                aria-expanded={node.expanded}
                disabled={node.disabled && !node.expanded}
                tabIndex={-1}
                onClick={event => {
                    event.stopPropagation();
                    onToggle();
                }}
                onDoubleClick={event => event.stopPropagation()}
            >
                <TreeIcon
                    kind={node.expanded ? "expanded" : "collapsed"}
                    icon={node.expanded ? icons.expandedIcon : icons.collapsedIcon}
                />
            </button>
        ) : (
            <span className="advanced-tree__toggle-placeholder" aria-hidden="true" />
        );

    return (
        <>
            <div
                ref={rowRef}
                data-tree-node-id={node.id}
                className={`advanced-tree__row${rowStyle ? " advanced-tree__row--virtual" : ""}${
                    node.disabled ? " advanced-tree__row--disabled" : ""
                }${collapsing ? " advanced-tree__row--collapsing" : ""}`}
                role="row"
                aria-level={node.level + 1}
                aria-expanded={node.expandable ? node.expanded : undefined}
                aria-selected={selected}
                aria-disabled={node.disabled}
                aria-busy={node.loading}
                aria-rowindex={ariaRowIndex}
                tabIndex={tabIndex}
                style={rowStyle}
                onClick={onRowClick}
                onDoubleClick={onRowDoubleClick}
                onFocus={onFocus}
                onKeyDown={onKeyDown}
            >
                <div className="advanced-tree__hierarchy-cell" role="gridcell" aria-colindex={1}>
                    <span className="advanced-tree__indentation" style={indentStyle} aria-hidden="true"></span>
                    {icons.placement === "left" && toggle}
                    <span className="advanced-tree__level" title={`Level ${node.level + 1}`}>
                        {node.level + 1}
                    </span>
                    <span className={`advanced-tree__node-content advanced-tree__node-content--${hierarchyWrapping}`}>
                        {nodeIcon}
                        {!hasLabelColumn && (
                            <span
                                className={`advanced-tree__custom-header advanced-tree__text--${hierarchyWrapping}`}
                                data-advanced-tree-node-header="true"
                            >
                                {headerContent ?? highlightText(node.label, searchQuery)}
                            </span>
                        )}
                    </span>
                    {icons.placement === "right" && toggle}
                    {node.loading && (
                        <span className="advanced-tree__loading" role="status" aria-label={`Loading ${node.label}`} />
                    )}
                </div>
                {columns.map((column, index) => {
                    const value = column.getValue(node);
                    const displayValue = column.formatValue?.(node) ?? value;
                    const alignment = column.align ?? "start";
                    const isNodeHeader = column.id === "label";
                    const customCell = column.renderCell?.(node);
                    const wrapping = column.textWrapping === "noWrap" ? "noWrap" : "wrap";
                    const presentation = selected ? undefined : column.getCellPresentation?.(node);
                    const cellStyle: CSSProperties | undefined = presentation
                        ? {
                              color: presentation.color,
                              backgroundColor: presentation.backgroundColor,
                              fontWeight: presentation.fontWeight
                          }
                        : undefined;

                    return (
                        <div
                            key={column.id}
                            className={`advanced-tree__cell advanced-tree__cell--${alignment} advanced-tree__text--${wrapping}${
                                isNodeHeader ? " advanced-tree__node-header-cell" : ""
                            }${presentation ? " advanced-tree__cell--conditional" : ""}`}
                            style={cellStyle}
                            role="gridcell"
                            aria-colindex={index + 2}
                            aria-label={
                                column.renderCell === undefined
                                    ? `${column.title?.trim() || `Column ${index + 1}`}: ${displayValue}`
                                    : undefined
                            }
                            title={displayValue === "" ? undefined : displayValue}
                            data-advanced-tree-node-header={isNodeHeader ? "true" : undefined}
                        >
                            {isNodeHeader && headerContent !== undefined ? (
                                <div className="advanced-tree__custom-header">{headerContent}</div>
                            ) : column.renderCell === undefined ? (
                                <>
                                    {presentation?.statusColor && (
                                        <span
                                            className="advanced-tree__status-indicator"
                                            aria-hidden="true"
                                            style={{ color: presentation.statusColor }}
                                        />
                                    )}
                                    {highlightText(displayValue, searchQuery)}
                                </>
                            ) : (
                                customCell
                            )}
                        </div>
                    );
                })}
            </div>
            {hasExpandedContent && (
                <div className="advanced-tree__expanded-row advanced-tree__expanded-row--grid" role="presentation">
                    <div
                        className="advanced-tree__expanded-content"
                        role="group"
                        aria-label={`${node.label} expanded content`}
                    >
                        {expandedContent}
                    </div>
                </div>
            )}
        </>
    );
}

function highlightText(value: string, query: string): ReactElement | string {
    const normalizedQuery = query.trim();
    if (normalizedQuery === "") {
        return value;
    }
    const lowerValue = value.toLocaleLowerCase();
    const lowerQuery = normalizedQuery.toLocaleLowerCase();
    const parts: ReactNode[] = [];
    let cursor = 0;
    let match = lowerValue.indexOf(lowerQuery, cursor);
    while (match >= 0) {
        if (match > cursor) {
            parts.push(value.slice(cursor, match));
        }
        parts.push(<mark key={`${match}-${parts.length}`}>{value.slice(match, match + normalizedQuery.length)}</mark>);
        cursor = match + normalizedQuery.length;
        match = lowerValue.indexOf(lowerQuery, cursor);
    }
    if (cursor === 0) {
        return value;
    }
    if (cursor < value.length) {
        parts.push(value.slice(cursor));
    }
    return <>{parts}</>;
}
