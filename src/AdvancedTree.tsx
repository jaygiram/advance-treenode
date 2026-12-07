import { ReactElement } from "react";
import { HelloWorldSample } from "./components/HelloWorldSample";

import { AdvancedTreeContainerProps } from "../typings/AdvancedTreeProps";

import "./ui/AdvancedTree.css";

export function AdvancedTree({ sampleText }: AdvancedTreeContainerProps): ReactElement {
    return <HelloWorldSample sampleText={sampleText ? sampleText : "World"} />;
}
