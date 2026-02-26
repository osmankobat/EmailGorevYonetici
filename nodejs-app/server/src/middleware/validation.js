// Input validation middleware using a simple schema validator
export function validate(schema) {
  return (req, res, next) => {
    const errors = [];

    for (const [field, rules] of Object.entries(schema)) {
      const value = req.body[field];

      for (const rule of rules) {
        const error = validateRule(field, value, rule);
        if (error) {
          errors.push(error);
          break; // Stop at first error for this field
        }
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({ errors });
    }

    next();
  };
}

function validateRule(field, value, rule) {
  switch (rule.type) {
    case 'required':
      if (value === undefined || value === null || value === '') {
        return { field, message: rule.message || `${field} is required` };
      }
      break;

    case 'string':
      if (value !== undefined && typeof value !== 'string') {
        return { field, message: rule.message || `${field} must be a string` };
      }
      break;

    case 'number':
      if (value !== undefined && typeof value !== 'number') {
        return { field, message: rule.message || `${field} must be a number` };
      }
      break;

    case 'email':
      if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        return { field, message: rule.message || `${field} must be a valid email` };
      }
      break;

    case 'minLength':
      if (value && value.length < rule.value) {
        return { field, message: rule.message || `${field} must be at least ${rule.value} characters` };
      }
      break;

    case 'maxLength':
      if (value && value.length > rule.value) {
        return { field, message: rule.message || `${field} must be at most ${rule.value} characters` };
      }
      break;

    case 'min':
      if (value !== undefined && value < rule.value) {
        return { field, message: rule.message || `${field} must be at least ${rule.value}` };
      }
      break;

    case 'max':
      if (value !== undefined && value > rule.value) {
        return { field, message: rule.message || `${field} must be at most ${rule.value}` };
      }
      break;

    case 'enum':
      if (value && !rule.values.includes(value)) {
        return { field, message: rule.message || `${field} must be one of: ${rule.values.join(', ')}` };
      }
      break;

    case 'array':
      if (value !== undefined && !Array.isArray(value)) {
        return { field, message: rule.message || `${field} must be an array` };
      }
      break;

    case 'pattern':
      if (value && !rule.regex.test(value)) {
        return { field, message: rule.message || `${field} format is invalid` };
      }
      break;

    case 'custom':
      if (rule.validate) {
        const result = rule.validate(value);
        if (result !== true) {
          return { field, message: result || `${field} is invalid` };
        }
      }
      break;
  }

  return null;
}

// Predefined validation schemas
export const schemas = {
  createTask: {
    title: [
      { type: 'required' },
      { type: 'string' },
      { type: 'minLength', value: 1 },
      { type: 'maxLength', value: 500 }
    ],
    priority: [
      { type: 'enum', values: ['low', 'medium', 'high', 'urgent'] }
    ],
    status: [
      { type: 'enum', values: ['pending', 'in_progress', 'completed', 'cancelled'] }
    ]
  },

  createComment: {
    content: [
      { type: 'required' },
      { type: 'string' },
      { type: 'minLength', value: 1 },
      { type: 'maxLength', value: 5000 }
    ],
    mentions: [
      { type: 'array' }
    ]
  },

  login: {
    email: [
      { type: 'required' },
      { type: 'email' }
    ],
    password: [
      { type: 'required' },
      { type: 'minLength', value: 6 }
    ]
  },

  register: {
    email: [
      { type: 'required' },
      { type: 'email' }
    ],
    username: [
      { type: 'required' },
      { type: 'minLength', value: 3 },
      { type: 'maxLength', value: 50 }
    ],
    password: [
      { type: 'required' },
      { type: 'minLength', value: 8 }
    ]
  }
};

// Re-export Zod-based validation for new code
export { zodValidate } from './zodValidation.js';
export * as zodSchemas from './zodSchemas.js';

export default validate;
