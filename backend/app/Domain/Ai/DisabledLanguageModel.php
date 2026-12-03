<?php

declare(strict_types=1);

namespace App\Domain\Ai;

use App\Exceptions\ApiException;

/**
 * Used when the driver is local. Calling it means a request tried to leave the server.
 */
final class DisabledLanguageModel implements LanguageModel
{
    public function name(): string
    {
        return 'local';
    }

    public function complete(CompletionRequest $request, callable $cancelled): ModelCompletion
    {
        throw new ApiException(
            'provider_not_configured',
            'No external model is configured for this request.',
            503,
        );
    }
}
