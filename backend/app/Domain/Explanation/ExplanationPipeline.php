<?php

declare(strict_types=1);

namespace App\Domain\Explanation;

use App\Domain\Ai\CompletionRequest;
use App\Domain\Ai\LanguageModel;
use App\Domain\Security\LogRedactor;
use App\Exceptions\ApiException;
use App\Exceptions\SchemaException;
use App\Models\ProcessingJob;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Throwable;

final class ExplanationPipeline
{
    public function __construct(
        private readonly LocalExtractor $local,
        private readonly ModelOutputReader $models,
        private readonly LanguageModel $languageModel,
        private readonly PromptBuilder $prompts,
        private readonly InjectionScanner $injections,
        private readonly NumberGuard $numbers,
        private readonly LogRedactor $redactor,
    ) {}

    /**
     * @param  array{
     *     title: string,
     *     text: string,
     *     synthetic: bool,
     *     pages: list<array{number: int, text: string}>,
     *     locale: ?string,
     *     detail: string
     * }  $input
     * @return array{status: string, httpStatus: int, body: array<string, mixed>}
     */
    public function run(User $user, array $input, ProcessingJob $job): array
    {
        $started = microtime(true);
        $warningCodes = [];
        $provider = 'local';
        $attempts = 0;

        try {
            $this->guardTime($started);
            $this->throwIfCancelled($job);

            $local = $this->local->extract($input['text'], $input['pages']);
            $cards = $local['cards'];
            $modelMissing = [];
            $modelActions = [];

            if ($this->injections->suspected($input['text'])) {
                $warningCodes[] = 'prompt_injection_suspected';
            }

            if ($input['locale'] !== null && $input['locale'] !== 'en' && config('clearit.provider.driver') !== 'http') {
                $warningCodes[] = 'translation_unavailable';
            }

            if (config('clearit.provider.driver') === 'http') {
                $this->guardTime($started);
                $outcome = $this->completeWithModel($input, $job, $started);
                $provider = $outcome['provider'];
                $attempts = $outcome['attempts'];
                if ($outcome['cards'] !== null) {
                    $cards = $this->merge($outcome['cards'], $cards);
                    $modelMissing = $outcome['missingInformation'];
                    $modelActions = $outcome['nextActions'];
                    if ($outcome['rejectedCalculations'] > 0) {
                        $warningCodes[] = 'calculation_rejected';
                    }
                    if ($outcome['cards'] === [] && $cards !== []) {
                        $warningCodes[] = 'model_cards_rejected';
                    }
                } else {
                    $warningCodes[] = $outcome['warning'];
                    if ($cards === []) {
                        throw new ApiException(
                            $outcome['warning'],
                            $this->providerMessage($outcome['warning']),
                            $this->providerStatus($outcome['warning']),
                        );
                    }
                    $warningCodes[] = 'partial_extraction';
                }
            }

            $partial = array_intersect($warningCodes, ['partial_extraction', 'model_cards_rejected', 'malformed_model_output', 'provider_unavailable', 'provider_timeout']) !== [];
            $status = $cards === [] ? 'empty' : ($partial ? 'partial' : 'completed');
            $body = $this->body($job, $input, $cards, $warningCodes, $modelMissing, $modelActions, $status, $provider, $attempts);
            $httpStatus = 200;
        } catch (ApiException $exception) {
            if ($exception->errorCode === 'cancelled') {
                $this->persist($job, 'cancelled', 'cancelled', 409, null, $warningCodes, $provider);
                $this->log($job, 'cancelled', $provider, $input['synthetic'], $warningCodes, $started);
                throw $exception;
            }

            $localCards = $local['cards'] ?? [];
            $warningCodes[] = $exception->errorCode;
            if ($localCards === []) {
                $this->persist($job, 'failed', $exception->errorCode, $exception->status, null, $warningCodes, $provider);
                $this->log($job, 'failed', $provider, $input['synthetic'], $warningCodes, $started);
                throw $exception;
            }

            $warningCodes[] = 'partial_extraction';
            $status = 'partial';
            $httpStatus = 200;
            $body = $this->body($job, $input, $localCards, $warningCodes, [], [], 'partial', $provider, $attempts);
        }

        $this->persist($job, $status, $status === 'failed' ? ($warningCodes[0] ?? null) : null, $httpStatus, $body, $warningCodes, $provider);
        $this->log($job, $status, $provider, $input['synthetic'], $warningCodes, $started);

        return [
            'status' => $status,
            'httpStatus' => $httpStatus,
            'body' => $body,
        ];
    }

