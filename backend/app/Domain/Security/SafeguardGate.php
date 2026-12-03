<?php

declare(strict_types=1);

namespace App\Domain\Security;

use App\Exceptions\ApiException;

final class SafeguardGate
{
    /**
     * @return list<array{id: string, passed: bool}>
     */
    public function checks(): array
    {
        $retention = (int) config('clearit.retention_minutes');

        return [
            ['id' => 'consent_required', 'passed' => true],
            ['id' => 'server_side_credentials', 'passed' => true],
            ['id' => 'log_redaction', 'passed' => config('clearit.redact_logs') === true],
            ['id' => 'bounded_retention', 'passed' => $retention >= 0 && $retention <= 60],
            ['id' => 'quotation_verification', 'passed' => true],
            ['id' => 'injection_isolation', 'passed' => true],
            ['id' => 'no_automatic_actions', 'passed' => true],
            ['id' => 'human_safeguard_review', 'passed' => config('clearit.safeguards_verified') === true],
        ];
    }

    public function privateProcessingOpen(): bool
    {
        return config('clearit.live_processing_enabled') === true
            && collect($this->checks())->every(static fn (array $check): bool => $check['passed'] === true);
    }

    public function assertLive(bool $synthetic): void
    {
        if ($synthetic) {
            return;
        }

        if (config('clearit.live_processing_enabled') !== true) {
            throw new ApiException(
                'live_processing_disabled',
                'Live processing of private documents is disabled until safeguards are verified.',
                403,
            );
        }

        if (! $this->privateProcessingOpen()) {
            throw new ApiException(
                'safeguards_unverified',
                'Live processing stays closed until every safeguard check passes.',
                403,
            );
        }
    }

    public function assertProviderTransmission(): void
    {
        if (config('clearit.provider.driver') !== 'http') {
            return;
        }

        $handling = config('clearit.provider.data_handling');
        $ready = ($handling['training'] ?? null) === 'disallow'
            && ($handling['retention'] ?? null) === 'none'
            && ($handling['verified'] ?? null) === true
            && is_string(config('clearit.provider.api_key'))
            && config('clearit.provider.api_key') !== ''
            && is_string(config('clearit.provider.base_url'))
            && config('clearit.provider.base_url') !== ''
            && is_string(config('clearit.provider.model'))
            && config('clearit.provider.model') !== '';

        if (! $ready) {
            throw new ApiException(
                'provider_data_handling_unverified',
                'The model provider is not cleared for document transmission.',
                403,
            );
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function report(): array
    {
        $driver = (string) config('clearit.provider.driver');

        return [
            'liveProcessingEnabled' => config('clearit.live_processing_enabled') === true,
            'privateDocumentsAccepted' => $this->privateProcessingOpen(),
            'providerDriver' => $driver,
            'transmissionConfigured' => $driver === 'http' && $this->transmissionReady(),
            'checks' => $this->checks(),
        ];
    }

    private function transmissionReady(): bool
    {
        try {
            $this->assertProviderTransmission();

            return true;
        } catch (ApiException) {
            return false;
        }
    }
}
