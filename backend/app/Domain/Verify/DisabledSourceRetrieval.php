<?php

declare(strict_types=1);

namespace App\Domain\Verify;

final class DisabledSourceRetrieval implements SourceRetrievalAdapter
{
    public function retrieve(string $claim, string $retrievedAt): RetrievalBatch
    {
        return new RetrievalBatch(false, 'verify_disabled', []);
    }
}
