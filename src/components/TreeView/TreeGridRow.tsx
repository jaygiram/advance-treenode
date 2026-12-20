import { CSSProperties, ReactElement, ReactNode } from "react";
import { TreeIcon } from "./TreeIcon";
import { TreeCheckboxState, TreeNodeRowProps } from "./TreeView.types";

type TreeGridIndentStyle = CSSProperties & {
    "--advanced-tree-indent-size": string;
    "--advanced-tree-indent-level": string;
};

interface TreeGridRowProps<TMetadata = unknown, TSource = unknown>
    extends Omit<TreeNodeRowProps<TMetadata, TSource>, "positionInSet" | "setSize"> {
    labelCount: number;
    customHeaderTrackCount: number;
    customHeaderSpan: number;
    legacyHeaderMode: boolean;
    rowStyle?: CSSProperties;
    ariaRowIndex?: number;
    hierarchyWrapping: "wrap" | "noWrap";
    checked?: boolean;
    onCheckedChange?: (checked: boolean) => void;
    labels?: ReadonlyArray<{ id: string; caption: string; width: number; flexible: boolean; hasContent?: boolean }>;
    renderLabelContent?: (
        label: { id: string; caption: string; width: number; flexible: boolean; hasContent?: boolean },
        node: import("../../core/types/TreeNode").TreeNode<TMetadata, TSource>
    ) => ReactNode;
    hierarchyLevelContent?: ReactNode;
}

const DEFAULT_CHECKBOX_STATE: TreeCheckboxState = { visible: true, editable: true, readOnlyStyle: "control" };
const MAX_HIERARCHY_INDENT_WIDTH = 180;
const DEFAULT_HIERARCHY_INDENT_SIZE = 14;

export function TreeGridRow<TMetadata, TSource>({
    node,
    headerContent,
    expandedContent,
    labelCount,
    customHeaderTrackCount,
    customHeaderSpan,
    legacyHeaderMode,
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
    checked = false,
    showCheckbox = true,
    checkboxState = DEFAULT_CHECKBOX_STATE,
    onCheckboxFocus,
    onCheckboxBlur,
    onCheckedChange,
    tabIndex,
    searchQuery = "",
    rowStyle,
    ariaRowIndex,
    hierarchyWrapping,
    labels = [],
    renderLabelContent,
    hierarchyLevelContent
}: TreeGridRowProps<TMetadata, TSource>): ReactElement {
    const indentSize =
        node.level > 0
            ? Math.min(DEFAULT_HIERARCHY_INDENT_SIZE, MAX_HIERARCHY_INDENT_WIDTH / node.level)
            : DEFAULT_HIERARCHY_INDENT_SIZE;
    const indentStyle: TreeGridIndentStyle = {
        "--advanced-tree-indent-size": `${indentSize}px`,
        "--advanced-tree-indent-level": String(node.level)
    };

    const hasExpandedContent = expandedContent !== undefined && expandedContent !== null && expandedContent !== false;
    const renderLabelCells = labels.length > 0 && !legacyHeaderMode;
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

    const checkboxEditable = checkboxState.editable && !node.disabled;
    const renderCheckbox = (): ReactElement => {
        if (!checkboxState.visible) {
            // Keep the space so that nodes with and without a checkbox stay aligned.
            return <span className="advanced-tree__checkbox-placeholder" aria-hidden="true" />;
        }
        if (!checkboxEditable && checkboxState.readOnlyStyle === "text") {
            return (
                <span className="advanced-tree__checkbox-text" aria-label={`${node.label}: ${checked ? "Yes" : "No"}`}>
                    {checked ? "Yes" : "No"}
                </span>
            );
        }
        return (
            <input
                type="checkbox"
                className="advanced-tree__checkbox"
                aria-label={`${checked ? "Uncheck" : "Check"} ${node.label}`}
                checked={checked}
                disabled={!checkboxEditable}
                onChange={event => onCheckedChange?.(event.currentTarget.checked)}
                onFocus={() => onCheckboxFocus?.()}
                onBlur={() => onCheckboxBlur?.()}
                onClick={event => event.stopPropagation()}
                onKeyDown={event => event.stopPropagation()}
                onKeyUp={event => event.stopPropagation()}
                onDoubleClick={event => event.stopPropagation()}
            />
        );
    };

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
                    {showCheckbox && renderCheckbox()}
                    {icons.placement === "left" && toggle}
                    <span className="advanced-tree__level" title={`Level ${node.level + 1}`}>
                        {hierarchyLevelContent ?? node.level + 1}
                    </span>
                    <span className={`advanced-tree__node-content advanced-tree__node-content--${hierarchyWrapping}`}>
                        {nodeIcon}
                        <span className={`advanced-tree__custom-header advanced-tree__text--${hierarchyWrapping}`}>
                            {highlightText(node.label, searchQuery)}
                        </span>
                    </span>
                    {icons.placement === "right" && toggle}
                    {node.loading && (
                        <span className="advanced-tree__loading" role="status" aria-label={`Loading ${node.label}`} />
                    )}
                </div>
                {renderLabelCells
                    ? labels.map((label, index) => (
                          <div
                              key={label.id}
                              className="advanced-tree__label-cell"
                              role="gridcell"
                              aria-colindex={index + 2}
                              style={{ gridColumn: `${index + 2}` }}
                          >
                              <div className="advanced-tree__cell-content">{renderLabelContent?.(label, node)}</div>
                          </div>
                      ))
                    : legacyHeaderMode && (
                          <div
                              className="advanced-tree__custom-header-cell"
                              style={{ gridColumn: `2 / span ${customHeaderSpan}` }}
                              role="gridcell"
                              aria-colindex={2}
                              aria-colspan={labelCount || customHeaderTrackCount || 1}
                              data-advanced-tree-node-header="true"
                          >
                              <div className={`advanced-tree__custom-header advanced-tree__text--${hierarchyWrapping}`}>
                                  {headerContent}
                              </div>
                          </div>
                      )}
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
