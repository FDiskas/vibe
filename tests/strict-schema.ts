/** What OpenAI refuses in an answer schema with `strict: true`. */
const UNSUPPORTED = [
  "allOf",
  "oneOf",
  "not",
  "if",
  "then",
  "else",
  "dependentRequired",
  "dependentSchemas",
  "propertyNames",
  "default",
];

type Schema = Readonly<Record<string, unknown>>;

const isObject = (value: unknown): value is Schema => typeof value === "object" && value !== null;

const problemsOfObject = (schema: Schema, path: string): string[] => {
  const keys = Object.keys(isObject(schema.properties) ? schema.properties : {});
  const required = Array.isArray(schema.required) ? schema.required : [];
  return [
    ...keys.filter((key) => !required.includes(key)).map((key) => `${path}: Missing '${key}'`),
    ...(schema.additionalProperties === false ? [] : [`${path}: additionalProperties`]),
  ];
};

/** Every reason why the provider would answer HTTP 400. An empty list means a valid schema. */
export const strictSchemaProblems = (schema: unknown, path = "root"): string[] => {
  if (!isObject(schema)) return [];
  const { properties, items, anyOf } = schema;
  return [
    ...UNSUPPORTED.filter((key) => key in schema).map((key) => `${path}: ${key}`),
    ...(schema.type === "object" ? problemsOfObject(schema, path) : []),
    ...Object.entries(isObject(properties) ? properties : {}).flatMap(([key, child]) =>
      strictSchemaProblems(child, `${path}.${key}`),
    ),
    ...strictSchemaProblems(items, `${path}[]`),
    ...(Array.isArray(anyOf) ? anyOf.flatMap((child) => strictSchemaProblems(child, path)) : []),
  ];
};
