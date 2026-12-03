<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Domain\Ai\CompletionRequest;
use App\Domain\Ai\LanguageModel;
use App\Domain\Ai\ModelCompletion;
use App\Exceptions\ApiException;

final class ScriptedLanguageModel implements LanguageModel
{
    /**
     * @param  callable(CompletionRequest, callable): (string|\Throwable)  $handler
     */
    public function __construct(private $handler) {}

    public function name(): string
    {
        return 'scripted';
    }

    public function complete(CompletionRequest $request, callable $cancelled): ModelCompletion
    {
        $result = ($this->handler)($request, $cancelled);
        if ($cancelled()) {
            throw new ApiException('cancelled', 'Processing was cancelled.', 409);
        }
        if ($result instanceof \Throwable) {
            throw $result;
        }

        return new ModelCompletion($result, 1, 'scripted');
    }
}
