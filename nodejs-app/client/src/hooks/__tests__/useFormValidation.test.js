import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import useFormValidation, { validators } from '../useFormValidation';

describe('validators', () => {
  describe('required', () => {
    it('should return error for empty string', () => {
      expect(validators.required('')).toBe('Bu alan zorunludur');
    });

    it('should return error for null', () => {
      expect(validators.required(null)).toBe('Bu alan zorunludur');
    });

    it('should return error for undefined', () => {
      expect(validators.required(undefined)).toBe('Bu alan zorunludur');
    });

    it('should return error for empty array', () => {
      expect(validators.required([])).toBe('Bu alan zorunludur');
    });

    it('should return null for non-empty string', () => {
      expect(validators.required('hello')).toBeNull();
    });

    it('should return null for non-empty array', () => {
      expect(validators.required([1, 2])).toBeNull();
    });

    it('should return null for number zero (truthy check)', () => {
      expect(validators.required(0)).toBeNull();
    });
  });

  describe('email', () => {
    it('should return null for empty value', () => {
      expect(validators.email('')).toBeNull();
    });

    it('should return null for valid email', () => {
      expect(validators.email('test@example.com')).toBeNull();
    });

    it('should return error for invalid email without @', () => {
      expect(validators.email('invalid')).toBe('Gecerli bir e-posta adresi girin');
    });

    it('should return error for email without domain', () => {
      expect(validators.email('user@')).toBe('Gecerli bir e-posta adresi girin');
    });

    it('should return error for email without TLD', () => {
      expect(validators.email('user@domain')).toBe('Gecerli bir e-posta adresi girin');
    });
  });

  describe('minLength', () => {
    it('should return null for empty value', () => {
      expect(validators.minLength(3)('')).toBeNull();
    });

    it('should return null when length meets minimum', () => {
      expect(validators.minLength(3)('abc')).toBeNull();
    });

    it('should return null when length exceeds minimum', () => {
      expect(validators.minLength(3)('abcdef')).toBeNull();
    });

    it('should return error when length is below minimum', () => {
      const result = validators.minLength(5)('ab');
      expect(result).toContain('5');
    });
  });

  describe('maxLength', () => {
    it('should return null for empty value', () => {
      expect(validators.maxLength(10)('')).toBeNull();
    });

    it('should return null when length is within max', () => {
      expect(validators.maxLength(5)('abc')).toBeNull();
    });

    it('should return null when length equals max', () => {
      expect(validators.maxLength(3)('abc')).toBeNull();
    });

    it('should return error when length exceeds max', () => {
      const result = validators.maxLength(3)('abcdef');
      expect(result).toContain('3');
    });
  });

  describe('min', () => {
    it('should return null for empty value', () => {
      expect(validators.min(5)('')).toBeNull();
    });

    it('should return null for null value', () => {
      expect(validators.min(5)(null)).toBeNull();
    });

    it('should return null when value meets minimum', () => {
      expect(validators.min(5)(5)).toBeNull();
    });

    it('should return null when value exceeds minimum', () => {
      expect(validators.min(5)(10)).toBeNull();
    });

    it('should return error when value is below minimum', () => {
      const result = validators.min(5)(3);
      expect(result).toContain('5');
    });
  });

  describe('max', () => {
    it('should return null for empty value', () => {
      expect(validators.max(10)('')).toBeNull();
    });

    it('should return null when value is within max', () => {
      expect(validators.max(10)(5)).toBeNull();
    });

    it('should return null when value equals max', () => {
      expect(validators.max(10)(10)).toBeNull();
    });

    it('should return error when value exceeds max', () => {
      const result = validators.max(10)(15);
      expect(result).toContain('10');
    });
  });

  describe('pattern', () => {
    it('should return null for empty value', () => {
      expect(validators.pattern(/^\d+$/, 'Must be numeric')('')).toBeNull();
    });

    it('should return null when value matches pattern', () => {
      expect(validators.pattern(/^\d+$/, 'Must be numeric')('123')).toBeNull();
    });

    it('should return error message when value does not match', () => {
      expect(validators.pattern(/^\d+$/, 'Must be numeric')('abc')).toBe('Must be numeric');
    });
  });

  describe('match', () => {
    it('should return null for empty value', () => {
      expect(validators.match('password', 'Sifre')('', { password: 'abc' })).toBeNull();
    });

    it('should return null when values match', () => {
      expect(validators.match('password', 'Sifre')('abc', { password: 'abc' })).toBeNull();
    });

    it('should return error when values do not match', () => {
      const result = validators.match('password', 'Sifre')('xyz', { password: 'abc' });
      expect(result).toContain('Sifre');
    });
  });

  describe('url', () => {
    it('should return null for empty value', () => {
      expect(validators.url('')).toBeNull();
    });

    it('should return null for valid URL', () => {
      expect(validators.url('https://example.com')).toBeNull();
    });

    it('should return error for invalid URL', () => {
      expect(validators.url('not-a-url')).toBe('Gecerli bir URL girin');
    });
  });

  describe('date', () => {
    it('should return null for empty value', () => {
      expect(validators.date('')).toBeNull();
    });

    it('should return null for valid date', () => {
      expect(validators.date('2024-01-15')).toBeNull();
    });

    it('should return error for invalid date', () => {
      expect(validators.date('not-a-date')).toBe('Gecerli bir tarih girin');
    });
  });

  describe('futureDate', () => {
    it('should return null for empty value', () => {
      expect(validators.futureDate('')).toBeNull();
    });

    it('should return null for a future date', () => {
      const futureDate = new Date();
      futureDate.setFullYear(futureDate.getFullYear() + 1);
      expect(validators.futureDate(futureDate.toISOString())).toBeNull();
    });

    it('should return error for a past date', () => {
      expect(validators.futureDate('2020-01-01')).toBe('Gelecekte bir tarih secin');
    });
  });
});

