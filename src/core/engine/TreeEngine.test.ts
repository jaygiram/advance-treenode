import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { TreeNode } from "../types/TreeNode";
import {
    CircularTreeHierarchyError,
    DuplicateTreeNodeIdError,
    InvalidTreeHierarchyError,
    MissingTreeParentError,
    TreeEngine,
    UnknownTreeNodeError
} from "./index";

function createNode(
    id: string,
    parentId: string | null,
    children: TreeNode[] = [],
    state: Partial<Pick<TreeNode, "expanded" | "selected" | "disabled" | "loading">> = {}
): TreeNode {
    return {
        id,
        parentId,
        label: id,
        level: 0,
        children,
        expandable: children.length > 0,
        expanded: false,
        selected: false,
        disabled: false,
        loading: false,
        ...state
    };
}

function createHierarchy(): TreeNode[] {
    const leaf = createNode("leaf", "child");
    const child = createNode("child", "root", [leaf]);
    const root = createNode("root", null, [child, createNode("sibling", "root")]);
    return [root, createNode("other-root", null)];
}

describe("TreeEngine initialization", () => {
    it("clones input nodes and initializes expansion and selection state", () => {
        const roots = createHierarchy();
        roots[0].expanded = true;
        roots[0].children[0].selected = true;

        const engine = new TreeEngine(roots);

        assert.equal(engine.getNodeCount(), 5);
        assert.deepEqual(
            engine.getRootNodes().map(node => node.id),
            ["root", "other-root"]
        );
        assert.equal(engine.isExpanded("root"), true);
        assert.equal(engine.isSelected("child"), true);
        assert.equal(engine.getNode("root")?.children[0].level, 1);
        engine.collapseNode("root");
        assert.equal(roots[0].expanded, true);
    });

    it("supports empty trees", () => {
        const engine = new TreeEngine();

        assert.equal(engine.getNodeCount(), 0);
        assert.deepEqual(engine.getRootNodes(), []);
        assert.deepEqual(engine.getVisibleNodes(), []);
        assert.deepEqual(engine.getSelectedNodes(), []);
    });
});

describe("TreeEngine expansion", () => {
    it("allows leaf expansion when configured for attached node content", () => {
        const defaultEngine = new TreeEngine([createNode("plain-leaf", null)]);
        const contentEngine = new TreeEngine([createNode("content-leaf", null)], { allowLeafExpansion: true });

        assert.equal(defaultEngine.isExpandable("plain-leaf"), false);
        assert.equal(contentEngine.isExpandable("content-leaf"), true);
        assert.equal(defaultEngine.hasChildren("plain-leaf"), false);
        assert.equal(contentEngine.hasChildren("content-leaf"), false);

        contentEngine.expandNode("content-leaf");
        assert.equal(contentEngine.isExpanded("content-leaf"), true);
        assert.deepEqual(
            contentEngine.getVisibleNodes().map(node => node.id),
            ["content-leaf"]
        );
    });

    it("expands and collapses only the requested node while retaining descendant state", () => {
        const engine = new TreeEngine(createHierarchy());
        assert.equal(engine.hasChildren("root"), true);
        assert.equal(engine.hasChildren("leaf"), false);
        engine.expandNode("root");
        engine.expandNode("child");

        engine.collapseNode("root");

        assert.equal(engine.isExpanded("root"), false);
        assert.equal(engine.isExpanded("child"), true);
        assert.equal(engine.isExpanded("other-root"), false);
        engine.toggleNode("root");
        assert.equal(engine.isExpanded("root"), true);
        assert.equal(engine.isExpandable("leaf"), false);
    });

    it("expands all expandable nodes and collapses them all", () => {
        const engine = new TreeEngine(createHierarchy());

        engine.expandAll();
        assert.equal(engine.isExpanded("root"), true);
        assert.equal(engine.isExpanded("child"), true);

        engine.collapseAll();
        assert.equal(engine.isExpanded("root"), false);
        assert.equal(engine.isExpanded("child"), false);
    });

    it("expands only nodes above the configured depth", () => {
        const engine = new TreeEngine(createHierarchy());

        engine.expandToDepth(1);
        assert.equal(engine.isExpanded("root"), true);
        assert.equal(engine.isExpanded("other-root"), false);
        assert.equal(engine.isExpanded("child"), false);

        engine.expandToDepth(2);
        assert.equal(engine.isExpanded("child"), true);
        assert.equal(engine.isExpanded("leaf"), false);

        engine.expandAll();
        engine.expandToDepth(1);
        assert.equal(engine.isExpanded("root"), true);
        assert.equal(engine.isExpanded("child"), false);
    });

    it("expands only the ancestors needed to reveal a target", () => {
        const roots = createHierarchy();
        const engine = new TreeEngine(roots);

        engine.expandToNode("leaf");

        assert.equal(engine.isExpanded("root"), true);
        assert.equal(engine.isExpanded("child"), true);
        assert.equal(engine.isExpanded("other-root"), false);
        assert.equal(engine.isExpanded("leaf"), false);
    });
});

