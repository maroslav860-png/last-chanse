import express from "express";
import session from "express-session";
import path from "node:path";
import { adminPort, port } from "./config/ports.js";
import { projectDirectory } from "./config/database.js";
import { loadUser } from "./middleware/auth.js";
import { registerAdminRoutes } from "./routes/admin.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerBookingRoutes } from "./routes/bookings.js";
import { registerProfileRoutes } from "./routes/profile.js";
import { registerRoomRoutes } from "./routes/rooms.js";

export const app = express();
export const adminApp = express();

const sessionMiddleware = session({
  name: "hotel_session",
  secret: process.env.SESSION_SECRET || "local-hotel-session-secret-change-in-production",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  },
});

function configureApp(server, isAdminServer = false) {
  server.set("view engine", "ejs");
  server.set("views", path.join(projectDirectory, "ALLejs", "globalEJS"));
  server.use("/images", express.static(path.join(projectDirectory, "images")));
  server.use("/globalCSS", express.static(path.join(projectDirectory, "ALLejs", "globalCSS")));
  server.use("/globalJS", express.static(path.join(projectDirectory, "ALLejs", "globalJS")));
  if (isAdminServer) {
    server.use(express.static(path.join(projectDirectory, "adminpanel")));
  }
  server.use(express.urlencoded({ extended: false, limit: "150mb" }));
  server.use(express.json({ limit: "150mb" }));
  server.use(sessionMiddleware);
  server.use(loadUser);
  server.use((req, res, next) => {
    res.locals.user = req.user || null;
    const host = req.hostname;
    const siteOrigin = `${req.protocol}://${host}:${port}`;
    const adminOrigin = `${req.protocol}://${host}:${adminPort}`;
    res.locals.siteUrl = isAdminServer ? siteOrigin : "";
    res.locals.adminServerUrl = isAdminServer ? "" : adminOrigin;
    res.locals.adminPanelUrl = isAdminServer ? "/admin" : `${adminOrigin}/admin`;
    next();
  });
}

configureApp(app);
configureApp(adminApp, true);

registerRoomRoutes(app, adminApp);
registerAuthRoutes(app);
registerBookingRoutes(app);
registerProfileRoutes(app);
registerAdminRoutes(adminApp);
