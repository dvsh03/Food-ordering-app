import type { Request, Response } from 'express';
import { ApiErrorCode } from '@food-platform/shared';

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: ApiErrorCode.NOT_FOUND,
      message: `Route ${req.method} ${req.originalUrl} not found.`,
    },
  });
}
