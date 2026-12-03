<?php

declare(strict_types=1);

namespace App\Domain\Ai;

final readonly class CompletionRequest
{
    public function __construct(
        public string $system,
        public string $userJson,
        public int $timeoutSeconds,
    ) {}
}
