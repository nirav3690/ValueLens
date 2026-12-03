const { randomBytes } = require('node:crypto');

const localSecret = randomBytes(32).toString('hex');

module.exports = function getJwtSecret() {
  const configured = process.env.JWT_SECRET?.trim();
  return configured?.length >= 32 && configured !== 'valuelens_super_secure_jwt_secret_nirav_2026'
    ? configured
    : localSecret;
};
