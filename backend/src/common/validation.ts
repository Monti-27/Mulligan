import { StandardSchemaValidationPipe } from '@nestjs/common';
import { badRequest } from './api-exception.js';

export interface ValidationIssue {
  path: string;
  message: string;
}

/**
 * Validates `@Body({ schema })`, `@Query({ schema })` and `@Param({ schema })` with the shared Zod
 * schemas and rejects with `ApiError { code: 'invalid_request', details: issues }`.
 */
export function createValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) => {
      const details: ValidationIssue[] = issues.map((issue) => ({
        path: (issue.path ?? [])
          .map((segment) =>
            String(typeof segment === 'object' ? segment.key : segment),
          )
          .join('.'),
        message: issue.message,
      }));
      const first = details[0];
      const summary = first
        ? `${first.path ? `${first.path}: ` : ''}${first.message}`
        : 'Invalid request';
      return badRequest('invalid_request', summary, details);
    },
  });
}
