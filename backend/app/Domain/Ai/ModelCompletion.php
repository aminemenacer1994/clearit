<?php

declare(strict_types=1);

namespace App\Domain\Ai;

final readonly class ModelCompletion
{
    public function __construct(
        public string $content,
        public int $attempts,
        public string $provider,
    ) {}
}
