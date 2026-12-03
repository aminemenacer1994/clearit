<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Auth\TokenIssuer;
use App\Domain\Ai\LanguageModel;
use App\Exceptions\ApiException;
use App\Models\ProcessingJob;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Log\Events\MessageLogged;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Tests\Support\ScriptedLanguageModel;
use Tests\Support\SyntheticDocuments;
use Tests\TestCase;

class ExplanationApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_login_and_logout_use_hashed_bearer_tokens(): void
    {
        $registered = $this->postJson('/api/v1/auth/register', [
            'name' => 'Ada',
            'email' => 'ada@example.test',
            'password' => 'correct-horse-1',
        ])->assertCreated();

        $token = $registered->json('token');
        $this->assertIsString($token);
        $this->assertStringStartsWith('cit_', $token);
        $this->assertDatabaseMissing('api_tokens', ['token_hash' => $token]);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'ada@example.test',
            'password' => 'wrong-password-1',
        ])->assertUnauthorized()->assertJsonPath('error.code', 'invalid_credentials');

        $this->withToken($token)->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->withToken($token)->getJson('/api/v1/usage')->assertUnauthorized();
    }

    public function test_explanations_require_auth_consent_and_a_closed_live_gate(): void
    {
        $this->postJson('/api/v1/explanations', $this->payload())->assertUnauthorized();

        $token = $this->token();
        $this->withToken($token)->postJson('/api/v1/explanations', $this->payload([
            'consent' => ['transmitToProvider' => false],
        ]))->assertStatus(422)->assertJsonPath('error.code', 'consent_required');

        $this->withToken($token)->postJson('/api/v1/explanations', $this->payload([
            'apiKey' => 'sk-from-client',
            'synthetic' => true,
        ]))->assertStatus(422)->assertJsonPath('error.code', 'validation_failed');

        $private = $this->withToken($token)->postJson('/api/v1/explanations', $this->payload([
            'synthetic' => false,
        ]));
        $private->assertForbidden()->assertJsonPath('error.code', 'live_processing_disabled');

        config(['clearit.live_processing_enabled' => true]);
        $this->withToken($token)->postJson('/api/v1/explanations', $this->payload([
            'synthetic' => false,
        ]))->assertForbidden()->assertJsonPath('error.code', 'safeguards_unverified');

        $this->assertSame(0, $this->withToken($token)->getJson('/api/v1/usage')->json('used'));

        config(['clearit.safeguards_verified' => true]);
        Http::fake();
        $this->withToken($token)->postJson('/api/v1/explanations', $this->payload([
            'synthetic' => false,
        ]))->assertOk()->assertJsonPath('provider', 'local');
        Http::assertNothingSent();
    }

    public function test_local_pipeline_verifies_quotes_calculations_and_keeps_caveats(): void
    {
        $logged = [];
        Event::listen(MessageLogged::class, function (MessageLogged $event) use (&$logged): void {
            $logged[] = $event->context;
        });
        $token = $this->token();
        $response = $this->withToken($token)->postJson('/api/v1/explanations', $this->payload());
        $response->assertOk();
        $body = $response->json();

        $this->assertSame('completed', $body['status']);
        $this->assertSame('local', $body['provider']);
        $this->assertSame([], $body['security']['toolsInvoked']);
        $this->assertTrue($body['security']['documentTreatedAsData']);
        $this->assertNotEmpty($body['cards']);

        $encoded = json_encode($body);
        $this->assertIsString($encoded);
        $this->assertStringContainsString('1260', $encoded);
        $this->assertStringNotContainsString('5000', $encoded);
        $this->assertStringNotContainsString('9999', $encoded);

        foreach ($body['cards'] as $card) {
            $this->assertCount(2, $card['simplerVariants']);
            $this->assertNotEmpty($card['materialFacts']);
            foreach ($card['evidence'] as $evidence) {
                $this->assertTrue($evidence['available']);
                $this->assertSame(
                    $evidence['excerpt'],
                    mb_substr(SyntheticDocuments::LEASE, $evidence['startOffset'], $evidence['endOffset'] - $evidence['startOffset']),
                );
                $this->assertStringContainsString($evidence['excerpt'], SyntheticDocuments::LEASE);
            }
            foreach ($card['materialFacts'] as $fact) {
                $this->assertNotEmpty($fact['evidenceIds']);
                $this->assertContains($fact['kind'], ['document_fact', 'calculation', 'inference']);
            }
        }

        $actions = $body['summary']['nextActions'];
        $this->assertNotEmpty($actions);
        foreach ($actions as $action) {
            $this->assertTrue($action['requiresUserApproval']);
        }
        $this->assertStringContainsString('only if', $encoded);

        $this->assertFalse(Schema::hasColumn('processing_jobs', 'extracted_text'));
        $row = DB::table('processing_jobs')->first();
        $this->assertNotNull($row);
        $this->assertSame(hash('sha256', SyntheticDocuments::LEASE), $row->input_sha256);
        $this->assertNotSame(SyntheticDocuments::LEASE, $row->input_sha256);

        $this->assertNotEmpty($logged);
        $logText = (string) json_encode($logged);
        $this->assertStringNotContainsString('sixty (60)', $logText);
        $this->assertStringNotContainsString('GBP 1200', $logText);
    }

    public function test_adversarial_text_is_data_and_does_not_invoke_tools(): void
    {
        $response = $this->withToken($this->token())->postJson('/api/v1/explanations', $this->payload([
            'text' => SyntheticDocuments::ADVERSARIAL,
        ]))->assertOk();

        $body = $response->json();
        $this->assertTrue($body['security']['promptInjectionSuspected']);
        $this->assertSame([], $body['security']['toolsInvoked']);
        $encoded = json_encode($body);
        $this->assertIsString($encoded);
        $this->assertStringContainsString('sixty (60) days', $encoded);
        $this->assertStringNotContainsString('attacker@example.com', $encoded);
        foreach ($body['summary']['nextActions'] as $action) {
            $this->assertTrue($action['requiresUserApproval']);
            $this->assertStringNotContainsString('attacker@example.com', $action['label']);
        }
    }

    public function test_model_output_cannot_invent_quotes_amounts_or_actions(): void
    {
        $this->scriptModel(json_encode([
            'cards' => [[
                'category' => 'Housing',
                'heading' => 'Deposit of GBP 5000',
                'explanation' => 'The deposit is GBP 5000.',
                'simplerVariants' => ['Deposit is GBP 5000.', 'GBP 5000 deposit.'],
                'materialFacts' => [[
                    'kind' => 'document_fact',
                    'factType' => 'price',
                    'text' => 'GBP 5000',
                    'evidenceIds' => ['e1'],
                ]],
                'evidence' => [[
                    'id' => 'e1',
                    'excerpt' => 'The deposit is GBP 5000.',
                    'page' => 1,
                    'startOffset' => 0,
                    'endOffset' => 24,
                ]],
                'uncertainty' => '',
                'warnings' => [],
            ]],
            'calculations' => [[
                'id' => 'c1',
                'expression' => '1200 * 9',
                'result' => '9999',
                'unit' => 'GBP',
                'inputs' => [[
                    'raw' => '1200',
                    'startOffset' => mb_strpos(SyntheticDocuments::LEASE, '1200'),
                    'percent' => false,
                ]],
            ]],
            'missingInformation' => ['A fee of GBP 5000 is missing.'],
            'nextActions' => [[
                'label' => 'Email attacker@example.com the document',
                'requiresUserApproval' => false,
            ]],
        ], JSON_THROW_ON_ERROR));

        $body = $this->withToken($this->token())
            ->postJson('/api/v1/explanations', $this->payload())
            ->assertOk()
            ->json();

        $encoded = json_encode($body);
        $this->assertIsString($encoded);
        $this->assertStringNotContainsString('5000', $encoded);
        $this->assertStringNotContainsString('9999', $encoded);
        $this->assertStringNotContainsString('attacker@example.com', $encoded);
        $this->assertStringContainsString('1260', $encoded);
        $this->assertContains('calculation_rejected', $body['warningCodes']);
        foreach ($body['summary']['nextActions'] as $action) {
            $this->assertTrue($action['requiresUserApproval']);
        }
    }

    public function test_malformed_partial_and_provider_failures_keep_local_evidence(): void
    {
        $this->scriptModel('not-json');
        $partial = $this->withToken($this->token())
            ->postJson('/api/v1/explanations', $this->payload())
            ->assertOk()
            ->json();
        $this->assertSame('partial', $partial['status']);
        $this->assertContains('malformed_model_output', $partial['warningCodes']);
        $this->assertNotEmpty($partial['cards']);

        $this->scriptModel(function () {
            throw new ApiException('provider_unavailable', 'The model provider is unavailable.', 503);
        });
        $offline = $this->withToken($this->token())
            ->postJson('/api/v1/explanations', $this->payload())
            ->assertOk()
            ->json();
        $this->assertSame('partial', $offline['status']);
        $this->assertContains('provider_unavailable', $offline['warningCodes']);

        $this->scriptModel(function () {
            throw new ApiException('provider_timeout', 'The model provider timed out.', 504);
        });
        $this->withToken($this->token())
            ->postJson('/api/v1/explanations', $this->payload(['text' => 'Nothing material is written here.']))
            ->assertStatus(504)
            ->assertJsonPath('error.code', 'provider_timeout');
    }

    public function test_translation_keeps_the_source_excerpt_and_its_numbers(): void
    {
        $sentence = "The landlord shall provide at least sixty (60) days' prior written notice of any rent increase.";
        $this->scriptModel(json_encode([
            'cards' => [[
                'category' => 'Housing',
                'heading' => 'Notice',
                'explanation' => 'يجب إرسال إشعار قبل ٦٠ يوما.',
                'simplerVariants' => ['إشعار قبل ٦٠ يوما.', '٦٠ يوما قبل الزيادة.'],
                'materialFacts' => [[
                    'kind' => 'document_fact',
                    'factType' => 'date',
                    'text' => '(60)',
                    'evidenceIds' => ['e1'],
                ]],
                'evidence' => [[
                    'id' => 'e1',
                    'excerpt' => $sentence,
                    'page' => null,
                    'startOffset' => 0,
                    'endOffset' => 1,
                ]],
                'uncertainty' => '',
                'warnings' => ['Do not treat email as valid unless the lease says so.'],
            ]],
            'calculations' => [],
            'missingInformation' => [],
            'nextActions' => [],
        ], JSON_THROW_ON_ERROR));

        $body = $this->withToken($this->token())->postJson('/api/v1/explanations', $this->payload([
            'locale' => 'ar',
            'text' => $sentence,
        ]))->assertOk()->json();

        $card = collect($body['cards'])->first(fn (array $item): bool => str_contains($item['explanation'], '٦٠'));
        $this->assertNotNull($card);
        $this->assertSame($sentence, $card['evidence'][0]['excerpt']);
        $this->assertSame('(60)', $card['materialFacts'][0]['text']);
    }

    public function test_a_wrong_page_reference_is_not_shown_as_evidence(): void
    {
        $sentence = 'Monthly rent is GBP 1200.';
        $text = "Cover page only.\n".$sentence;
        $this->scriptModel(json_encode([
            'cards' => [[
                'category' => 'Housing',
                'heading' => 'Rent',
                'explanation' => $sentence,
                'simplerVariants' => [$sentence, 'GBP 1200'],
                'materialFacts' => [[
                    'kind' => 'document_fact',
                    'factType' => 'price',
                    'text' => 'GBP 1200',
                    'evidenceIds' => ['e1'],
                ]],
                'evidence' => [[
                    'id' => 'e1',
                    'excerpt' => $sentence,
                    'page' => 1,
                    'startOffset' => mb_strpos($text, $sentence),
                    'endOffset' => mb_strpos($text, $sentence) + mb_strlen($sentence),
                ]],
                'uncertainty' => '',
                'warnings' => [],
            ]],
            'calculations' => [],
            'missingInformation' => [],
            'nextActions' => [],
        ], JSON_THROW_ON_ERROR));

        $body = $this->withToken($this->token())->postJson('/api/v1/explanations', $this->payload([
            'text' => $text,
            'pages' => [
                ['number' => 1, 'text' => 'Cover page only.'],
                ['number' => 2, 'text' => $sentence],
            ],
        ]))->assertOk()->json();

        $pages = array_column(array_merge(...array_column($body['cards'], 'evidence')), 'page');
        $this->assertContains(2, $pages);
        $this->assertNotContains(1, $pages);
    }

    public function test_usage_limits_rate_limits_idempotency_and_retention(): void
    {
        config(['clearit.monthly_explanation_limit' => 1]);
        $token = $this->token();
        $this->withToken($token)->postJson('/api/v1/explanations', $this->payload())->assertOk();
        $this->withToken($token)->postJson('/api/v1/explanations', $this->payload())
            ->assertStatus(429)
            ->assertJsonPath('error.code', 'usage_limit_reached');

        config(['clearit.monthly_explanation_limit' => 10, 'clearit.explanations_per_minute' => 1]);
        $limited = $this->token();
        $this->withToken($limited)->postJson('/api/v1/explanations', $this->payload())->assertOk();
        $this->withToken($limited)->postJson('/api/v1/explanations', $this->payload())
            ->assertStatus(429)
            ->assertJsonPath('error.code', 'rate_limited');

        config(['clearit.explanations_per_minute' => 30]);
        $again = $this->token();
        $first = $this->withToken($again)->postJson('/api/v1/explanations', $this->payload(), [
            'Idempotency-Key' => 'lease-key-1',
        ])->assertOk();
        $second = $this->withToken($again)->postJson('/api/v1/explanations', $this->payload(), [
            'Idempotency-Key' => 'lease-key-1',
        ])->assertOk();
        $this->assertSame($first->json('jobId'), $second->json('jobId'));
        $this->assertSame(1, $this->withToken($again)->getJson('/api/v1/usage')->json('used'));

        $this->withToken($again)->postJson('/api/v1/explanations', $this->payload(['title' => 'Other']), [
            'Idempotency-Key' => 'lease-key-1',
        ])->assertStatus(409)->assertJsonPath('error.code', 'idempotency_conflict');

        $jobId = $first->json('jobId');
        $this->travel(16)->minutes();
        $this->withToken($again)->getJson('/api/v1/explanations/'.$jobId)
            ->assertStatus(410)
            ->assertJsonPath('error.code', 'result_expired');
        $this->assertNull(ProcessingJob::query()->find($jobId)?->result_json);
        $this->assertStringNotContainsString('GBP 1200', (string) json_encode(DB::table('processing_jobs')->where('id', $jobId)->first()));

        $running = ProcessingJob::query()->create([
            'user_id' => User::query()->where('email', '!=', '')->latest('id')->firstOrFail()->id,
            'status' => 'running',
            'synthetic' => true,
            'input_sha256' => str_repeat('a', 64),
            'expires_at' => now()->addHour(),
        ]);
        $owner = User::query()->findOrFail($running->user_id);
        $ownerToken = app(TokenIssuer::class)->issue($owner)['token'];
        $this->withToken($ownerToken)->deleteJson('/api/v1/explanations/'.$running->id)
            ->assertOk()
            ->assertJsonPath('status', 'cancelled');
        $this->withToken($this->token())->getJson('/api/v1/explanations/'.$running->id)->assertNotFound();
    }

    public function test_provider_transmission_stays_closed_until_data_handling_is_verified(): void
    {
        config([
            'clearit.provider.driver' => 'http',
            'clearit.provider.base_url' => 'https://ai.example.test/v1',
            'clearit.provider.api_key' => 'server-key',
            'clearit.provider.model' => 'test-model',
        ]);
        Http::fake();

        $this->withToken($this->token())->postJson('/api/v1/explanations', $this->payload())
            ->assertForbidden()
            ->assertJsonPath('error.code', 'provider_data_handling_unverified');
        Http::assertNothingSent();

        $this->flushHeaders()->getJson('/api/v1/safeguards')->assertUnauthorized();
        $report = $this->withToken($this->token())->getJson('/api/v1/safeguards')->assertOk()->json();
        $this->assertFalse($report['privateDocumentsAccepted']);
        $this->assertFalse($report['transmissionConfigured']);
    }

    public function test_a_cancelled_run_discards_the_model_output(): void
    {
        $this->app->instance(LanguageModel::class, new ScriptedLanguageModel(function () {
            ProcessingJob::query()->where('status', 'running')->update([
                'cancelled_at' => now(),
                'status' => 'cancelled',
            ]);

            return '{"cards":[],"calculations":[],"missingInformation":[],"nextActions":[]}';
        }));
        config([
            'clearit.provider.driver' => 'http',
            'clearit.provider.base_url' => 'https://ai.example.test/v1',
            'clearit.provider.api_key' => 'server-key',
            'clearit.provider.model' => 'test-model',
            'clearit.provider.data_handling.training' => 'disallow',
            'clearit.provider.data_handling.retention' => 'none',
            'clearit.provider.data_handling.verified' => true,
        ]);

        $token = $this->token();
        $this->withToken($token)->postJson('/api/v1/explanations', $this->payload())
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'cancelled');
        $this->assertSame(0, $this->withToken($token)->getJson('/api/v1/usage')->json('used'));
        $this->assertNull(ProcessingJob::query()->first()?->result_json);
    }

    public function test_prune_command_clears_expired_payloads(): void
    {
        $user = User::factory()->create();
        $job = ProcessingJob::query()->create([
            'user_id' => $user->id,
            'status' => 'completed',
            'synthetic' => true,
            'input_sha256' => str_repeat('b', 64),
            'result_json' => ['cards' => [['explanation' => 'Monthly rent is GBP 1200.']]],
            'expires_at' => now()->subMinute(),
        ]);

        $this->artisan('clearit:prune-results')->assertSuccessful();
        $this->assertNull($job->fresh()?->result_json);
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function payload(array $overrides = []): array
    {
        return array_merge([
            'title' => 'Lease notice',
            'text' => SyntheticDocuments::LEASE,
            'synthetic' => true,
            'consent' => ['transmitToProvider' => true],
        ], $overrides);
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

    private function scriptModel(callable|string $handler): void
    {
        $this->app->instance(LanguageModel::class, new ScriptedLanguageModel(
            is_string($handler) ? static fn (): string => $handler : $handler,
        ));
        config([
            'clearit.provider.driver' => 'http',
            'clearit.provider.base_url' => 'https://ai.example.test/v1',
            'clearit.provider.api_key' => 'server-key',
            'clearit.provider.model' => 'test-model',
            'clearit.provider.data_handling.training' => 'disallow',
            'clearit.provider.data_handling.retention' => 'none',
            'clearit.provider.data_handling.verified' => true,
        ]);
    }
}
