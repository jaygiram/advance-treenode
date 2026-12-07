## Advanced Tree

A tree-grid widget for Mendix with a modern look, configurable columns and tolerant hierarchy handling.
It is meant as a better-behaved alternative to the default Tree node widget for wide, hierarchical data such as bills of materials.

## Features

- Hierarchy from a **parent association** (recommended) or from a **Parent ID attribute**
- Tolerant of data where the top-level parents are not part of the data source (see *Missing parents*)
- Configurable **columns**: attribute, dynamic text or custom widget content, with width and alignment
- Custom node header and expandable content per node
- Keyboard navigation and ARIA `treegrid` semantics

## Usage

1. Place the widget in a data view or list context and set the **Data source** to the entity that holds the nodes. Load the complete hierarchy (no paging limit).
2. Pick the **Label** attribute. It is shown in the first (tree) column.
3. Under **Hierarchy**, choose how the parent is defined:
    - **Parent association**: select the self-reference from child to parent. An empty reference is a root.
    - **Parent ID attribute**: select **Node ID** and **Parent ID** (strings). An empty Parent ID is a root.
4. Under **Columns**, add one entry per extra column.

### Node ID strategy (Parent ID attribute mode)

| Strategy | Use when | Parent ID must contain |
| --- | --- | --- |
| Business ID attribute | Nodes have a business key such as a part number | the **Node ID** value of the parent |
| Mendix object GUID | The parent attribute stores object GUIDs | the **GUID** of the parent |

If every node is reported as having a missing parent, the strategy usually does not match the data: for example, the GUID strategy with a Parent ID that holds part numbers.

### Missing parents

Real data often points at a parent that is not in the data source, such as a virtual top node. Under **Hierarchy** you can choose:

- **If the parent is not in the data = Show as root** (default): such nodes become top-level nodes.
- **Show an error**: the tree is not rendered and the missing references are listed.
- **Root parent ID** (attribute mode): treat one specific parent value (for example `KON-HR`) as the root, while other missing parents still follow the setting above.

Duplicate node IDs, self-parents and circular hierarchies are always reported as errors.

## Development and contribution

1. Install dependencies with `npm install`. With NPM v7+, use `npm install --legacy-peer-deps`.
1. `npm start` bundles the widget on every change into `dist` and the Mendix test project.
1. `npm run test:unit` runs the unit tests (Node's built-in test runner).
1. `npm run lint` checks the code style.
