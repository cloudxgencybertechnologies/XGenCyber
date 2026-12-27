/**
 * Parses Zod error.format() details object into user-readable list of field error messages.
 */
export function parseValidationErrors(details: unknown): string[] {
  if (!details || typeof details !== 'object') return [];
  const detailsObj = details as Record<string, unknown>;
  const fields: string[] = [];

  for (const [key, val] of Object.entries(detailsObj)) {
    if (key === '_errors') continue;
    if (val && typeof val === 'object') {
      const fieldObj = val as Record<string, unknown>;
      const topErrors = Array.isArray(fieldObj._errors) ? (fieldObj._errors as string[]) : [];
      if (topErrors.length > 0) {
        fields.push(`${key}: ${topErrors.join(', ')}`);
      } else {
        let foundNested = false;
        for (const [subKey, subVal] of Object.entries(fieldObj)) {
          if (subKey === '_errors') continue;
          if (subVal && typeof subVal === 'object') {
            const subErrors = Array.isArray((subVal as Record<string, unknown>)._errors)
              ? ((subVal as Record<string, unknown>)._errors as string[])
              : [];
            if (subErrors.length > 0) {
              fields.push(`${key}.${subKey}: ${subErrors.join(', ')}`);
              foundNested = true;
            }
          }
        }
        if (!foundNested) {
          fields.push(key);
        }
      }
    } else {
      fields.push(key);
    }
  }

  return fields;
}

export interface MappedValidationErrors {
  fieldErrors: Record<string, string>;
  unmappedErrors: string[];
}

/**
 * Recursively maps Zod error.format() structure into dot-separated field paths (e.g., 'overview.0', 'audience.2.title')
 * and an array of root/unmapped error strings.
 */
export function mapValidationErrorsToFields(details: unknown): MappedValidationErrors {
  const fieldErrors: Record<string, string> = {};
  const unmappedErrors: string[] = [];

  if (!details || typeof details !== 'object') {
    if (typeof details === 'string' && details.trim().length > 0) {
      unmappedErrors.push(details.trim());
    }
    return { fieldErrors, unmappedErrors };
  }

  function traverse(node: unknown, path: string[]) {
    if (!node || typeof node !== 'object') return;
    const obj = node as Record<string, unknown>;

    if (Array.isArray(obj._errors) && obj._errors.length > 0) {
      const errorStrings = (obj._errors as unknown[]).filter(
        (e): e is string => typeof e === 'string' && e.trim().length > 0,
      );
      if (errorStrings.length > 0) {
        if (path.length === 0) {
          unmappedErrors.push(...errorStrings);
        } else {
          fieldErrors[path.join('.')] = errorStrings.join(', ');
        }
      }
    }

    for (const [key, val] of Object.entries(obj)) {
      if (key === '_errors') continue;
      traverse(val, [...path, key]);
    }
  }

  traverse(details, []);

  return { fieldErrors, unmappedErrors };
}
