import { CSSProperties, ReactElement } from "react";
import { TreeGridColumn, TreeNodeRowProps } from "./TreeView.types";

type TreeGridIndentStyle = CSSProperties & { "--advanced-tree-indent-size": string };

interface TreeGridRowProps<TMetadata = unknown, TSource = unknown>
    extends Omit<TreeNodeRowProps<TMetadata, TSource>, "positionInSet" | "setSize"> {
    columns: ReadonlyArray<TreeGridColumn<TMetadata, TSource>>;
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
    rowRef,
    selected = node.selected,
    tabIndex
}: TreeGridRowProps<TMetadata, TSource>): ReactElement {
    const indentSize =
        node.level > 0
            ? Math.min(DEFAULT_HIERARCHY_INDENT_SIZE, MAX_HIERARCHY_INDENT_WIDTH / node.level)
            : DEFAULT_HIERARCHY_INDENT_SIZE;
    const indentStyle: TreeGridIndentStyle = { "--advanced-tree-indent-size": `${indentSize}px` };

    const hasLabelColumn = columns.some(column => column.id === "label");
    const hasExpandedContent = expandedContent !== undefined && expandedContent !== null && expandedContent !== false;

    return (
        <>
            <div
                ref={rowRef}
                data-tree-node-id={node.id}
                className={`advanced-tree__row${node.disabled ? " advanced-tree__row--disabled" : ""}`}
                role="row"
                aria-level={node.level + 1}
                aria-expanded={node.expandable ? node.expanded : undefined}
                aria-selected={selected}
                aria-disabled={node.disabled}
                aria-busy={node.loading}
                tabIndex={tabIndex}
                onClick={onRowClick}
                onDoubleClick={onRowDoubleClick}
                onFocus={onFocus}
                onKeyDown={onKeyDown}
            >
                <div className="advanced-tree__hierarchy-cell" role="gridcell" aria-colindex={1}>
                    <span className="advanced-tree__indentation" style={indentStyle} aria-hidden="true">
                        {Array.from({ length: node.level }, (_, level) => (
                            <span key={level} className="advanced-tree__indent" />
                        ))}
                    </span>
                    {node.expandable ? (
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
                        />
                    ) : (
                        <span className="advanced-tree__toggle-placeholder" aria-hidden="true" />
                    )}
                    <span className="advanced-tree__level" title={`Level ${node.level + 1}`}>
                        {node.level + 1}
                    </span>
                    {!hasLabelColumn && (
                        <span className="advanced-tree__custom-header" data-advanced-tree-node-header="true">
                            {headerContent ?? node.label}
                        </span>
                    )}
                    {node.loading && (
                        <span className="advanced-tree__loading" role="status" aria-label={`Loading ${node.label}`} />
                    )}
                </div>
                {columns.map((column, index) => {
                    const value = column.getValue(node);
                    const alignment = column.align ?? "start";
                    const isNodeHeader = column.id === "label";
                    const customCell = column.renderCell?.(node);

                    return (
                        <div
                            key={column.id}
                            className={`advanced-tree__cell advanced-tree__cell--${alignment}${
                                isNodeHeader ? " advanced-tree__node-header-cell" : ""
                            }`}
                            role="gridcell"
                            aria-colindex={index + 2}
                            aria-label={column.renderCell === undefined ? `${column.title}: ${value}` : undefined}
                            title={value === "" ? undefined : value}
                            data-advanced-tree-node-header={isNodeHeader ? "true" : undefined}
                        >
                            {isNodeHeader && headerContent !== undefined ? (
                                <div className="advanced-tree__custom-header">{headerContent}</div>
                            ) : column.renderCell === undefined ? (
                                value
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
