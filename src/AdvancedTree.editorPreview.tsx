import { CSSProperties, ReactElement } from "react";

type PreviewGridStyle = CSSProperties & { "--advanced-tree-grid-columns": string };

const PREVIEW_GRID_STYLE: PreviewGridStyle = {
    "--advanced-tree-grid-columns":
        "minmax(260px, 320px) minmax(110px, 140px) minmax(120px, 160px) minmax(240px, 340px) minmax(110px, 130px) minmax(130px, 160px)"
};

interface PreviewRowProps {
    level: number;
    expanded?: boolean;
    partId: string;
    parentPartId: string;
    description: string;
    priceBasis: string;
    commodity: string;
    customHeaderPreview?: boolean;
}

function PreviewRow({
    level,
    expanded = false,
    partId,
    parentPartId,
    description,
    priceBasis,
    commodity,
    customHeaderPreview = false
}: PreviewRowProps): ReactElement {
    return (
        <div
            className="advanced-tree__row advanced-tree__preview-row"
            role="row"
            aria-level={level}
            aria-expanded={expanded || undefined}
        >
            <div className="advanced-tree__hierarchy-cell" role="gridcell" aria-colindex={1}>
                <span className="advanced-tree__indentation" aria-hidden="true">
                    {Array.from({ length: level - 1 }, (_, index) => (
                        <span key={index} className="advanced-tree__indent" />
                    ))}
                </span>
                {expanded ? (
                    <button
                        type="button"
                        className="advanced-tree__toggle"
                        aria-label={`Collapse ${partId}`}
                        aria-expanded="true"
                        tabIndex={-1}
                    />
                ) : (
                    <span className="advanced-tree__toggle-placeholder" aria-hidden="true" />
                )}
                <span className="advanced-tree__level" title={`Level ${level}`}>
                    {level}
                </span>
            </div>
            {[partId, parentPartId, description, priceBasis, commodity].map((value, index) => (
                <div
                    key={index}
                    className="advanced-tree__cell"
                    role="gridcell"
                    aria-colindex={index + 2}
                    title={value}
                >
                    {index === 2 && customHeaderPreview ? (
                        <div className="advanced-tree__custom-header">
                            <span>{value}</span>
                            <span className="advanced-tree__preview-header-widget">Details</span>
                            <span className="advanced-tree__preview-header-widget">Actions</span>
                        </div>
                    ) : (
                        value
                    )}
                </div>
            ))}
        </div>
    );
}

export function preview(): ReactElement {
    return (
        <div className="advanced-tree__grid advanced-tree__preview">
            <div className="advanced-tree__viewport" role="treegrid" aria-label="Advanced Tree grid preview">
                <div className="advanced-tree__content" style={PREVIEW_GRID_STYLE}>
                    <div className="advanced-tree__header-group" role="rowgroup">
                        <div className="advanced-tree__header-row" role="row">
                            {[
                                "Tree / Level",
                                "Part ID",
                                "Parent Part ID",
                                "Part Description",
                                "Price Basis",
                                "Commodity"
                            ].map((title, index) => (
                                <div
                                    key={title}
                                    className="advanced-tree__header-cell"
                                    role="columnheader"
                                    aria-colindex={index + 1}
                                    title={title}
                                >
                                    {title}
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="advanced-tree__body" role="rowgroup">
                        <PreviewRow
                            level={1}
                            expanded
                            partId="ASM-001"
                            parentPartId="-"
                            description="Powertrain assembly"
                            priceBasis="EA"
                            commodity="Powertrain"
                            customHeaderPreview
                        />
                        <div
                            className="advanced-tree__expanded-row advanced-tree__expanded-row--grid"
                            role="presentation"
                        >
                            <div
                                className="advanced-tree__expanded-content"
                                role="group"
                                aria-label="Expanded node content preview"
                            >
                                <strong>Expanded node content</strong>
                                <div className="advanced-tree__custom-header">
                                    <span className="advanced-tree__preview-header-widget">Specifications</span>
                                    <span className="advanced-tree__preview-header-widget">Related information</span>
                                </div>
                            </div>
                        </div>
                        <PreviewRow
                            level={2}
                            expanded
                            partId="ENG-100"
                            parentPartId="ASM-001"
                            description="Engine assembly"
                            priceBasis="EA"
                            commodity="Powertrain"
                        />
                        <PreviewRow
                            level={3}
                            partId="ENG-110"
                            parentPartId="ENG-100"
                            description="High-strength fastener for the upper engine casing assembly"
                            priceBasis="EA"
                            commodity="Fasteners"
                        />
                        <PreviewRow
                            level={2}
                            partId="TRN-200"
                            parentPartId="ASM-001"
                            description="Transmission assembly"
                            priceBasis="EA"
                            commodity="Driveline"
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}

export function getPreviewCss(): string {
    return `${require("./ui/AdvancedTree.css")}\n${require("./components/TreeView/TreeGrid.css")}`;
}
