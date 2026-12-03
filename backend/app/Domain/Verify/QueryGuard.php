<?php

declare(strict_types=1);

namespace App\Domain\Verify;

final class QueryGuard
{
    public function rejectReason(string $claim): ?string
    {
        if (str_contains($claim, "\n") || str_contains($claim, "\r") || str_contains($claim, "\0")) {
            return 'Send one public claim. Document text is not a query.';
        }
        $normalised = $this->normalise($claim);
        if (mb_strlen($normalised) < 8 || mb_strlen($normalised) > 160) {
            return 'Use a short public claim.';
        }
        if (str_contains($normalised, '@') || preg_match('/\d{6,}/', $normalised) === 1) {
            return 'Remove private references and long numbers.';
        }
        if (preg_match('/\b(account|sort code|national insurance|passport|invoice number|policy number|customer number)\b/i', $normalised) === 1) {
            return 'Remove private references.';
        }
        if (preg_match_all('/[a-z0-9]{3,}/i', $normalised) < 2) {
            return 'Add a few public words that describe the claim.';
        }

        return null;
    }

    public function normalise(string $claim): string
    {
        $collapsed = preg_replace('/\s+/u', ' ', $claim);

        return trim(is_string($collapsed) ? $collapsed : $claim);
    }
}
