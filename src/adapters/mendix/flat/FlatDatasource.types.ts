import type { ListAttributeValue, ListReferenceValue, ListValue, ObjectItem } from "mendix";
import type { FlatTreeRecord, MissingParentReference, TreeValidationResult } from "../../../core/types/TreeData";
import type { TreeNode } from "../../../core/types/TreeNode";

export type FlatIdentityMapping =
    | {
          strategy: "objectGuid";
          nodeIdAttribute?: ListAttributeValue<string>;
      }
    | {
          strategy: "businessAttribute";
          nodeIdAttribute: ListAttributeValue<string>;
      };

export type FlatHierarchyMode = "attribute" | "association";

export type FlatOrphanHandling = "error" | "treatAsRoot";

export type FlatDatasourceInput = {
    dataSource?: ListValue;
    /**
     * "attribute" (default): the parent is read from `parentIdAttribute` and matched against the node ID.
     * "association": the parent is read from `parentAssociation`; node identity is always the Mendix object GUID.
     */
    hierarchyMode?: FlatHierarchyMode;
    parentIdAttribute?: ListAttributeValue<string>;
    parentAssociation?: ListReferenceValue;
    /** A parent value that is not a record itself but should be treated as the root (attribute mode). */
    rootParentId?: string;
    /** What to do with nodes whose parent is not in the data source. Defaults to "error". */
    orphanHandling?: FlatOrphanHandling;
    labelAttribute?: ListAttributeValue<string>;
    hierarchyCoverage: "complete" | "partial";
    previousRecords?: ReadonlyArray<FlatTreeRecord<never, ObjectItem>>;
} & FlatIdentityMapping;

export type FlatAttributeField = "nodeId" | "parentId" | "label";

type AttributeIssueBase = {
    kind: "attribute";
    field: FlatAttributeField;
    objectGuid: string;
};

export type FlatDatasourceAttributeIssue =
    | (AttributeIssueBase & { status: "loading" })
    | (AttributeIssueBase & { status: "unavailable" })
    | (AttributeIssueBase & { status: "missing-value" });

export type FlatDatasourceError =
    | {
          kind: "configuration";
          code:
              | "MISSING_DATASOURCE"
              | "MISSING_PARENT_MAPPING"
              | "MISSING_PARENT_ASSOCIATION_MAPPING"
              | "MISSING_NODE_ID_MAPPING";
      }
    | {
          kind: "datasource";
          code: "AVAILABLE_WITHOUT_ITEMS";
      }
    | {
          kind: "attribute";
          code: "ATTRIBUTE_UNAVAILABLE" | "ATTRIBUTE_MISSING_VALUE";
          field: FlatAttributeField;
          objectGuid: string;
      }
    | {
          kind: "identity";
          code: "EMPTY_NODE_ID";
          objectGuid: string;
      }
    | {
          kind: "hierarchy";
          code: "DUPLICATE_NODE_ID";
          ids: readonly string[];
      }
    | {
          kind: "hierarchy";
          code: "MISSING_PARENT";
          references: readonly MissingParentReference[];
      }
    | {
          kind: "hierarchy";
          code: "SELF_PARENT";
          nodeId: string;
      }
    | {
          kind: "hierarchy";
          code: "CYCLE";
          cycles: ReadonlyArray<readonly string[]>;
      };

export interface FlatDatasourcePage {
    offset: number;
    limit: number;
    hasMoreItems: boolean | undefined;
    totalCount: number | undefined;
}

type FlatDatasourceRecords = ReadonlyArray<FlatTreeRecord<never, ObjectItem>>;
type FlatDatasourceIssues = readonly FlatDatasourceAttributeIssue[];
type FlatDatasourceErrors = readonly FlatDatasourceError[];
type LoadingAttributeIssues = ReadonlyArray<Extract<FlatDatasourceAttributeIssue, { status: "loading" }>>;

export type FlatDatasourceResult = (
    | {
          dataSourceStatus: "unavailable";
          reason: "not-configured" | "value-unavailable";
          records: readonly [];
          staleRecords: readonly [];
          diagnostics: readonly [];
          errors: FlatDatasourceErrors;
          buildStatus: "deferred";
      }
    | {
          dataSourceStatus: "loading";
          records: readonly [];
          staleRecords: FlatDatasourceRecords;
          diagnostics: FlatDatasourceIssues;
          errors: FlatDatasourceErrors;
          buildStatus: "deferred";
      }
    | {
          dataSourceStatus: "available";
          completeness: "partial";
          page: FlatDatasourcePage;
          records: FlatDatasourceRecords;
          staleRecords: FlatDatasourceRecords;
          diagnostics: FlatDatasourceIssues;
          errors: FlatDatasourceErrors;
          buildStatus: "deferred" | "invalid";
          tree?: never;
      }
    | {
          dataSourceStatus: "available";
          completeness: "complete";
          records: FlatDatasourceRecords;
          staleRecords: FlatDatasourceRecords;
          diagnostics: LoadingAttributeIssues;
          errors: readonly [];
          buildStatus: "pending";
          validation?: never;
          tree?: never;
      }
    | {
          dataSourceStatus: "available";
          completeness: "complete";
          records: FlatDatasourceRecords;
          staleRecords: FlatDatasourceRecords;
          diagnostics: FlatDatasourceIssues;
          errors: FlatDatasourceErrors;
          buildStatus: "invalid";
          validation?: TreeValidationResult;
          tree?: never;
      }
    | {
          dataSourceStatus: "available";
          completeness: "complete";
          records: FlatDatasourceRecords;
          staleRecords: readonly [];
          diagnostics: readonly [];
          errors: readonly [];
          buildStatus: "ready";
          validation: TreeValidationResult;
          tree: ReadonlyArray<TreeNode<never, ObjectItem>>;
      }
) & {
    /** Non-fatal data-quality/configuration notes that do not prevent rendering the available rows. */
    warnings?: readonly string[];
};
