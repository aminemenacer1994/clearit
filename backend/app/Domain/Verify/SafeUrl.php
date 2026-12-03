<?php

declare(strict_types=1);

namespace App\Domain\Verify;

final class SafeUrl
{
    public static function allowed(string $value): bool
    {
        $parts = parse_url($value);
        if (! is_array($parts)) {
            return false;
        }
        if (($parts['scheme'] ?? null) !== 'https') {
            return false;
        }
        if (isset($parts['user']) || isset($parts['pass'])) {
            return false;
        }
        if (isset($parts['port']) && (int) $parts['port'] !== 443) {
            return false;
        }
        $host = strtolower((string) ($parts['host'] ?? ''));
        $host = trim($host, '[]');
        if ($host === '' || self::blockedHost($host) || self::blockedAddress($host)) {
            return false;
        }

        return true;
    }

    private static function blockedHost(string $host): bool
    {
        return $host === 'localhost'
            || str_ends_with($host, '.localhost')
            || str_ends_with($host, '.local')
            || str_ends_with($host, '.internal')
            || $host === 'metadata.google.internal';
    }

    private static function blockedAddress(string $host): bool
    {
        if (str_starts_with($host, '::ffff:')) {
            return self::blockedAddress(substr($host, 7));
        }
        if ($host === '::1' || $host === '::') {
            return true;
        }
        if (str_contains($host, ':') && (str_starts_with($host, 'fe80:') || str_starts_with($host, 'fc') || str_starts_with($host, 'fd'))) {
            return true;
        }
        if (filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) === false) {
            return false;
        }
        $octets = array_map(intval(...), explode('.', $host));
        $a = $octets[0] ?? -1;
        $b = $octets[1] ?? -1;
        $c = $octets[2] ?? -1;
        if ($a === 10 || $a === 127 || $a === 0 || $a >= 224) {
            return true;
        }
        if ($a === 169 && $b === 254) {
            return true;
        }
        if ($a === 172 && $b >= 16 && $b <= 31) {
            return true;
        }
        if ($a === 192 && $b === 168) {
            return true;
        }
        if ($a === 192 && $b === 0 && $c === 2) {
            return true;
        }
        if ($a === 198 && $b === 51 && $c === 100) {
            return true;
        }
        if ($a === 203 && $b === 0 && $c === 113) {
            return true;
        }

        return $a === 100 && $b >= 64 && $b <= 127;
    }
}
