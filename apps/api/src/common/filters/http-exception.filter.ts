import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { Request, Response } from 'express';
import { AuthUserSummary } from '@babar/shared-types';
import { ErrorMonitoringService } from '../../system/error-monitoring.service';

const HTTP_ERROR_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  408: 'REQUEST_TIMEOUT',
  409: 'CONFLICT',
  410: 'GONE',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  422: 'VALIDATION_ERROR',
  429: 'TOO_MANY_REQUESTS',
  500: 'INTERNAL_SERVER_ERROR',
  502: 'BAD_GATEWAY',
  503: 'SERVICE_UNAVAILABLE',
  504: 'GATEWAY_TIMEOUT',
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(
    @Optional() private readonly errorMonitoring?: ErrorMonitoringService,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { user?: AuthUserSummary }>();

    const requestId =
      (typeof request.headers?.['x-request-id'] === 'string' &&
        request.headers['x-request-id'].trim()) ||
      crypto.randomUUID();

    let status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    let errorCode = HTTP_ERROR_CODES[status] || 'HTTP_ERROR';
    let message = 'Internal server error';
    let details: unknown = undefined;
    let maintenance: unknown = undefined;
    const errorType =
      exception instanceof Error ? exception.name : 'UnknownException';

    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : null;

    if (typeof exceptionResponse === 'string') {
      message = exceptionResponse;
    } else if (exceptionResponse && typeof exceptionResponse === 'object') {
      const respObj = exceptionResponse as Record<string, unknown>;
      const rawMsg = respObj.message;
      if (Array.isArray(rawMsg)) {
        message = rawMsg.join(', ');
      } else if (typeof rawMsg === 'string' && rawMsg.trim()) {
        message = rawMsg;
      }
      if (typeof respObj.errorCode === 'string' && respObj.errorCode.trim()) {
        errorCode = respObj.errorCode;
      }
      details = respObj.errors ?? undefined;
      maintenance = respObj.maintenance ?? undefined;
    } else if (exception && typeof exception === 'object') {
      // Handle Prisma known errors and Multer upload errors gracefully
      const errObj = exception as {
        code?: string;
        name?: string;
        message?: string;
        stack?: string;
      };
      if (errObj.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        errorCode = 'CONFLICT';
        message = 'A conflicting record already exists with the provided unique value.';
      } else if (errObj.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        errorCode = 'NOT_FOUND';
        message = 'Requested record was not found.';
      } else if (errObj.code === 'P2003' || errObj.code === 'P2000') {
        status = HttpStatus.BAD_REQUEST;
        errorCode = 'BAD_REQUEST';
        message = 'Invalid reference or input value provided.';
      } else if (errObj.code === 'P2021' || errObj.code === 'P2022') {
        status = HttpStatus.SERVICE_UNAVAILABLE;
        errorCode = 'DATABASE_SCHEMA_NOT_READY';
        message = 'Database schema is not initialized. Please run pending migrations.';
        this.logger.error(
          `[${requestId}] Database schema mismatch (${errObj.code}) on ${request.method} ${request.url}. Ensure Prisma migrations are deployed.`,
        );
      } else if (errObj.code === 'LIMIT_FILE_SIZE') {
        status = HttpStatus.PAYLOAD_TOO_LARGE;
        errorCode = 'PAYLOAD_TOO_LARGE';
        message = 'Uploaded file exceeds the maximum allowed size limit.';
      } else if (errObj.code === 'LIMIT_UNEXPECTED_FILE') {
        status = HttpStatus.BAD_REQUEST;
        errorCode = 'BAD_REQUEST';
        message = 'Unexpected file upload field.';
      } else if (status === HttpStatus.INTERNAL_SERVER_ERROR) {
        this.logger.error(
          `[${requestId}] Unhandled exception on ${request.method} ${request.url}: ${errObj.message || 'Unknown error'}`,
          errObj.stack,
        );
      }
    }

    // Never expose internal secrets, database URLs, or local server paths in HTTP JSON
    const safeMessage =
      status === HttpStatus.INTERNAL_SERVER_ERROR && !exceptionResponse
        ? 'An unexpected server error occurred. Please try again or quote your reference ID.'
        : this.errorMonitoring
          ? this.errorMonitoring.scrubMessage(message)
          : message;

    const recorded = this.errorMonitoring?.recordError({
      statusCode: status,
      errorCode,
      errorType,
      route: request.originalUrl || request.url || '/',
      summary: message,
      requestId,
      userId: request.user?.id ?? null,
      ipAddress: request.ip,
      userAgent:
        typeof request.headers?.['user-agent'] === 'string'
          ? request.headers['user-agent']
          : undefined,
    });

    const referenceId =
      recorded?.referenceId ||
      this.errorMonitoring?.createReferenceId() ||
      `ERR-${requestId.slice(0, 8).toUpperCase()}`;

    response.setHeader('x-request-id', requestId);
    response.status(status).json({
      success: false,
      statusCode: status,
      errorCode,
      message: safeMessage,
      errors: details,
      referenceId,
      requestId,
      ...(maintenance ? { maintenance } : {}),
      path: (request.originalUrl || request.url || '/').split('?')[0],
      timestamp: new Date().toISOString(),
    });
  }
}
