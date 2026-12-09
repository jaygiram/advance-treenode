import type { ListValue } from "mendix";

/**
 * A finite ListValue limit exposes only part of the datasource, which is insufficient for deriving a
 * complete tree. Passing undefined resets the limit to Mendix's unlimited default. This is supported
 * for every datasource type: XPath/Database retrieves the unpaged result from the server, while other
 * sources expose the complete returned list through the client-side paging layer.
 */
export function requestFullDataSource(dataSource: Pick<ListValue, "limit" | "setLimit">): void {
    if (Number.isFinite(dataSource.limit)) {
        dataSource.setLimit(undefined);
    }
}
