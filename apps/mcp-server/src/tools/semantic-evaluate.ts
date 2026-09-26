import { z } from "zod";
import { fetch } from "undici";

export const SemanticEvaluateInputSchema = z.object({
  criterion: z.string().describe("what to judge, e.g. 'is this error message clear and actionable?'"),
  actual: z.string().describe("the text/output being judged"),
  reference: z.string().optional().describe("optional gold reference for semantic equivalence"),
});

export type SemanticEvaluateInput = z.infer<typeof SemanticEvaluateInputSchema>;

/**
 * LLM-based judgment. NEVER a deterministic pass. Result is always tagged
 * kind: "llm_judgment" so the report layer cannot count it as a deterministic
 * pass. Requires an OpenAI-compatible endpoint via env; otherwise not_run.
 */
export async function semanticEvaluate(input: SemanticEvaluateInput) {
  const base = process.env.AI_SELF_TEST_LLM_BASE_URL;
  const key = process.env.AI_SELF_TEST_LLM_API_KEY;
  const model = process.env.AI_SELF_TEST_LLM_MODEL ?? "gpt-4o-mini";
  if (!base || !key) {
    return {
      kind: "llm_judgment" as const,
      status: "not_run" as const,
      reason:
        "semantic_evaluate needs AI_SELF_TEST_LLM_BASE_URL and AI_SELF_TEST_LLM_API_KEY (OpenAI-compatible). Not configured.",
    };
  }

  const system =
    "You are a strict evaluator. Respond ONLY with compact JSON: " +
    '{"verdict":"pass"|"fail"|"unclear","explanation":"<one sentence>"}. ' +
    "Judge the ACTUAL text against the CRITERION. If a REFERENCE is given, judge semantic equivalence.";
  const user = [
    `CRITERION: ${input.criterion}`,
    input.reference ? `REFERENCE: ${input.reference}` : "",
    `ACTUAL: ${input.actual}`,
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const res = await fetch(`${base.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) {
      return { kind: "llm_judgment" as const, status: "not_run" as const, reason: `LLM endpoint ${res.status}` };
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content ?? "";
    let parsed: { verdict?: string; explanation?: string };
    try {
      parsed = JSON.parse(content);
    } catch {
      const m = content.match(/\{[\s\S]*\}/);
      parsed = m ? JSON.parse(m[0]) : { verdict: "unclear", explanation: content.slice(0, 200) };
    }
    const verdict = parsed.verdict === "pass" || parsed.verdict === "fail" ? parsed.verdict : "unclear";
    return {
      kind: "llm_judgment" as const,
      verdict,
      explanation: parsed.explanation ?? "",
      model,
    };
  } catch (err) {
    return {
      kind: "llm_judgment" as const,
      status: "not_run" as const,
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}
