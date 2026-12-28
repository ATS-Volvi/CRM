import express, { Express } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import path from "path";
import v1Router from "./src/routes/v1";
import { setupSwagger } from "./src/swagger";

function getStorageCspOrigin(): string | null {
  const driver = (process.env.STORAGE_DRIVER || "local").toLowerCase();
  if (driver !== "s3") {
    return null;
  }

  const endpoint = process.env.S3_ENDPOINT || process.env.AWS_ENDPOINT_URL;
  if (endpoint && endpoint.trim()) {
    try {
      const raw = endpoint.trim();
      const withProtocol = raw.startsWith("http://") || raw.startsWith("https://") ? raw : `https://${raw}`;
      return new URL(withProtocol).origin;
    } catch {
      return null;
    }
  }

  return "https://*.amazonaws.com";
}

export function createServer(): Express {
  const app = express();

  // Trust Render reverse proxy / load balancer for accurate client IP resolution
  app.set("trust proxy", 1);

  const storageOrigin = getStorageCspOrigin();
  const defaultDirectives = helmet.contentSecurityPolicy.getDefaultDirectives();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
      contentSecurityPolicy: {
        directives: {
          ...defaultDirectives,
          "connect-src": [
            "'self'",
            "https://router.project-osrm.org",
            ...(storageOrigin ? [storageOrigin] : []),
          ],
          "img-src": [
            "'self'",
            "data:",
            "blob:",
            "https://*.basemaps.cartocdn.com",
            "https://*.tile.openstreetmap.org",
            ...(storageOrigin ? [storageOrigin] : []),
          ],
          "media-src": ["'self'", "data:", "blob:", ...(storageOrigin ? [storageOrigin] : []), "https:"],
          ...(storageOrigin
            ? {
                "frame-src": ["'self'", storageOrigin],
                "object-src": ["'self'", storageOrigin],
              }
            : {}),
        },
      },
    })
  );
  // Universal Cross-Origin Resource Sharing (CORS) handler for FaceWeb & external forms
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      // Only set credentials for authenticated CRM API routes, NOT public lead ingestion
      if (!req.path.includes("/public/leads")) {
        res.setHeader("Access-Control-Allow-Credentials", "true");
      }
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, Accept, Origin");
    }
    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }
    next();
  });
  app.use(express.json({ verify: (req: any, _res, buf) => { req.rawBody = buf; } }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use("/static", express.static(path.join(__dirname, "public")));

  app.get(["/api/health", "/health"], (_req, res) => {
    res.json({ status: "ok", service: "nexus-crm-backend" });
  });

  app.get(["/api/health/automation", "/health/automation"], async (_req, res) => {
    try {
      const { getAutomationHealth } = require("./src/services/siteInspectionAutomationScanner");
      const health = await getAutomationHealth();
      res.json(health);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get(["/api/db-health", "/db-health"], async (_req, res) => {
    const { sequelize } = require("@nexus-crm/database");
    try {
      await sequelize.authenticate();
      const userCount = await sequelize.models.User?.count().catch((e: any) => `table_error: ${e.message}`);
      res.json({
        status: "connected",
        database: "postgres",
        userCount,
        hasDatabaseUrl: !!process.env.DATABASE_URL
      });
    } catch (err: any) {
      res.status(500).json({
        status: "database_connection_failed",
        error: err.message,
        detail: err.parent?.message || err.original?.message || err.message,
        code: err.parent?.code || err.original?.code
      });
    }
  });

  setupSwagger(app);

  app.use(["/api/v1", "/v1"], v1Router);

  // Robust SPA build path resolution across Render/Docker/Local environments (Vercel serves frontend statically directly)
  if (!process.env.VERCEL) {
    const fs = require("fs");
    const possiblePaths = [
      path.join(process.cwd(), "../frontend/dist"),
      path.join(process.cwd(), "frontend/dist"),
      path.resolve(__dirname, "../../../frontend/dist"),
      path.resolve(__dirname, "../../frontend/dist"),
      path.resolve(__dirname, "../frontend/dist")
    ];
    const frontendBuildPath = possiblePaths.find(p => fs.existsSync(p)) || possiblePaths[0];
    app.use(express.static(frontendBuildPath));

    // SPA routing fallback for Client-side React Router paths
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api") || req.path.startsWith("/static") || req.path.startsWith("/api-docs")) {
        return next();
      }
      const indexPath = path.join(frontendBuildPath, "index.html");
      if (fs.existsSync(indexPath)) {
        return res.sendFile(indexPath);
      }
      next();
    });
  }

  // 404 JSON fallback for unmatched API routes
  app.all("*", (req, res) => {
    res.status(404).json({ error: "Endpoint not found", path: req.path });
  });

  // Global error handler to ensure JSON response for API calls
  app.use((err: any, _req: any, res: any, _next: any) => {
    console.error("[EXPRESS ERROR]", err);
    if (err?.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ error: "Uploaded file is too large (maximum 100 MB allowed)." });
    }
    res.status(err.status || 500).json({
      error: err.message || "Internal Server Error"
    });
  });

  return app;
}
