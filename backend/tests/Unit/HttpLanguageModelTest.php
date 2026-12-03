<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Domain\Ai\CompletionRequest;
use App\Domain\Ai\HttpLanguageModel;
use App\Domain\Ai\NoopSleeper;
use App\Exceptions\ApiException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class HttpLanguageModelTest extends TestCase
{
    public function test_retries_are_bounded_and_the_request_has_no_tools(): void
    {
        config([
            'clearit.provider.base_url' => 'https://ai.example.test/v1',
            'clearit.provider.api_key' => 'server-key',
            'clearit.provider.model' => 'test-model',
            'clearit.provider.max_retries' => 2,
            'clearit.provider.timeout_seconds' => 5,
            'clearit.provider.json_mode' => true,
        ]);

        Http::fake([
            'https://ai.example.test/*' => Http::sequence()
                ->push(['error' => 'busy'], 503)
                ->push(['error' => 'busy'], 503)
                ->push(['choices' => [['message' => ['content' => '{"cards":[]}']]]], 200),
        ]);

        $completion = (new HttpLanguageModel(new NoopSleeper))->complete(
            new CompletionRequest('system rules', '{"untrusted_document":{"text":"sixty (60) days"}}', 5),
            static fn (): bool => false,
        );

        $this->assertSame(3, $completion->attempts);
        $this->assertSame('{"cards":[]}', $completion->content);
        Http::assertSentCount(3);

        $recorded = Http::recorded()[0][0];
        $body = $recorded->data();
        $this->assertArrayNotHasKey('tools', $body);
        $this->assertFalse($body['store']);
        $this->assertSame('system rules', $body['messages'][0]['content']);
        $this->assertStringContainsString('sixty (60)', $body['messages'][1]['content']);
        $this->assertStringNotContainsString('sixty (60)', $body['messages'][0]['content']);
        $this->assertSame('Bearer server-key', $recorded->header('Authorization')[0]);
    }

    public function test_timeouts_stop_after_the_retry_cap(): void
    {
        config([
            'clearit.provider.base_url' => 'https://ai.example.test/v1',
            'clearit.provider.api_key' => 'server-key',
            'clearit.provider.model' => 'test-model',
            'clearit.provider.max_retries' => 9,
            'clearit.provider.timeout_seconds' => 5,
        ]);

        $attempts = 0;
        Http::fake(function () use (&$attempts) {
            $attempts++;
            throw new ConnectionException('cURL error 28: Operation timed out');
        });

        try {
            (new HttpLanguageModel(new NoopSleeper))->complete(
                new CompletionRequest('system', '{}', 5),
                static fn (): bool => false,
            );
            $this->fail('A timeout was expected.');
        } catch (ApiException $exception) {
            $this->assertSame('provider_timeout', $exception->errorCode);
            $this->assertSame(504, $exception->status);
        }

        $this->assertSame(3, $attempts);
    }

    public function test_cancellation_stops_before_another_attempt(): void
    {
        config([
            'clearit.provider.base_url' => 'https://ai.example.test/v1',
            'clearit.provider.api_key' => 'server-key',
            'clearit.provider.model' => 'test-model',
            'clearit.provider.max_retries' => 2,
        ]);

        Http::fake([
            'https://ai.example.test/*' => Http::response(['error' => 'busy'], 503),
        ]);

        $checks = 0;
        try {
            (new HttpLanguageModel(new NoopSleeper))->complete(
                new CompletionRequest('system', '{}', 5),
                function () use (&$checks): bool {
                    $checks++;

                    return $checks > 1;
                },
            );
            $this->fail('Cancellation was expected.');
        } catch (ApiException $exception) {
            $this->assertSame('cancelled', $exception->errorCode);
        }

        Http::assertSentCount(1);
    }
}