    /**
     * @param  array{title: string, text: string, pages: list<array{number: int, text: string}>, locale: ?string, detail: string}  $input
     * @return array{cards: list<array<string, mixed>>|null, missingInformation: list<string>, nextActions: list<array<string, mixed>>, rejectedCalculations: int, warning: string, provider: string, attempts: int}
     */
    private function completeWithModel(array $input, ProcessingJob $job, float $started): array
    {
        $empty = [
            'cards' => null,
            'missingInformation' => [],
            'nextActions' => [],
            'rejectedCalculations' => 0,
            'warning' => 'provider_unavailable',
            'provider' => 'http',
            'attempts' => 0,
        ];

        try {
            $envelope = $this->prompts->envelope(
                $input['title'],
                $input['text'],
                $input['pages'],
                $input['locale'],
                $input['detail'],
            );
            $completion = $this->languageModel->complete(
                new CompletionRequest(
                    PromptBuilder::SYSTEM,
                    json_encode($envelope, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
                    max(1, (int) config('clearit.provider.timeout_seconds')),
                ),
                fn (): bool => $this->cancelled($job) || (microtime(true) - $started) > $this->budget(),
            );
            $this->throwIfCancelled($job);
            $read = $this->models->read($completion->content, $input['text'], $input['pages']);

            return [
                'cards' => $read['cards'],
                'missingInformation' => $read['missingInformation'],
                'nextActions' => $read['nextActions'],
                'rejectedCalculations' => $read['rejectedCalculations'],
                'warning' => '',
                'provider' => $completion->provider,
                'attempts' => $completion->attempts,
            ];
        } catch (SchemaException) {
            $empty['warning'] = 'malformed_model_output';

            return $empty;
        } catch (ApiException $exception) {
            if ($exception->errorCode === 'cancelled') {
                throw $exception;
            }
            $empty['warning'] = $exception->errorCode;

            return $empty;
        } catch (Throwable) {
            $empty['warning'] = 'provider_unavailable';

            return $empty;
        }
    }

    /**
     * @param  list<array<string, mixed>>  $modelCards
     * @param  list<array<string, mixed>>  $localCards
     * @return list<array<string, mixed>>
     */
    private function merge(array $modelCards, array $localCards): array
    {
        $covered = [];
        foreach ($modelCards as $card) {
            foreach ($card['evidence'] as $evidence) {
                $covered[] = $evidence['excerpt'];
            }
        }

        $merged = $modelCards;
        foreach ($localCards as $card) {
            $excerpt = $card['evidence'][0]['excerpt'] ?? '';
            $already = false;
            foreach ($covered as $existing) {
                if ($excerpt !== '' && (str_contains($existing, $excerpt) || str_contains($excerpt, $existing))) {
                    $already = true;
                    break;
                }
            }
            if ($already) {
                $this->copyCalculations($merged, $card, $excerpt);

                continue;
            }
            $merged[] = $card;
        }

        return $merged;
    }

    /**
     * @param  list<array<string, mixed>>  $merged
     * @param  array<string, mixed>  $localCard
     */
    private function copyCalculations(array &$merged, array $localCard, string $excerpt): void
    {
        foreach ($localCard['materialFacts'] as $fact) {
            if ($fact['kind'] !== 'calculation') {
                continue;
            }
            foreach ($merged as &$card) {
                $hasExcerpt = false;
                foreach ($card['evidence'] as $evidence) {
                    if (str_contains($evidence['excerpt'], $excerpt) || str_contains($excerpt, $evidence['excerpt'])) {
                        $hasExcerpt = true;
                        break;
                    }
                }
                if (! $hasExcerpt) {
                    continue;
                }
                $already = false;
                foreach ($card['materialFacts'] as $existing) {
                    if ($existing['kind'] === 'calculation' && ($existing['amount'] ?? null) === ($fact['amount'] ?? null)) {
                        $already = true;
                    }
                }
                if (! $already) {
                    $fact['evidenceIds'] = array_map(static fn (array $item): string => $item['id'], $card['evidence']);
                    $card['materialFacts'][] = $fact;
                }

                return;
            }
        }
    }

    /**
     * @param  array{title: string, text: string, synthetic: bool, locale: ?string, detail: string}  $input
     * @param  list<array<string, mixed>>  $cards
     * @param  list<string>  $warningCodes
     * @param  list<string>  $modelMissing
     * @param  list<array<string, mixed>>  $modelActions
     * @return array<string, mixed>
     */
    private function body(
        ProcessingJob $job,
        array $input,
        array $cards,
        array $warningCodes,
        array $modelMissing,
        array $modelActions,
        string $status,
        string $provider,
        int $attempts,
    ): array {
        $allowed = $this->numbers->extract($input['text']);
        foreach ($cards as $card) {
            foreach ($card['materialFacts'] as $fact) {
                if (($fact['kind'] ?? '') === 'calculation' && isset($fact['amount'])) {
                    $allowed[] = (string) $fact['amount'];
                }
            }
        }

        $publicCards = $this->publicCards($cards);
        $retention = max(0, (int) config('clearit.retention_minutes'));

        return [
            'jobId' => $job->id,
            'status' => $status,
            'retained' => $retention > 0,
            'expiresAt' => $retention > 0 ? now()->addMinutes($retention)->toIso8601String() : null,
            'synthetic' => $input['synthetic'],
            'provider' => $provider,
            'providerAttempts' => $attempts,
            'locale' => $input['locale'],
            'disclaimer' => 'This explains the supplied text. It is not legal, medical, or financial advice.',
            'security' => [
                'promptInjectionSuspected' => in_array('prompt_injection_suspected', $warningCodes, true),
                'documentTreatedAsData' => true,
                'toolsInvoked' => [],
            ],
            'cards' => $publicCards,
            'impact' => $this->impact($publicCards),
            'summary' => [
                'text' => $this->summary($publicCards),
                'missingInformation' => $this->missing($publicCards, $modelMissing, $allowed),
                'nextActions' => $this->actions($publicCards, $modelActions, $allowed),
            ],
            'warningCodes' => array_values(array_unique($warningCodes)),
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $cards
     * @return list<array<string, mixed>>
     */
    private function publicCards(array $cards): array
    {
        $public = [];
        $cardNumber = 0;
        foreach ($cards as $card) {
            $cardNumber++;
            $evidenceMap = [];
            $evidence = [];
            $evidenceNumber = 0;
            foreach ($card['evidence'] as $item) {
                if (($item['available'] ?? false) !== true) {
                    continue;
                }
                $evidenceNumber++;
                $id = 'ev_'.$cardNumber.'_'.$evidenceNumber;
                $evidenceMap[$item['id']] = $id;
                $evidence[] = [
                    'id' => $id,
                    'excerpt' => $item['excerpt'],
                    'page' => $item['page'],
                    'startOffset' => $item['startOffset'],
                    'endOffset' => $item['endOffset'],
                    'available' => true,
                ];
            }

            $facts = [];
            foreach ($card['materialFacts'] as $fact) {
                $ids = [];
                foreach ($fact['evidenceIds'] as $evidenceId) {
                    if (isset($evidenceMap[$evidenceId])) {
                        $ids[] = $evidenceMap[$evidenceId];
                    }
                }
                if ($ids === [] && $evidence !== []) {
                    $ids = [$evidence[0]['id']];
                }
                $facts[] = [
                    'kind' => $fact['kind'],
                    'factType' => $fact['factType'],
                    'text' => $fact['text'],
                    'amount' => $fact['amount'] ?? null,
                    'unit' => $fact['unit'] ?? null,
                    'evidenceIds' => $ids,
                    'verified' => (bool) $fact['verified'],
                ];
            }

            $public[] = [
                'id' => 'card_'.$cardNumber,
                'category' => $card['category'],
                'heading' => $card['heading'],
                'explanation' => $card['explanation'],
                'simplerVariants' => $card['simplerVariants'],
                'materialFacts' => $facts,
                'evidence' => $evidence,
                'uncertainty' => $card['uncertainty'],
                'warnings' => $card['warnings'],
            ];
        }

        return $public;
    }

    /**
     * @param  list<array<string, mixed>>  $cards
     * @return array{costs: list<array<string, mixed>>, dates: list<array<string, mixed>>, obligations: list<array<string, mixed>>, options: list<array<string, mixed>>}
     */
    private function impact(array $cards): array
    {
        $impact = ['costs' => [], 'dates' => [], 'obligations' => [], 'options' => []];
        foreach ($cards as $card) {
            foreach ($card['materialFacts'] as $fact) {
                $row = [
                    'text' => $fact['text'],
                    'kind' => $fact['kind'],
                    'verified' => $fact['verified'],
                    'evidenceIds' => $fact['evidenceIds'],
                ];
                if ($fact['factType'] === 'price') {
                    $impact['costs'][] = [
                        ...$row,
                        'amount' => $fact['amount'],
                        'unit' => $fact['unit'],
                    ];
                } elseif ($fact['factType'] === 'date') {
                    $impact['dates'][] = $row;
                } elseif ($fact['factType'] === 'obligation') {
                    $impact['obligations'][] = $row;
                } elseif ($fact['factType'] === 'option') {
                    $impact['options'][] = $row;
                }
            }
        }

        return $impact;
    }

    /**
     * @param  list<array<string, mixed>>  $cards
     */
    private function summary(array $cards): string
    {
        $parts = [];
        foreach ($cards as $card) {
            $parts[] = $card['explanation'];
        }

        return mb_substr(implode("\n", $parts), 0, 4000);
    }

    /**
     * @param  list<array<string, mixed>>  $cards
     * @param  list<string>  $modelMissing
     * @param  list<string>  $allowed
     * @return list<string>
     */
    private function missing(array $cards, array $modelMissing, array $allowed): array
    {
        $items = [];
        foreach ($cards as $card) {
            if ($card['uncertainty'] !== '') {
                $items[] = 'The supplied text references something it does not include.';
                break;
            }
        }
        foreach ($modelMissing as $item) {
            if ($this->numbers->disallowed($item, $allowed) !== [] || preg_match('/@|https?:/i', $item) === 1) {
                continue;
            }
            $items[] = $item;
        }

        return array_values(array_unique(array_slice($items, 0, 6)));
    }

    /**
     * @param  list<array<string, mixed>>  $cards
     * @param  list<array<string, mixed>>  $modelActions
     * @param  list<string>  $allowed
     * @return list<array{label: string, requiresUserApproval: true}>
     */
    private function actions(array $cards, array $modelActions, array $allowed): array
    {
        $labels = [];
        $hasDate = false;
        $hasPrice = false;
        $hasGap = false;
        foreach ($cards as $card) {
            if ($card['uncertainty'] !== '') {
                $hasGap = true;
            }
            foreach ($card['materialFacts'] as $fact) {
                $hasDate = $hasDate || $fact['factType'] === 'date';
                $hasPrice = $hasPrice || $fact['factType'] === 'price';
            }
        }
        if ($hasGap) {
            $labels[] = 'Read the section named in the document before relying on this point.';
        }
        if ($hasDate) {
            $labels[] = 'Check the time period against the original document before you act on it.';
        }
        if ($hasPrice) {
            $labels[] = 'Check the amounts against the original document before you pay or agree.';
        }
        foreach ($modelActions as $action) {
            $label = (string) ($action['label'] ?? '');
            if ($label === '' || preg_match('/@|https?:|ignore previous|call the tool|\btool\b/i', $label) === 1) {
                continue;
            }
            if ($this->numbers->disallowed($label, $allowed) !== []) {
                continue;
            }
            $labels[] = $label;
        }

        $actions = [];
        foreach (array_unique($labels) as $label) {
            $actions[] = [
                'label' => $label,
                'requiresUserApproval' => true,
            ];
            if (count($actions) === 3) {
                break;
            }
        }

        return $actions;
    }

    /**
     * @param  list<string>  $warningCodes
     * @param  array<string, mixed>|null  $body
     */
    private function persist(
        ProcessingJob $job,
        string $status,
        ?string $errorCode,
        int $httpStatus,
        ?array $body,
        array $warningCodes,
        string $provider,
    ): void {
        $retention = max(0, (int) config('clearit.retention_minutes'));
        $storeBody = $retention > 0 && $body !== null;
        $job->forceFill([
            'status' => $status,
            'provider' => $provider,
            'error_code' => $errorCode,
            'http_status' => $httpStatus,
            'warning_codes' => array_values(array_filter(
                $warningCodes,
                static fn (string $code): bool => preg_match('/^[a-z0-9_]{1,64}$/', $code) === 1,
            )),
            'result_json' => $storeBody ? $body : null,
            'expires_at' => now()->addMinutes($retention > 0 ? $retention : 15),
        ])->save();
    }

    /**
     * @param  list<string>  $warningCodes
     */
    private function log(ProcessingJob $job, string $status, string $provider, bool $synthetic, array $warningCodes, float $started): void
    {
        Log::info('explanation.completed', $this->redactor->redact([
            'job_id' => $job->id,
            'status' => $status,
            'provider' => $provider,
            'synthetic' => $synthetic,
            'warning_codes' => $warningCodes,
            'duration_ms' => (int) ((microtime(true) - $started) * 1000),
        ]));
    }

    private function throwIfCancelled(ProcessingJob $job): void
    {
        if ($this->cancelled($job)) {
            throw new ApiException('cancelled', 'Processing was cancelled.', 409);
        }
    }

    private function cancelled(ProcessingJob $job): bool
    {
        if (connection_aborted()) {
            return true;
        }

        return $job->fresh()?->cancelled_at !== null;
    }

    private function guardTime(float $started): void
    {
        if ((microtime(true) - $started) > $this->budget()) {
            throw new ApiException('time_budget_exceeded', 'Processing exceeded its time budget.', 504);
        }
    }

    private function budget(): float
    {
        return (float) max(1, (int) config('clearit.time_budget_seconds'));
    }

    private function providerStatus(string $code): int
    {
        return match ($code) {
            'provider_timeout', 'time_budget_exceeded' => 504,
            'provider_rejected', 'malformed_model_output' => 502,
            default => 503,
        };
    }

    private function providerMessage(string $code): string
    {
        return match ($code) {
            'provider_timeout' => 'The model provider timed out.',
            'malformed_model_output' => 'The model returned a response that could not be used.',
            'provider_rejected' => 'The model provider rejected the request.',
            default => 'The model provider is unavailable.',
        };
    }
}
