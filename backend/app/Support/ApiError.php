<?php

declare(strict_types=1);

namespace App\Support;

final class ApiError
{
    /**
     * @param  array<string, mixed>  $details
     * @return array{error: array{code: string, message: string, details: array<string, mixed>}}
     */
    public static function make(string $code, string $message, array $details = []): array
    {
        return [
            'error' => [
                'code' => $code,
                'message' => $message,
                'details' => $details,
            ],
        ];
    }
}
