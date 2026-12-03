<?php

declare(strict_types=1);

namespace App\Domain\Ai;

use App\Exceptions\ApiException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * OpenAI-compatible chat completions. Credentials come from server config only.
 * The document is sent as a user message, never as the system prompt, and no tools are offered.
 */
final class HttpLanguageModel implements LanguageModel
{
    public function __construct(private readonly Sleeper $sleeper) {}

    public function name(): string
    {
        return 'http';
    }

    public function complete(CompletionRequest $request, callable $cancelled): ModelCompletion
    {
        $attempts = 0;
        $maxAttempts = $this->maxAttempts();
        $last = new ApiException('provider_unavailable', 'The model provider is unavailable.', 503);

        while ($attempts < $maxAttempts) {
            if ($cancelled()) {
                throw new ApiException('cancelled', 'Processing was cancelled.', 409);
            }

            $attempts++;

            try {
                $response = $this->send($request);
            } catch (ConnectionException $exception) {
                $timedOut = str_contains(strtolower($exception->getMessage()), 'timed out')
                    || str_contains($exception->getMessage(), 'cURL error 28');
                $last = new ApiException(
                    $timedOut ? 'provider_timeout' : 'provider_unavailable',
                    $timedOut ? 'The model provider timed out.' : 'The model provider is unavailable.',
                    $timedOut ? 504 : 503,
                );
                $this->pause($attempts, $maxAttempts);

                continue;
            }

            $status = $response->status();
            if (in_array($status, [408, 409, 425, 429, 500, 502, 503, 504], true)) {
                $last = new ApiException(
                    $status === 429 ? 'provider_unavailable' : 'provider_unavailable',
                    'The model provider is unavailable.',
                    503,
                );
                $this->pause($attempts, $maxAttempts);

                continue;
            }

            if ($response->failed()) {
                throw new ApiException('provider_rejected', 'The model provider rejected the request.', 502);
            }

            $content = data_get($response->json(), 'choices.0.message.content');
            if (! is_string($content) || trim($content) === '') {
                throw new ApiException('malformed_model_output', 'The model returned an empty response.', 502);
            }

            return new ModelCompletion($content, $attempts, 'http');
        }

        throw $last;
    }

    private function send(CompletionRequest $request): Response
    {
        $base = rtrim((string) config('clearit.provider.base_url'), '/');
        $key = (string) config('clearit.provider.api_key');
        $timeout = max(1, min(60, (int) config('clearit.provider.timeout_seconds')));

        $body = [
            'model' => (string) config('clearit.provider.model'),
            'temperature' => 0,
            'max_tokens' => max(200, min(4000, (int) config('clearit.provider.max_output_tokens'))),
            'messages' => [
                ['role' => 'system', 'content' => $request->system],
                ['role' => 'user', 'content' => $request->userJson],
            ],
        ];

        if (config('clearit.provider.json_mode') === true || config('clearit.provider.json_mode') === 'true') {
            $body['response_format'] = ['type' => 'json_object'];
        }

        if ((config('clearit.provider.data_handling.retention') ?? 'none') === 'none') {
            $body['store'] = false;
        }

        try {
            return Http::withToken($key)
                ->acceptJson()
                ->asJson()
                ->timeout($timeout)
                ->connectTimeout(min(5, $timeout))
                ->post($base.'/chat/completions', $body);
        } catch (Throwable $exception) {
            if ($exception instanceof ConnectionException) {
                throw $exception;
            }

            throw new ConnectionException('The model provider is unavailable.', 0, $exception);
        }
    }

    private function maxAttempts(): int
    {
        return 1 + min(2, max(0, (int) config('clearit.provider.max_retries')));
    }

    private function pause(int $attempt, int $maxAttempts): void
    {
        if ($attempt >= $maxAttempts) {
            return;
        }

        $this->sleeper->sleepMilliseconds(min(1000, 200 * $attempt));
    }
}
