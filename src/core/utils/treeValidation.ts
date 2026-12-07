import { FlatTreeRecord, MissingParentReference, TreeValidationResult } from "../types/TreeData";

export function findDuplicateIds(records: ReadonlyArray<{ id: string }>): string[] {
    const seen = new Set<string>();
    const duplicates = new Set<string>();

    records.forEach(record => {
        if (seen.has(record.id)) {
            duplicates.add(record.id);
        } else {
            seen.add(record.id);
        }
    });

    return Array.from(duplicates);
}

export function findMissingParentReferences(
    records: ReadonlyArray<{ id: string; parentId: string | null }>
): MissingParentReference[] {
    const ids = new Set(records.map(record => record.id));

    return records.reduce<MissingParentReference[]>((missing, record) => {
        if (record.parentId !== null && !ids.has(record.parentId)) {
            missing.push({ nodeId: record.id, parentId: record.parentId });
        }
        return missing;
    }, []);
}

export function findCircularRelationships(records: ReadonlyArray<{ id: string; parentId: string | null }>): string[][] {
    const parentById = new Map<string, string | null>();
    records.forEach(record => {
        if (!parentById.has(record.id)) {
            parentById.set(record.id, record.parentId);
        }
    });

    const completed = new Set<string>();
    const cycles: string[][] = [];

    parentById.forEach((_parentId, startId) => {
        if (completed.has(startId)) {
            return;
        }

        const path: string[] = [];
        const pathIndexes = new Map<string, number>();
        let currentId: string | null = startId;

        while (currentId !== null && parentById.has(currentId) && !completed.has(currentId)) {
            const cycleStart = pathIndexes.get(currentId);
            if (cycleStart !== undefined) {
                cycles.push(path.slice(cycleStart));
                break;
            }

            pathIndexes.set(currentId, path.length);
            path.push(currentId);
            currentId = parentById.get(currentId) ?? null;
        }

        path.forEach(id => completed.add(id));
    });

    return cycles;
}

export function validateFlatTreeRecords<TMetadata, TSource>(
    records: ReadonlyArray<FlatTreeRecord<TMetadata, TSource>>
): TreeValidationResult {
    const duplicateIds = findDuplicateIds(records);
    const missingParentReferences = findMissingParentReferences(records);
    const circularRelationships = findCircularRelationships(records);

    return {
        duplicateIds,
        missingParentReferences,
        circularRelationships,
        isValid: duplicateIds.length === 0 && missingParentReferences.length === 0 && circularRelationships.length === 0
    };
}
