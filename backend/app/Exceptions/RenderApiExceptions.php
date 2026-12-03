<?php

declare(strict_types=1);

namespace App\Exceptions;

use App\Support\ApiError;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Throwable;

final class RenderApiExceptions
{
    public static function render(Throwable $exception, Request $request): mixed
    {
        if (! $request->is('api/*')) {
            return null;
        }

        if ($exception instanceof ApiException) {
            return response()->json(
                ApiError::make($exception->errorCode, $exception->getMessage(), $exception->details),
                $exception->status,
            );
        }

        if ($exception instanceof ValidationException) {
            $errors = $exception->errors();
            $code = array_key_exists('consent.transmitToProvider', $errors) || array_key_exists('consent.transmitQuery', $errors)
                ? 'consent_required'
                : 'validation_failed';

            return response()->json(
                ApiError::make($code, 'The request is not valid.', $errors),
                422,
            );
        }

        if ($exception instanceof ThrottleRequestsException) {
            $retryAfter = $exception->getHeaders()['Retry-After'] ?? null;

            return response()->json(
                ApiError::make('rate_limited', 'Too many requests.', [
                    'retryAfterSeconds' => is_numeric($retryAfter) ? (int) $retryAfter : null,
                ]),
                429,
                $exception->getHeaders(),
            );
        }

        if ($exception instanceof AuthenticationException) {
            return response()->json(
                ApiError::make('unauthenticated', 'Authentication is required.'),
                401,
            );
        }

        if ($exception instanceof ModelNotFoundException || $exception instanceof NotFoundHttpException) {
            return response()->json(
                ApiError::make('not_found', 'The requested resource was not found.'),
                404,
            );
        }

        if ($exception instanceof HttpExceptionInterface) {
            return response()->json(
                ApiError::make('request_failed', 'The request could not be completed.'),
                $exception->getStatusCode(),
            );
        }

        return response()->json(
            ApiError::make('server_error', 'The request could not be completed.'),
            500,
        );
    }
}
