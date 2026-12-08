import { CSSProperties, ReactElement } from "react";
import { TreeIcon } from "./TreeIcon";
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
    collapsing = false,
    icons,
    isParent,
    positionInSet,
    rowRef,
    selected = node.selected,
    setSize,
    tabIndex
}: TreeNodeRowProps<TMetadata, TSource>): ReactElement {
    const nodeIcon = icons.showIcons ? (
        <TreeIcon kind={isParent ? "folder" : "file"} icon={isParent ? icons.parentIcon : icons.leafIcon} />
    ) : null;
    const toggle =
        !icons.showIcons || icons.placement === "none" ? null : node.expandable ? (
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
            >
                <TreeIcon
                    kind={node.expanded ? "expanded" : "collapsed"}
                    icon={node.expanded ? icons.expandedIcon : icons.collapsedIcon}
                />
            </button>
        ) : (
            <span className="advanced-tree-view__toggle-placeholder" aria-hidden="true" />
        );

    return (
        <>
            <div
                ref={rowRef}
                data-tree-node-id={node.id}
                className={`advanced-tree-view__row${node.disabled ? " advanced-tree-view__row--disabled" : ""}${
                    collapsing ? " advanced-tree-view__row--collapsing" : ""
                }`}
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
                <span
                    className="advanced-tree-view__indentation"
                    style={{ "--advanced-tree-indent-level": node.level } as CSSProperties}
                    aria-hidden="true"
                />
                {icons.placement === "right" ? (
                    <>
                        <span className="advanced-tree-view__node-content">
                            {nodeIcon}
                            <span className="advanced-tree-view__label">{headerContent ?? node.label}</span>
                        </span>
                        {toggle}
                    </>
                ) : (
                    <>
                        {toggle}
                        <span className="advanced-tree-view__node-content">
                            {nodeIcon}
                            <span className="advanced-tree-view__label">{headerContent ?? node.label}</span>
                        </span>
                    </>
                )}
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