describe("TreeEngine selection and hierarchy queries", () => {
    it("supports multiple selections and selection clearing", () => {
        const engine = new TreeEngine(createHierarchy());
        engine.selectNode("root");
        engine.selectNode("leaf");
        engine.toggleSelection("root");

        assert.equal(engine.isSelected("root"), false);
        assert.deepEqual(
            engine.getSelectedNodes().map(node => node.id),
            ["leaf"]
        );

        engine.clearSelection();
        assert.deepEqual(engine.getSelectedNodes(), []);

        engine.selectNode("root");
        engine.selectNode("child");
        const selectedSubtreeNodes = engine.getSelectedNodes();
        assert.deepEqual(
            selectedSubtreeNodes.map(node => node.id),
            ["root", "child"]
        );
        assert.equal(selectedSubtreeNodes[1], selectedSubtreeNodes[0].children[0]);
    });

    it("returns parent, child, ancestor, descendant, and visible nodes in tree order", () => {
        const engine = new TreeEngine(createHierarchy());
        engine.expandNode("root");
        engine.expandNode("child");
        engine.selectNode("child");

        assert.equal(engine.getParent("leaf")?.id, "child");
        assert.deepEqual(
            engine.getChildren("root").map(node => node.id),
            ["child", "sibling"]
        );
        assert.deepEqual(
            engine.getAncestors("leaf").map(node => node.id),
            ["root", "child"]
        );
        assert.deepEqual(
            engine.getDescendants("root").map(node => node.id),
            ["child", "leaf", "sibling"]
        );
        assert.deepEqual(
            engine.getVisibleNodes().map(node => node.id),
            ["root", "child", "leaf", "sibling", "other-root"]
        );
        const rootSnapshot = engine.getNode("root");
        assert.equal(rootSnapshot?.expanded, true);
        assert.equal(rootSnapshot?.children[0].selected, true);
        assert.equal(engine.getVisibleNodes()[0].expanded, true);
        assert.deepEqual(
            engine.getVisibleNodes()[0].children.map(node => node.id),
            ["child", "sibling"]
        );

        engine.collapseNode("root");
        const collapsedVisibleNodes = engine.getVisibleNodes();
        assert.deepEqual(
            collapsedVisibleNodes.map(node => node.id),
            ["root", "other-root"]
        );
        assert.deepEqual(collapsedVisibleNodes[0].children, []);
        assert.equal(engine.isExpanded("child"), true);
    });
});

