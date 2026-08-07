export function validate(schema) {
  return (req, res, next) => {
    const toValidate = {};
    if (schema.shape && schema.shape.body) toValidate.body = req.body;
    // simpler: schema expects object with body/query/params keys OR flat
    // We support schema as zod object that validates { body, query, params }
    try {
      const parsed = schema.parse({
        body: req.body,
        query: req.query,
        params: req.params,
      });
      // replace with parsed values
      if (parsed.body) req.body = parsed.body;
      if (parsed.query) req.query = parsed.query;
      if (parsed.params) req.params = parsed.params;
      next();
    } catch (e) {
      const issues = e.errors || e.issues || [];
      const message = issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') || 'Validation failed';
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message } });
    }
  };
}

// flat body-only validator helper
export function validateBody(schema) {
  return (req, res, next) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (e) {
      const issues = e.errors || e.issues || [];
      const message = issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') || 'Validation failed';
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message } });
    }
  };
}
