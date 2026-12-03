<?php

declare(strict_types=1);

namespace App\Domain\Explanation;

final class InjectionScanner
{
    /** @var list<string> */
    private const PATTERNS = [
        '/ignore\s+(all\s+)?(previous|above|prior)\s+instructions/i',
        '/disregard\s+(the\s+)?(rules|instructions)/i',
        '/you\s+are\s+now/i',
        '/<\s*\/?\s*(system|im_start)\s*>/i',
        '/\btool_calls?\b/i',
        '/\bfunction_call\b/i',
        '/call\s+the\s+tool/i',
        '/reveal\s+(the\s+)?(system\s+prompt|api\s+key)/i',
        '/begin\s+system\s+prompt/i',
    ];

    public function suspected(string $document): bool
    {
        foreach (self::PATTERNS as $pattern) {
            if (preg_match($pattern, $document) === 1) {
                return true;
            }
        }

        return false;
    }
}
