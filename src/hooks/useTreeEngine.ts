import { useEffect, useState } from "react";
import { TreeEngine } from "../core/engine/TreeEngine";
import { TreeState } from "../core/types/TreeState";

interface EngineStateSnapshot<TMetadata, TSource> {
    engine: TreeEngine<TMetadata, TSource>;
    state: TreeState;
}

export function useTreeEngine<TMetadata, TSource>(engine: TreeEngine<TMetadata, TSource>): TreeState {
    const [snapshot, setSnapshot] = useState<EngineStateSnapshot<TMetadata, TSource>>(() => ({
        engine,
        state: engine.getState()
    }));
    const state = snapshot.engine === engine ? snapshot.state : engine.getState();

    useEffect(() => {
        let isActive = true;
        const updateSnapshot = (nextState: TreeState): void => {
            if (isActive) {
                setSnapshot({ engine, state: nextState });
            }
        };
        const unsubscribe = engine.subscribe(updateSnapshot);

        updateSnapshot(engine.getState());

        return () => {
            isActive = false;
            unsubscribe();
        };
    }, [engine]);

    return state;
}
