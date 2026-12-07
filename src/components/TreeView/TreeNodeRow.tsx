import { ReactElement } from "react";
import { TreeNodeRowProps } from "./TreeView.types";

export function TreeNodeRow<TMetadata, TSource>({
    node,
    headerContent,
    expandedContent,
    onFocus,
    onKeyDown,
    onRowClick,
    onRowDoubleClick,
    onToggle,
    positionInSet,
    rowRef,
    selected = node.selected,
    setSize,
    tabIndex
}: TreeNodeRowProps<TMetadata, TSource>): ReactElement {
    return (
        <>
            <div
                ref={rowRef}
                data-tree-node-id={node.id}
                className={`advanced-tree-view__row${node.disabled ? " advanced-tree-view__row--disabled" : ""}`}
                role="treeitem"
                aria-level={node.level + 1}
                aria-posinset={positionInSet}
                aria-setsize={setSize}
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
                {Array.from({ length: node.level }, (_, level) => (
                    <span key={level} className="advanced-tree-view__indent" aria-hidden="true" />
                ))}
                {node.expandable ? (
                    <button
                        type="button"
                        className="advanced-tree-view__toggle"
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
                    <span className="advanced-tree-view__toggle-placeholder" aria-hidden="true" />
                )}
                <span className="advanced-tree-view__label">{headerContent ?? node.label}</span>
                {node.loading && (
                    <span className="advanced-tree-view__loading" role="status" aria-label={`Loading ${node.label}`} />
                )}
            </div>
            {expandedContent !== undefined && expandedContent !== null && expandedContent !== false && (
                <div
                    className="advanced-tree__expanded-content advanced-tree__expanded-content--tree"
                    role="group"
                    aria-label={`${node.label} expanded content`}
                >
                    {expandedContent}
                </div>
            )}
        </>
    );
}
