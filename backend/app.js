import express from "express";
import session from "express-session";
import path from "node:path";
import { adminPort, port } from "./config/ports.js";
import { projectDirectory } from "./config/database.js";
import { loadUser } from "./middleware/auth.js";
import { registerAdminApiRoutes } from "./routes/admin-api.js";
import { registerAdminAuthRoutes } from "./routes/admin-auth.js";
import { registerAdminRoutes } from "./routes/admin.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerBookingRoutes } from "./routes/bookings.js";
import { registerProfileRoutes } from "./routes/profile.js";
import { registerRoomRoutes } from "./routes/rooms.js";

export const app = express();
export const adminApp = express();

function createSessionMiddleware({ name, secret }) {
  return session({
    name,
    secret,
    store: new session.MemoryStore(),
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  });
}

const customerSessionMiddleware = createSessionMiddleware({
  name: "hotel_session",
  secret: process.env.SESSION_SECRET || "local-hotel-session-secret-change-in-production",
});
const adminSessionMiddleware = createSessionMiddleware({
  name: "hotel_admin_session",
  secret: process.env.ADMIN_SESSION_SECRET || process.env.SESSION_SECRET ||
    "local-hotel-admin-session-secret-change-in-production",
});

function configureApp(server, isAdminServer = false) {
  server.set("view engine", "ejs");
  server.set("views", path.join(projectDirectory, "ALLejs", "globalEJS"));
  server.use("/images", express.static(path.join(projectDirectory, "images")));
  server.use("/globalCSS", express.static(path.join(projectDirectory, "ALLejs", "globalCSS")));
  server.use("/globalJS", express.static(path.join(projectDirectory, "ALLejs", "globalJS")));
  if (isAdminServer) {
    const adminAssets = new Set(["app.js", "styles.css", "login.js", "login.css"]);
    server.use("/admin-fonts/manrope", express.static(
      path.join(projectDirectory, "node_modules", "@fontsource-variable", "manrope"),
      { index: false },
    ));
    server.use("/admin-fonts/cormorant-garamond", express.static(
      path.join(projectDirectory, "node_modules", "@fontsource-variable", "cormorant-garamond"),
      { index: false },
    ));
    server.get("/admin-assets/:assetName", (req, res, next) => {
      if (!adminAssets.has(req.params.assetName)) return next();
      res.sendFile(path.join(projectDirectory, "adminpanel", req.params.assetName));
    });
  }
  server.use(express.urlencoded({ extended: false, limit: "150mb" }));
  server.use(express.json({ limit: "150mb" }));
  server.use(isAdminServer ? adminSessionMiddleware : customerSessionMiddleware);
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

registerAuthRoutes(app);
registerRoomRoutes(app, adminApp);
registerBookingRoutes(app);
registerProfileRoutes(app);
registerAdminAuthRoutes(adminApp);
registerAdminRoutes(adminApp);
registerAdminApiRoutes(adminApp);
