<?php

declare(strict_types=1);

namespace App\Domain\Ai;

interface LanguageModel
{
    public function name(): string;

    /**
     * @param  callable(): bool  $cancelled
     */
    public function complete(CompletionRequest $request, callable $cancelled): ModelCompletion;
}
