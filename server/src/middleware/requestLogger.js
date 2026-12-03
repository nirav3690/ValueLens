/**
 * Logs each HTTP request with method, path, response status, and execution time.
 *
 * @param {import('express').Request} req - Incoming HTTP request.
 * @param {import('express').Response} res - Outgoing HTTP response.
 * @param {import('express').NextFunction} next - Next middleware callback.
 */
const requestLogger = (req, res, next) => {
  const startedAt = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    if (process.env.NODE_ENV !== 'test') {
      console.log(`[HTTP] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${durationMs}ms)`);
    }
  });
  next();
};

module.exports = requestLogger;

