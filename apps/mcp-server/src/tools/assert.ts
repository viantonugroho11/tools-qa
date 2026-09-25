import { AssertionInputSchema, evaluate } from "../testing/assertions.js";

export const AssertToolInputSchema = AssertionInputSchema;
export type AssertToolInput = typeof AssertionInputSchema._type;

export function assertTool(input: AssertToolInput) {
  return evaluate(input);
}
