import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { Express } from 'express';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Nexus CRM API',
      version: '1.0.0',
      description: 'API Documentation for Nexus CRM Backend',
    },
    servers: [
      {
        url: `${(process.env.BASE_URL || 'http://localhost:5506').replace(/\/+$/, '')}/api/v1`,
        description: process.env.BASE_URL ? 'API Server' : 'Local Development Server',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Enter your JWT token here to authenticate',
        },
      },
    },
    security: [
      {
        bearerAuth: [],
      },
    ],
  },
  apis: ['./src/routes/*.ts', './src/controllers/*.ts'], // Scan for JSDoc comments
};

let specs: any = {
  openapi: '3.0.0',
  info: {
    title: 'Nexus CRM API',
    version: '1.0.0',
    description: 'API Documentation for Nexus CRM Backend',
  },
  paths: {},
};

try {
  specs = swaggerJsdoc(options);
} catch (err) {
  console.warn('[Swagger] Unable to parse JSDoc annotations in current runtime:', err);
}

export const setupSwagger = (app: Express) => {
  try {
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs, { explorer: true }));
  } catch (err) {
    console.warn('[Swagger] Error mounting swagger UI:', err);
  }
};
