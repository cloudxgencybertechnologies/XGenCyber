import type { Request, Response, NextFunction, RequestHandler } from 'express';
import type { ZodType, ZodError } from 'zod';
import { ErrorCodes } from '@site/shared';
import { logger, logValidationError } from '../lib/logger.js';

export interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const validated: {
        body?: unknown;
        query?: unknown;
        params?: unknown;
      } = {};

      if (schemas.body) {
        validated.body = schemas.body.parse(req.body);
        req.body = validated.body;
      }

      if (schemas.query) {
        // Express 5: req.query has only a getter on IncomingMessage prototype; DO NOT ASSIGN TO req.query!
        validated.query = schemas.query.parse(req.query);
      }

      if (schemas.params) {
        validated.params = schemas.params.parse(req.params);
      }

      req.validated = validated;
      res.locals.validated = validated;

      next();
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'issues' in err) {
        const zodErr = err as ZodError;
        logValidationError(logger, { requestId: req.id, path: req.path }, zodErr);

        const details = zodErr.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        }));

        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Validation failed',
            details,
          },
        });
        return;
      }
      next(err);
    }
  };
}
