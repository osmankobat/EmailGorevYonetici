import { useState, useCallback } from 'react';

const validators = {
  required: (value) => {
    if (value === null || value === undefined || value === '') {
      return 'Bu alan zorunludur';
    }
    if (Array.isArray(value) && value.length === 0) {
      return 'Bu alan zorunludur';
    }
    return null;
  },

  email: (value) => {
    if (!value) return null;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(value) ? null : 'Geçerli bir e-posta adresi girin';
  },

  minLength: (min) => (value) => {
    if (!value) return null;
    return value.length >= min ? null : `En az ${min} karakter olmalıdır`;
  },

  maxLength: (max) => (value) => {
    if (!value) return null;
    return value.length <= max ? null : `En fazla ${max} karakter olmalıdır`;
  },

  min: (minVal) => (value) => {
    if (value === null || value === undefined || value === '') return null;
    return Number(value) >= minVal ? null : `En az ${minVal} olmalıdır`;
  },

  max: (maxVal) => (value) => {
    if (value === null || value === undefined || value === '') return null;
    return Number(value) <= maxVal ? null : `En fazla ${maxVal} olmalıdır`;
  },

  pattern: (regex, message) => (value) => {
    if (!value) return null;
    return regex.test(value) ? null : message;
  },

  match: (fieldName, fieldLabel) => (value, values) => {
    if (!value) return null;
    return value === values[fieldName] ? null : `${fieldLabel} ile eşleşmiyor`;
  },

  url: (value) => {
    if (!value) return null;
    try {
      new URL(value);
      return null;
    } catch {
      return 'Geçerli bir URL girin';
    }
  },

  date: (value) => {
    if (!value) return null;
    const date = new Date(value);
    return isNaN(date.getTime()) ? 'Geçerli bir tarih girin' : null;
  },

  futureDate: (value) => {
    if (!value) return null;
    const date = new Date(value);
    return date > new Date() ? null : 'Gelecekte bir tarih seçin';
  }
};

export default function useFormValidation(initialValues = {}, validationRules = {}) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateField = useCallback((name, value, allValues = values) => {
    const rules = validationRules[name];
    if (!rules) return null;

    const ruleList = Array.isArray(rules) ? rules : [rules];

    for (const rule of ruleList) {
      const error = typeof rule === 'function'
        ? rule(value, allValues)
        : validators[rule]?.(value, allValues);

      if (error) return error;
    }

    return null;
  }, [validationRules, values]);

  const validateAll = useCallback(() => {
    const newErrors = {};
    let isValid = true;

    for (const name of Object.keys(validationRules)) {
      const error = validateField(name, values[name], values);
      if (error) {
        newErrors[name] = error;
        isValid = false;
      }
    }

    setErrors(newErrors);
    return isValid;
  }, [validateField, validationRules, values]);

  const handleChange = useCallback((e) => {
    const { name, value, type, checked } = e.target;
    const newValue = type === 'checkbox' ? checked : value;

    setValues(prev => ({ ...prev, [name]: newValue }));

    // Real-time validation if field was touched
    if (touched[name]) {
      const error = validateField(name, newValue);
      setErrors(prev => ({ ...prev, [name]: error }));
    }
  }, [touched, validateField]);

  const handleBlur = useCallback((e) => {
    const { name, value } = e.target;

    setTouched(prev => ({ ...prev, [name]: true }));
    const error = validateField(name, value);
    setErrors(prev => ({ ...prev, [name]: error }));
  }, [validateField]);

  const setValue = useCallback((name, value) => {
    setValues(prev => ({ ...prev, [name]: value }));

    if (touched[name]) {
      const error = validateField(name, value);
      setErrors(prev => ({ ...prev, [name]: error }));
    }
  }, [touched, validateField]);

  const setFieldError = useCallback((name, error) => {
    setErrors(prev => ({ ...prev, [name]: error }));
  }, []);

  const reset = useCallback((newValues = initialValues) => {
    setValues(newValues);
    setErrors({});
    setTouched({});
    setIsSubmitting(false);
  }, [initialValues]);

  const handleSubmit = useCallback((onSubmit) => async (e) => {
    e?.preventDefault();

    // Mark all fields as touched
    const allTouched = {};
    Object.keys(validationRules).forEach(key => {
      allTouched[key] = true;
    });
    setTouched(allTouched);

    const isValid = validateAll();
    if (!isValid) return;

    setIsSubmitting(true);
    try {
      await onSubmit(values);
    } finally {
      setIsSubmitting(false);
    }
  }, [validateAll, validationRules, values]);

  const getFieldProps = useCallback((name) => ({
    name,
    value: values[name] ?? '',
    onChange: handleChange,
    onBlur: handleBlur,
    'aria-invalid': !!errors[name],
    'aria-describedby': errors[name] ? `${name}-error` : undefined
  }), [values, handleChange, handleBlur, errors]);

  const getFieldError = useCallback((name) => {
    return touched[name] ? errors[name] : null;
  }, [touched, errors]);

  return {
    values,
    errors,
    touched,
    isSubmitting,
    handleChange,
    handleBlur,
    handleSubmit,
    setValue,
    setFieldError,
    reset,
    validateField,
    validateAll,
    getFieldProps,
    getFieldError,
    isValid: Object.keys(errors).length === 0
  };
}

// Export validators for custom use
export { validators };
