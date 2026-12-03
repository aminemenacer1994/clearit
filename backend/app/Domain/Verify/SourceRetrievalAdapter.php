<?php

declare(strict_types=1);

namespace App\Domain\Verify;

interface SourceRetrievalAdapter
{
    public function retrieve(string $claim, string $retrievedAt): RetrievalBatch;
}
