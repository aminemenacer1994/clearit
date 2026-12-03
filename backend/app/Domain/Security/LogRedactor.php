<?php

declare(strict_types=1);

namespace App\Domain\Security;

final class LogRedactor
{
    /** @var list<string> */
    private const SENSITIVE_KEYS = [
        'text',
        'document',
        'excerpt',
        'explanation',
        'prompt',
        'authorization',
        'password',
        'api_key',
        'apikey',
        'content',
        'pages',
        'title',
        'simplervariants',
        'materialfacts',
        'evidence',
        'result',
        'result_json',
        'token',
        'userjson',
        'system',
        'claim',
        'query',
    ];

    /**
     * @param  array<string, mixed>  $context
     * @return array<string, mixed>
     */
    public function redact(array $context): array
    {
        if (config('clearit.redact_logs') !== true) {
            return $context;
        }

        return $this->walk($context);
    }

    /**
     * @param  array<mixed>  $value
     * @return array<mixed>
     */
    private function walk(array $value): array
    {
        $redacted = [];
        foreach ($value as $key => $item) {
            if (is_string($key) && in_array(strtolower($key), self::SENSITIVE_KEYS, true)) {
                $redacted[$key] = '[redacted]';

                continue;
            }

            if (is_array($item)) {
                $redacted[$key] = $this->walk($item);

                continue;
            }

            if (is_string($item)) {
                $redacted[$key] = $this->scrub($item);

                continue;
            }

            $redacted[$key] = $item;
        }

        return $redacted;
    }

    private function scrub(string $value): string
    {
        $value = preg_replace('/Bearer\s+\S+/i', 'Bearer [redacted]', $value) ?? $value;
        $value = preg_replace('/\bsk-[A-Za-z0-9]+\b/', '[redacted]', $value) ?? $value;
        $value = preg_replace('/cit_[A-Fa-f0-9]{20,}/', '[redacted]', $value) ?? $value;

        return $value;
    }
}
