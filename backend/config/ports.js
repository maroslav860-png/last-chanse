export const port = Number(process.env.PORT || 3000);
export const adminPort = Number(process.env.ADMIN_PORT || 3001);

if (!Number.isInteger(port) || port < 1 || port > 65535 ||
    !Number.isInteger(adminPort) || adminPort < 1 || adminPort > 65535 ||
    port === adminPort) {
  throw new Error("PORT и ADMIN_PORT должны быть разными допустимыми портами.");
}
