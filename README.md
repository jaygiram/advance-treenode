## Advanced Tree

A tree widget for Mendix with a modern look, configurable header labels and tolerant hierarchy handling. It is meant as
a better-behaved alternative to the default Tree node widget for wide, hierarchical data such as bills of materials.

## Features

-   Hierarchy from a **parent association** (recommended) or from a **Parent ID attribute**
-   Tolerant of data where the top-level parents are not part of the data source (see _Missing parents_)
-   Static **Labels** headers with Auto fill or Manual widths
-   Custom node header and expandable content per node
-   Keyboard navigation and ARIA `treegrid` semantics

## Usage

1. Place the widget in a data view or list context and set the **Data source** to the entity that holds the nodes. Load
   the complete hierarchy (no paging limit).
2. Pick the **Label** attribute. It is shown in the first (tree) column.
3. Under **Hierarchy**, choose how the parent is defined:
    - **Parent association**: select the self-reference from child to parent. An empty reference is a root.
    - **Parent ID attribute**: select **Node ID** and **Parent ID** (strings). An empty Parent ID is a root.
4. Under **Labels**, add the static column headings. Configure each label's width as Auto fill or Manual.

### Node ID strategy (Parent ID attribute mode)

| Strategy              | Use when                                        | Parent ID must contain              |
| --------------------- | ----------------------------------------------- | ----------------------------------- |
| Business ID attribute | Nodes have a business key such as a part number | the **Node ID** value of the parent |
| Mendix object GUID    | The parent attribute stores object GUIDs        | the **GUID** of the parent          |

If every node is reported as having a missing parent, the strategy usually does not match the data: for example, the
GUID strategy with a Parent ID that holds part numbers.

### Missing parents

Real data often points at a parent that is not in the data source, such as a virtual top node. Under **Hierarchy** you
can choose:

-   **If the parent is not in the data = Show as root** (default): such nodes become top-level nodes.
-   **Show an error**: the tree is not rendered and the missing references are listed.
-   **Root parent ID** (attribute mode): treat one specific parent value (for example `KON-HR`) as the root, while other
    missing parents still follow the setting above.

Duplicate node IDs, self-parents and circular hierarchies are always reported as errors.

## Development and contribution

1. Install dependencies with `npm install`. With NPM v7+, use `npm install --legacy-peer-deps`.
1. `npm start` bundles the widget on every change into `dist` and the Mendix test project.
1. `npm run test:unit` runs the unit tests (Node's built-in test runner).
1. `npm run lint` checks the code style.

## Theme customization

Advanced Tree inherits Mendix Atlas typography and colors when the application provides Atlas CSS variables. Atlas UI 4
applications can switch those variables at runtime (including with the `theme-dark` class on the root element). The
widget also provides light/dark fallback colors and supports automatic system color-scheme selection. To force a widget
theme, add `advanced-tree-view--light` / `advanced-tree-view--dark` or `advanced-tree__grid--light` /
`advanced-tree__grid--dark` to the corresponding rendered root.

Override these public CSS custom properties on the widget root or an enclosing theme scope. Each variable defaults to
the corresponding Atlas token where listed, then falls back to the value shown:

| Variable                        | Default / fallback                                                          |
| ------------------------------- | --------------------------------------------------------------------------- |
| `--advanced-tree-bg`            | Atlas `--bg-color`, otherwise `#fff` in light mode / `#1c222b` in dark mode |
| `--advanced-tree-header-bg`     | Atlas `--bg-color-secondary`, otherwise `#f1f4f8` / `#252d37`               |
| `--advanced-tree-toolbar-bg`    | Atlas `--bg-color-secondary`, otherwise the main background                 |
| `--advanced-tree-row-bg`        | Main background                                                             |
| `--advanced-tree-row-alt-bg`    | Row background (available for theme overrides)                              |
| `--advanced-tree-text`          | Atlas `--font-color-default`, otherwise `#202a35` / `#e7ebf0`               |
| `--advanced-tree-text-muted`    | Atlas `--font-color-detail`, otherwise `#687482` / `#a5aebb`                |
| `--advanced-tree-header-text`   | Atlas `--font-color-header`, otherwise primary text                         |
| `--advanced-tree-border`        | Atlas `--border-color-default`, otherwise `#e1e6ec` / `#38414d`             |
| `--advanced-tree-divider`       | Main border color                                                           |
| `--advanced-tree-hover-bg`      | Atlas brand hover/primary tint, otherwise a subtle foreground tint          |
| `--advanced-tree-selected-bg`   | Atlas selected grid/primary tint, otherwise a subtle brand tint             |
| `--advanced-tree-selected-text` | Atlas primary text color                                                    |
| `--advanced-tree-focus-outline` | Atlas `--brand-primary`, otherwise `#2368d1` / `#82b4ff`                    |
| `--advanced-tree-expanded-bg`   | Atlas secondary background, otherwise `#f8fafc` / `#222b35`                 |
| `--advanced-tree-positive`      | Atlas success color, otherwise `#237a3b` / `#86d99a`                        |
| `--advanced-tree-negative`      | Atlas danger color, otherwise `#b4232d` / `#ff9298`                         |
| `--advanced-tree-warning`       | Atlas warning color, otherwise `#8a5a00` / `#f0c36c`                        |
| `--advanced-tree-neutral`       | Atlas detail text, otherwise `#687482` / `#a5aebb`                          |

The widget also inherits `--font-family-base`, `--font-size-default`, and Atlas border-radius tokens. Conditional cell
colors configured per column keep precedence over theme status colors.
