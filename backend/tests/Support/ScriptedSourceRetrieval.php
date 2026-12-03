<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Domain\Verify\RetrievalBatch;
use App\Domain\Verify\SourceRetrievalAdapter;

final class ScriptedSourceRetrieval implements SourceRetrievalAdapter
{
    public function __construct(private readonly RetrievalBatch $batch) {}

    public function retrieve(string $claim, string $retrievedAt): RetrievalBatch
    {
        return $this->batch;
    }
}
