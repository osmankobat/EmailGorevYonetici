import { ZodError } from 'zod';

/**
 * Zod validation middleware factory.
 *
 * @param {import('zod').ZodSchema} schema  – A Zod schema to validate against.
 * @param {'body'|'params'|'query'} source  – Which part of the request to validate.
 * @returns {import('express').RequestHandler}
 */
export function zodValidate(schema, source = 'body') {
  return (req, res, next) => {
    try {
      const rawData = source === 'body'
        ? req.body
        : source === 'params'
          ? req.params
          : req.query;

      // Body boş veya parse edilememiş ise
      if (source === 'body' && (rawData === undefined || rawData === null || (typeof rawData === 'object' && Object.keys(rawData).length === 0))) {
        return res.status(400).json({
          error: 'Validation failed',
          details: [{ field: 'body', message: 'Request body boş veya geçersiz JSON formatında' }]
        });
      }

      const data = schema.parse(rawData);

      if (source === 'body') req.body = data;
      else if (source === 'params') req.params = data;
      else req.query = data;

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({
          error: 'Validation failed',
          details: error.errors.map(e => ({
            field: e.path.join('.'),
            message: e.message
          }))
        });
      }
      next(error);
    }
  };
}

export default zodValidate;
