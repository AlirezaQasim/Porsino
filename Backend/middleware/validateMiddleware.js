function validateBody(schema) {
  return (req, _res, next) => {
    req.body = schema.parse(req.body);
    next();
  };
}

function validateQuery(schema) {
  return (req, _res, next) => {
    req.validatedQuery = schema.parse(req.query);
    next();
  };
}

module.exports = { validateBody, validateQuery };
