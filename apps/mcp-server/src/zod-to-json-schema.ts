import type { z } from "zod";

type JsonSchema = Record<string, unknown>;

export function zodToJsonSchema(schema: z.ZodTypeAny): JsonSchema {
  return convert(schema);
}

function convert(s: z.ZodTypeAny): JsonSchema {
  const out = convertInner(s);
  const description = (s as { description?: string }).description;
  if (description && out.description === undefined) out.description = description;
  return out;
}

function convertInner(s: z.ZodTypeAny): JsonSchema {
  const def = (s._def ?? {}) as { typeName?: string } & Record<string, unknown>;
  const tn = def.typeName;
  switch (tn) {
    case "ZodString":
      return { type: "string" };
    case "ZodNumber": {
      const checks = (def as unknown as { checks?: Array<{ kind: string }> }).checks ?? [];
      return { type: checks.some((c) => c.kind === "int") ? "integer" : "number" };
    }
    case "ZodBoolean":
      return { type: "boolean" };
    case "ZodNull":
      return { type: "null" };
    case "ZodAny":
    case "ZodUnknown":
      return {};
    case "ZodEnum": {
      const values = (def as unknown as { values: string[] }).values;
      return { type: "string", enum: values };
    }
    case "ZodLiteral":
      return { const: (def as unknown as { value: unknown }).value };
    case "ZodOptional":
      return convert((def as unknown as { innerType: z.ZodTypeAny }).innerType);
    case "ZodDefault": {
      const inner = convert((def as unknown as { innerType: z.ZodTypeAny }).innerType);
      const dv = (def as unknown as { defaultValue: () => unknown }).defaultValue();
      return dv !== undefined && (typeof dv !== "object" || Array.isArray(dv)) ? { ...inner, default: dv } : inner;
    }
    case "ZodNullable": {
      const inner = convert((def as unknown as { innerType: z.ZodTypeAny }).innerType);
      return { anyOf: [inner, { type: "null" }] };
    }
    case "ZodArray": {
      const item = convert((def as unknown as { type: z.ZodTypeAny }).type);
      return { type: "array", items: item };
    }
    case "ZodObject": {
      const shape = (s as unknown as { shape: Record<string, z.ZodTypeAny> }).shape;
      const properties: Record<string, JsonSchema> = {};
      const required: string[] = [];
      for (const [k, v] of Object.entries(shape)) {
        properties[k] = convert(v);
        const nested = (v._def ?? {}) as { typeName?: string };
        if (nested.typeName !== "ZodOptional" && nested.typeName !== "ZodDefault") required.push(k);
      }
      const out: JsonSchema = { type: "object", properties };
      if (required.length) out.required = required;
      return out;
    }
    case "ZodRecord":
      return {
        type: "object",
        additionalProperties: convert((def as unknown as { valueType: z.ZodTypeAny }).valueType),
      };
    case "ZodUnion":
    case "ZodDiscriminatedUnion": {
      const options = (def as unknown as { options: z.ZodTypeAny[] }).options;
      return { anyOf: options.map(convert) };
    }
    case "ZodEffects":
      return convert((def as unknown as { schema: z.ZodTypeAny }).schema);
    default:
      return {};
  }
}
