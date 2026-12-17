import { adminPort, port } from "../config/ports.js";

export function getSiteUrl(req) {
  return `${req.protocol}://${req.hostname}:${port}`;
}

export function getAdminUrl(req) {
  return `${req.protocol}://${req.hostname}:${adminPort}/admin`;
}
