<?php

declare(strict_types=1);

namespace App\Domain\Verify;

final class RetrievedSource
{
    public function __construct(
        public readonly string $url,
        public readonly string $title,
        public readonly ?string $publishedAt,
        public readonly ?string $updatedAt,
        public readonly string $body,
    ) {}
}
