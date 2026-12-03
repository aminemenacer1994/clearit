<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domain\Verify\RetrievalBatch;
use App\Domain\Verify\RetrievedSource;
use App\Domain\Verify\SourceRetrievalAdapter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Tests\Support\ScriptedSourceRetrieval;
use Tests\TestCase;

class VerifyApiTest extends TestCase
{
    use RefreshDatabase;

    private const CLAIM = 'United Kingdom standard VAT rate is 20%';

    public function test_verification_requires_auth_and_consent_and_rejects_document_fields(): void
    {
        $this->postJson('/api/v1/verifications', $this->payload())->assertUnauthorized();

        $token = $this->token();
        $this->withToken($token)->postJson('/api/v1/verifications', $this->payload([
            'consent' => ['transmitQuery' => false],
        ]))->assertStatus(422)->assertJsonPath('error.code', 'consent_required');

        $this->withToken($token)->postJson('/api/v1/verifications', $this->payload([
            'text' => 'ROLE: invoice ITEM: Kitchen tap | qty 1 | unit £85.00',
        ]))->assertStatus(422)->assertJsonPath('error.code', 'validation_failed');

        $this->withToken($token)->postJson('/api/v1/verifications', $this->payload([
            'claim' => 'Account 12345678 balance',
        ]))->assertStatus(422)->assertJsonPath('error.code', 'validation_failed');
    }

    public function test_closed_flag_returns_unable_to_verify_and_fetches_nothing(): void
    {
        Http::fake();
        config(['clearit.verify.sources' => [[
            'url' => 'https://authority.example/vat-rates',
            'authority' => 'official',
            'topics' => ['vat'],
        ]]]);

        $response = $this->withToken($this->token())->postJson('/api/v1/verifications', $this->payload());

        $response->assertOk()
            ->assertJsonPath('status', 'unable_to_verify')
            ->assertJsonPath('sources', [])
            ->assertJsonPath('retryable', false);
        $this->assertStringContainsString('stays off', (string) $response->json('uncertainty'));
        Http::assertNothingSent();
        $this->assertStringNotContainsString('Kitchen tap', (string) $response->getContent());
    }

    public function test_a_partial_validation_flag_keeps_verify_closed(): void
    {
        Http::fake();
        $this->openVerify();
        config(['clearit.verify.security_validated' => false]);

        $this->withToken($this->token())
            ->postJson('/api/v1/verifications', $this->payload())
            ->assertOk()
            ->assertJsonPath('status', 'unable_to_verify')
            ->assertJsonPath('sources', []);
        Http::assertNothingSent();
    }

    public function test_scripted_conflicting_sources_are_returned_without_invented_links(): void
    {
        $this->openVerify();
        $this->app->instance(SourceRetrievalAdapter::class, new ScriptedSourceRetrieval(new RetrievalBatch(true, null, [
            new RetrievedSource('https://authority.example/vat-rates', 'VAT rates', '2026-11-01', '2026-11-01', 'The standard VAT rate in the United Kingdom is 20%.'),
            new RetrievedSource('https://other.example/vat', 'Other VAT note', '2026-10-01', '2026-10-01', 'The standard VAT rate in the United Kingdom is 5%.'),
        ])));

        $response = $this->withToken($this->token())->postJson('/api/v1/verifications', $this->payload());
        $response->assertOk()->assertJsonPath('status', 'conflicting');
        $urls = array_column($response->json('sources'), 'url');
        $this->assertSame([
            'https://authority.example/vat-rates',
            'https://other.example/vat',
        ], $urls);
        $this->assertStringNotContainsString('https://invented.example', (string) $response->getContent());
    }

    public function test_http_retrieval_blocks_private_targets_and_does_not_follow_redirects(): void
    {
        $this->openVerify();
        Http::fake([
            'https://authority.example/*' => Http::response('', 302, ['Location' => 'http://127.0.0.1/secret']),
            'https://169.254.169.254/*' => Http::response('The standard VAT rate in the United Kingdom is 20%.', 200),
        ]);
        config(['clearit.verify.sources' => [
            ['url' => 'https://169.254.169.254/latest', 'authority' => 'official', 'topics' => ['vat']],
            ['url' => 'https://authority.example/vat-rates', 'authority' => 'official', 'topics' => ['vat']],
        ]]);

        $response = $this->withToken($this->token())->postJson('/api/v1/verifications', $this->payload());

        $response->assertOk()->assertJsonPath('status', 'unable_to_verify');
        Http::assertNotSent(fn ($request): bool => str_contains($request->url(), '169.254.169.254') || str_contains($request->url(), '127.0.0.1'));
        $this->assertStringNotContainsString('127.0.0.1', (string) $response->getContent());
    }

    public function test_http_retrieval_reports_a_failure_without_a_fabricated_source(): void
    {
        $this->openVerify();
        Http::fake(function (): void {
            throw new ConnectionException('timed out');
        });
        config(['clearit.verify.sources' => [[
            'url' => 'https://authority.example/vat-rates',
            'authority' => 'official',
            'topics' => ['vat'],
        ]]]);

        $this->withToken($this->token())
            ->postJson('/api/v1/verifications', $this->payload())
            ->assertOk()
            ->assertJsonPath('status', 'unable_to_verify')
            ->assertJsonPath('retryable', true)
            ->assertJsonPath('sources', []);
    }

    public function test_http_retrieval_can_support_only_text_the_page_contains(): void
    {
        $this->openVerify();
        $today = now()->toDateString();
        $html = <<<HTML
        <html><head>
        <title>VAT rates</title>
        <meta property="article:modified_time" content="{$today}T00:00:00Z">
        <meta property="article:published_time" content="{$today}T00:00:00Z">
        </head><body><p>The standard VAT rate in the United Kingdom is 20%.</p></body></html>
        HTML;
        Http::fake([
            'https://authority.example/*' => Http::response($html, 200, ['Content-Type' => 'text/html']),
        ]);
        config(['clearit.verify.sources' => [[
            'url' => 'https://authority.example/vat-rates',
            'authority' => 'official',
            'topics' => ['vat'],
        ]]]);

        $response = $this->withToken($this->token())->postJson('/api/v1/verifications', $this->payload());
        $response->assertOk()->assertJsonPath('status', 'supported');
        $this->assertSame('The standard VAT rate in the United Kingdom is 20%.', $response->json('sources.0.evidence'));
        $this->assertSame('https://authority.example/vat-rates', $response->json('sources.0.url'));
        $this->assertSame($today, $response->json('sources.0.updatedAt'));
        $this->assertSame(now()->toDateString(), $response->json('retrievedAt'));
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function payload(array $overrides = []): array
    {
        return array_merge([
            'claim' => self::CLAIM,
            'consent' => ['transmitQuery' => true],
        ], $overrides);
    }

    private function openVerify(): void
    {
        config([
            'clearit.verify.enabled' => true,
            'clearit.verify.provider_validated' => true,
            'clearit.verify.security_validated' => true,
            'clearit.verify.evidence_quality_validated' => true,
        ]);
    }

    private function token(): string
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Ada',
            'email' => 'ada'.bin2hex(random_bytes(4)).'@example.test',
            'password' => 'correct-horse-1',
        ])->assertCreated();

        return (string) $response->json('token');
    }
}
