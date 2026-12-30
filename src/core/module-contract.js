const REQUIRED_FIELDS = ['id', 'name', 'version'];

export function validateModuleDescriptor(descriptor) {
  if (!descriptor || typeof descriptor !== 'object' || Array.isArray(descriptor)) {
    return { valid: false, errors: ['Module descriptor must be an object.'] };
  }

  const errors = [];

  for (const field of REQUIRED_FIELDS) {
    if (typeof descriptor[field] !== 'string' || descriptor[field].trim() === '') {
      errors.push(`Module descriptor requires a non-empty string "${field}".`);
    }
  }

  if (descriptor.id && !/^[a-z][a-z0-9-]*$/.test(descriptor.id)) {
    errors.push('Module id must use lowercase letters, numbers and hyphens, and start with a letter.');
  }

  return { valid: errors.length === 0, errors };
}

export function assertUniqueModuleIds(descriptors) {
  const seen = new Set();

  for (const descriptor of descriptors) {
    const result = validateModuleDescriptor(descriptor);
    if (!result.valid) {
      throw new TypeError(result.errors.join(' '));
    }
    if (seen.has(descriptor.id)) {
      throw new Error(`Duplicate module id: ${descriptor.id}`);
    }
    seen.add(descriptor.id);
  }

  return true;
}
