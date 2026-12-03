<?php

declare(strict_types=1);

namespace App\Domain\Verify;

final class VerifyGate
{
    public function open(): bool
    {
        return config('clearit.verify.enabled') === true
            && config('clearit.verify.provider_validated') === true
            && config('clearit.verify.security_validated') === true
            && config('clearit.verify.evidence_quality_validated') === true;
    }
}