describe('useFormValidation', () => {
  const initialValues = { email: '', password: '', name: '' };
  const validationRules = {
    email: ['required', 'email'],
    password: ['required', validators.minLength(6)],
    name: ['required'],
  };

  describe('initial state', () => {
    it('should initialize with provided values', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      expect(result.current.values).toEqual(initialValues);
      expect(result.current.errors).toEqual({});
      expect(result.current.touched).toEqual({});
      expect(result.current.isSubmitting).toBe(false);
    });

    it('should initialize with default empty values', () => {
      const { result } = renderHook(() => useFormValidation());
      expect(result.current.values).toEqual({});
    });
  });

  describe('handleChange', () => {
    it('should update field value on change', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      act(() => {
        result.current.handleChange({
          target: { name: 'email', value: 'test@example.com', type: 'text' },
        });
      });

      expect(result.current.values.email).toBe('test@example.com');
    });

    it('should handle checkbox inputs', () => {
      const { result } = renderHook(() =>
        useFormValidation({ agree: false }, {})
      );

      act(() => {
        result.current.handleChange({
          target: { name: 'agree', value: '', type: 'checkbox', checked: true },
        });
      });

      expect(result.current.values.agree).toBe(true);
    });

    it('should validate in real-time if field was previously touched', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      // First touch the field via blur
      act(() => {
        result.current.handleBlur({ target: { name: 'email', value: '' } });
      });

      // Now change should trigger validation
      act(() => {
        result.current.handleChange({
          target: { name: 'email', value: 'invalid', type: 'text' },
        });
      });

      expect(result.current.errors.email).toBeTruthy();
    });

    it('should not validate if field was not touched', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      act(() => {
        result.current.handleChange({
          target: { name: 'email', value: 'invalid', type: 'text' },
        });
      });

      expect(result.current.errors.email).toBeUndefined();
    });
  });

  describe('handleBlur', () => {
    it('should mark field as touched on blur', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      act(() => {
        result.current.handleBlur({ target: { name: 'email', value: '' } });
      });

      expect(result.current.touched.email).toBe(true);
    });

    it('should validate field on blur', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      act(() => {
        result.current.handleBlur({ target: { name: 'email', value: '' } });
      });

      expect(result.current.errors.email).toBe('Bu alan zorunludur');
    });

    it('should set email format error for invalid email on blur', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      act(() => {
        result.current.handleBlur({ target: { name: 'email', value: 'notanemail' } });
      });

      expect(result.current.errors.email).toContain('e-posta');
    });

    it('should clear error on blur with valid value', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      // First trigger an error
      act(() => {
        result.current.handleBlur({ target: { name: 'email', value: '' } });
      });
      expect(result.current.errors.email).toBeTruthy();

      // Then fix it
      act(() => {
        result.current.handleBlur({ target: { name: 'email', value: 'valid@email.com' } });
      });
      expect(result.current.errors.email).toBeNull();
    });
  });

  describe('setValue', () => {
    it('should set a specific field value', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      act(() => {
        result.current.setValue('name', 'John');
      });

      expect(result.current.values.name).toBe('John');
    });

    it('should validate if field was previously touched', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      // Touch the field first
      act(() => {
        result.current.handleBlur({ target: { name: 'name', value: 'John' } });
      });

      // Now set an invalid value
      act(() => {
        result.current.setValue('name', '');
      });

      expect(result.current.errors.name).toBe('Bu alan zorunludur');
    });
  });

  describe('setFieldError', () => {
    it('should set an error for a specific field', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      act(() => {
        result.current.setFieldError('email', 'Custom error message');
      });

      expect(result.current.errors.email).toBe('Custom error message');
    });
  });

  describe('validateAll', () => {
    it('should return false and set errors for invalid form', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      let isValid;
      act(() => {
        isValid = result.current.validateAll();
      });

      expect(isValid).toBe(false);
      expect(result.current.errors.email).toBeTruthy();
      expect(result.current.errors.password).toBeTruthy();
      expect(result.current.errors.name).toBeTruthy();
    });

    it('should return true and clear errors for valid form', () => {
      const { result } = renderHook(() =>
        useFormValidation(
          { email: 'test@example.com', password: 'password123', name: 'John' },
          validationRules
        )
      );

      let isValid;
      act(() => {
        isValid = result.current.validateAll();
      });

      expect(isValid).toBe(true);
      expect(result.current.errors).toEqual({});
    });
  });

  describe('validateField', () => {
    it('should return null for field with no rules', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      const error = result.current.validateField('nonexistent', 'value');
      expect(error).toBeNull();
    });

    it('should return first error for field with multiple failing rules', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      // email field has ['required', 'email'] - empty string should fail 'required' first
      const error = result.current.validateField('email', '');
      expect(error).toBe('Bu alan zorunludur');
    });

    it('should support custom validator functions in rules', () => {
      const customRules = {
        age: [(value) => (value < 18 ? 'Must be 18 or older' : null)],
      };
      const { result } = renderHook(() => useFormValidation({ age: 15 }, customRules));

      const error = result.current.validateField('age', 15);
      expect(error).toBe('Must be 18 or older');
    });
  });

  describe('handleSubmit', () => {
    it('should call onSubmit when form is valid', async () => {
      const onSubmit = vi.fn();
      const { result } = renderHook(() =>
        useFormValidation(
          { email: 'test@example.com', password: 'password123', name: 'John' },
          validationRules
        )
      );

      await act(async () => {
        await result.current.handleSubmit(onSubmit)({ preventDefault: vi.fn() });
      });

      expect(onSubmit).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
        name: 'John',
      });
    });

    it('should not call onSubmit when form is invalid', async () => {
      const onSubmit = vi.fn();
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      await act(async () => {
        await result.current.handleSubmit(onSubmit)({ preventDefault: vi.fn() });
      });

      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('should mark all fields as touched on submit', async () => {
      const onSubmit = vi.fn();
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      await act(async () => {
        await result.current.handleSubmit(onSubmit)({ preventDefault: vi.fn() });
      });

      expect(result.current.touched.email).toBe(true);
      expect(result.current.touched.password).toBe(true);
      expect(result.current.touched.name).toBe(true);
    });

    it('should set isSubmitting during submit', async () => {
      let resolveSubmit;
      const onSubmit = vi.fn(
        () => new Promise((resolve) => { resolveSubmit = resolve; })
      );

      const { result } = renderHook(() =>
        useFormValidation(
          { email: 'test@example.com', password: 'password123', name: 'John' },
          validationRules
        )
      );

      let submitPromise;
      act(() => {
        submitPromise = result.current.handleSubmit(onSubmit)({ preventDefault: vi.fn() });
      });

      // isSubmitting should be true during async submit
      expect(result.current.isSubmitting).toBe(true);

      await act(async () => {
        resolveSubmit();
        await submitPromise;
      });

      expect(result.current.isSubmitting).toBe(false);
    });

    it('should set isSubmitting to false even if onSubmit throws', async () => {
      const onSubmit = vi.fn(() => Promise.reject(new Error('Submit failed')));

      const { result } = renderHook(() =>
        useFormValidation(
          { email: 'test@example.com', password: 'password123', name: 'John' },
          validationRules
        )
      );

      await act(async () => {
        try {
          await result.current.handleSubmit(onSubmit)({ preventDefault: vi.fn() });
        } catch (e) {
          // expected
        }
      });

      expect(result.current.isSubmitting).toBe(false);
    });

    it('should call preventDefault on the event', async () => {
      const onSubmit = vi.fn();
      const preventDefault = vi.fn();

      const { result } = renderHook(() =>
        useFormValidation(
          { email: 'test@example.com', password: 'password123', name: 'John' },
          validationRules
        )
      );

      await act(async () => {
        await result.current.handleSubmit(onSubmit)({ preventDefault });
      });

      expect(preventDefault).toHaveBeenCalled();
    });

    it('should handle submit without event', async () => {
      const onSubmit = vi.fn();
      const { result } = renderHook(() =>
        useFormValidation(
          { email: 'test@example.com', password: 'password123', name: 'John' },
          validationRules
        )
      );

      await act(async () => {
        await result.current.handleSubmit(onSubmit)();
      });

      expect(onSubmit).toHaveBeenCalled();
    });
  });

  describe('reset', () => {
    it('should reset to initial values', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      // Change some values
      act(() => {
        result.current.handleChange({
          target: { name: 'email', value: 'changed@email.com', type: 'text' },
        });
        result.current.handleBlur({ target: { name: 'name', value: '' } });
      });

      act(() => {
        result.current.reset();
      });

      expect(result.current.values).toEqual(initialValues);
      expect(result.current.errors).toEqual({});
      expect(result.current.touched).toEqual({});
      expect(result.current.isSubmitting).toBe(false);
    });

    it('should reset to provided new values', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      const newValues = { email: 'new@email.com', password: 'newpass', name: 'New Name' };
      act(() => {
        result.current.reset(newValues);
      });

      expect(result.current.values).toEqual(newValues);
      expect(result.current.errors).toEqual({});
      expect(result.current.touched).toEqual({});
    });
  });

  describe('getFieldProps', () => {
    it('should return correct field props', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      const fieldProps = result.current.getFieldProps('email');

      expect(fieldProps.name).toBe('email');
      expect(fieldProps.value).toBe('');
      expect(typeof fieldProps.onChange).toBe('function');
      expect(typeof fieldProps.onBlur).toBe('function');
      expect(fieldProps['aria-invalid']).toBe(false);
      expect(fieldProps['aria-describedby']).toBeUndefined();
    });

    it('should have aria-invalid true when there is an error', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      act(() => {
        result.current.setFieldError('email', 'Some error');
      });

      const fieldProps = result.current.getFieldProps('email');
      expect(fieldProps['aria-invalid']).toBe(true);
      expect(fieldProps['aria-describedby']).toBe('email-error');
    });

    it('should return default empty string for undefined value', () => {
      const { result } = renderHook(() => useFormValidation({}, {}));
      const fieldProps = result.current.getFieldProps('nonexistent');
      expect(fieldProps.value).toBe('');
    });
  });

  describe('getFieldError', () => {
    it('should return null if field is not touched', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      act(() => {
        result.current.setFieldError('email', 'Error exists');
      });

      expect(result.current.getFieldError('email')).toBeNull();
    });

    it('should return error if field is touched', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      act(() => {
        result.current.handleBlur({ target: { name: 'email', value: '' } });
      });

      expect(result.current.getFieldError('email')).toBe('Bu alan zorunludur');
    });
  });

  describe('isValid', () => {
    it('should be true when there are no errors', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));
      expect(result.current.isValid).toBe(true);
    });

    it('should be false when there are errors', () => {
      const { result } = renderHook(() => useFormValidation(initialValues, validationRules));

      act(() => {
        result.current.validateAll();
      });

      expect(result.current.isValid).toBe(false);
    });
  });
});
