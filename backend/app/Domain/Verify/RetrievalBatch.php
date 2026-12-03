<?php

declare(strict_types=1);

namespace App\Domain\Verify;

final class RetrievalBatch
{
    /**
     * @param  list<RetrievedSource>  $sources
     */
    public function __construct(
        public readonly bool $ok,
        public readonly ?string $failure,
        public readonly array $sources,
    ) {}
}
