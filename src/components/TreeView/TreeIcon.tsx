import { ReactElement } from "react";
import type { WebIcon } from "mendix";
import { TreeIconKind } from "./TreeView.types";

interface TreeIconProps {
    kind: TreeIconKind;
    icon?: WebIcon;
}

export function TreeIcon({ kind, icon }: TreeIconProps): ReactElement {
    if (icon !== undefined && icon.type === "image" && "iconUrl" in icon) {
        const source = icon.iconUrl;
        if (source !== undefined) {
            return (
                <img
                    className={`advanced-tree__icon advanced-tree__icon--${kind} advanced-tree__icon--custom`}
                    data-tree-icon={kind}
                    src={source}
                    alt=""
                    aria-hidden="true"
                />
            );
        }
    }

    if (icon !== undefined && "iconClass" in icon) {
        return (
            <span
                className={`advanced-tree__icon advanced-tree__icon--${kind} advanced-tree__icon--custom ${icon.iconClass}`}
                data-tree-icon={kind}
                aria-hidden="true"
            />
        );
    }

    if (kind === "expanded" || kind === "collapsed") {
        return (
            <span
                className={`advanced-tree__icon advanced-tree__icon--${kind}`}
                data-tree-icon={kind}
                aria-hidden="true"
            />
        );
    }

    return (
        <svg
            className={`advanced-tree__icon advanced-tree__icon--${kind}`}
            data-tree-icon={kind}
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