describe("TreeEngine validation and state", () => {
    it("applies unsubscription during notification to the next update", () => {
        const engine = new TreeEngine(createHierarchy());
        let firstListenerCalls = 0;
        let secondListenerCalls = 0;
        let unsubscribeSecond: () => void = () => undefined;

        engine.subscribe(() => {
            firstListenerCalls++;
            unsubscribeSecond();
        });
        unsubscribeSecond = engine.subscribe(() => {
            secondListenerCalls++;
        });

        engine.expandNode("root");
        assert.equal(firstListenerCalls, 1);
        assert.equal(secondListenerCalls, 1);

        engine.collapseNode("root");
        assert.equal(firstListenerCalls, 2);
        assert.equal(secondListenerCalls, 1);
    });

    it("notifies remaining listeners and rethrows a listener error after dispatch", () => {
        const engine = new TreeEngine(createHierarchy());
        const listenerError = new Error("subscriber failed");
        const calls: string[] = [];

        engine.subscribe(() => {
            calls.push("throwing");
            throw listenerError;
        });
        engine.subscribe(() => {
            calls.push("observer");
        });

        assert.throws(
            () => engine.expandNode("root"),
            error => error === listenerError
        );
        assert.deepEqual(calls, ["throwing", "observer"]);
        assert.equal(engine.isExpanded("root"), true);
    });

    it("gives each subscriber an isolated state snapshot", () => {
        const engine = new TreeEngine(createHierarchy());
        const observedExpandedStates: boolean[] = [];

        engine.subscribe(state => {
            (state.expandedNodeIds as Set<string>).clear();
            (state.selectedNodeIds as Set<string>).add("external-mutation");
        });
        engine.subscribe(state => {
            observedExpandedStates.push(state.expandedNodeIds.has("root"));
            assert.equal(state.selectedNodeIds.has("external-mutation"), false);
        });

        engine.expandNode("root");

        assert.deepEqual(observedExpandedStates, [true]);
        assert.equal(engine.isExpanded("root"), true);
        assert.equal(engine.isSelected("external-mutation"), false);
    });

    it("handles unknown IDs safely in queries and throws typed errors for mutations", () => {
        const engine = new TreeEngine(createHierarchy());

        assert.equal(engine.getNode("missing"), undefined);
        assert.equal(engine.isExpanded("missing"), false);
        assert.equal(engine.isExpandable("missing"), false);
        assert.deepEqual(engine.getChildren("missing"), []);
        assert.throws(() => engine.expandNode("missing"), UnknownTreeNodeError);
        assert.throws(() => engine.selectNode("missing"), UnknownTreeNodeError);
    });

    it("rejects duplicate IDs, missing parents, circular hierarchies, and inconsistent nesting", () => {
        assert.throws(
            () => new TreeEngine([createNode("duplicate", null), createNode("duplicate", null)]),
            DuplicateTreeNodeIdError
        );

        const missingParent = createNode("child", "missing");
        assert.throws(() => new TreeEngine([missingParent]), MissingTreeParentError);

        const cycleRoot = createNode("root", "child");
        const cycleChild = createNode("child", "root");
        cycleRoot.children.push(cycleChild);
        assert.throws(() => new TreeEngine([cycleRoot]), CircularTreeHierarchyError);

        const objectCycleRoot = createNode("object-root", null);
        const objectCycleChild = createNode("object-child", "object-root");
        objectCycleRoot.children.push(objectCycleChild);
        objectCycleChild.children.push(objectCycleRoot);
        assert.throws(() => new TreeEngine([objectCycleRoot]), CircularTreeHierarchyError);

        const wrongParent = createNode("child", "elsewhere");
        assert.throws(
            () => new TreeEngine([createNode("root", null, [wrongParent]), createNode("elsewhere", null)]),
            InvalidTreeHierarchyError
        );
    });

    it("keeps state updates immutable and notifies subscribers with isolated snapshots", () => {
        const engine = new TreeEngine(createHierarchy());
        const initialState = engine.getState();
        const observedUpdates: Array<[boolean, boolean]> = [];
        const unsubscribeMutatingListener = engine.subscribe(state => {
            if (state.expandedNodeIds.has("root") && !state.selectedNodeIds.has("leaf")) {
                engine.selectNode("leaf");
            }
            (state.expandedNodeIds as Set<string>).clear();
        });
        const unsubscribeObserver = engine.subscribe(state => {
            observedUpdates.push([state.expandedNodeIds.has("root"), state.selectedNodeIds.has("leaf")]);
        });

        engine.expandNode("root");

        assert.equal(initialState.expandedNodeIds.has("root"), false);
        assert.equal(engine.getState().expandedNodeIds.has("root"), true);
        assert.equal(engine.isSelected("leaf"), true);
        assert.deepEqual(observedUpdates, [
            [true, false],
            [true, true]
        ]);
        unsubscribeMutatingListener();
        unsubscribeObserver();

        const nodeSnapshot = engine.getNode("root");
        if (nodeSnapshot !== undefined) {
            nodeSnapshot.expanded = false;
            nodeSnapshot.children.splice(0);
        }
        assert.equal(engine.isExpanded("root"), true);
        assert.deepEqual(
            engine.getChildren("root").map(node => node.id),
            ["child", "sibling"]
        );
    });
});
