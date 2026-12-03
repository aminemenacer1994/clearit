<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Domain\Explanation\ExplanationPipeline;
use App\Domain\Security\SafeguardGate;
use App\Domain\Usage\UsageLimiter;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\CreateExplanationRequest;
use App\Models\IdempotencyKey;
use App\Models\ProcessingJob;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

class ExplanationController extends Controller
{
    public function store(
        CreateExplanationRequest $request,
        ExplanationPipeline $pipeline,
        UsageLimiter $usage,
        SafeguardGate $gate,
    ): JsonResponse {
        $payload = $request->safePayload();
        $gate->assertLive($payload['synthetic']);
        $gate->assertProviderTransmission();

        /** @var User $user */
        $user = $request->user();
        $this->forgetExpiredResults($user);

        $requestHash = hash('sha256', json_encode($payload, JSON_THROW_ON_ERROR));
        $idempotency = $this->idempotencyKey($request);
        if ($idempotency !== null) {
            $replay = $this->replay($user, $idempotency, $requestHash);
            if ($replay !== null) {
                return $replay;
            }
        }

        $usage->consume($user);
        $job = ProcessingJob::query()->create([
            'user_id' => $user->id,
            'status' => 'running',
            'synthetic' => $payload['synthetic'],
            'input_sha256' => hash('sha256', $payload['text']),
            'expires_at' => now()->addMinutes(max(15, (int) config('clearit.retention_minutes'))),
        ]);

        try {
            $result = $pipeline->run($user, $payload, $job);
        } catch (Throwable $exception) {
            $usage->release($user);
            throw $exception;
        }

        if (! in_array($result['status'], ['completed', 'partial'], true)) {
            $usage->release($user);
        }

        if ($idempotency !== null) {
            IdempotencyKey::query()->create([
                'user_id' => $user->id,
                'key_hash' => hash('sha256', $idempotency),
                'request_hash' => $requestHash,
                'job_id' => $job->id,
            ]);
        }

        return response()->json($result['body'], $result['httpStatus']);
    }

    public function show(Request $request, string $job): JsonResponse
    {
        $record = $this->ownedJob($request, $job);
        if ($record->expires_at->isPast()) {
            $record->forceFill(['result_json' => null])->save();
            throw new ApiException('result_expired', 'The explanation result is no longer retained.', 410);
        }

        if (! is_array($record->result_json)) {
            return response()->json([
                'jobId' => $record->id,
                'status' => $record->status,
                'retained' => false,
            ]);
        }

        return response()->json($record->result_json);
    }

    public function destroy(Request $request, string $job): JsonResponse
    {
        $record = $this->ownedJob($request, $job);
        if ($record->status !== 'running') {
            throw new ApiException('not_cancellable', 'This explanation is no longer running.', 409);
        }

        $record->forceFill([
            'status' => 'cancelled',
            'cancelled_at' => now(),
            'error_code' => 'cancelled',
            'result_json' => null,
        ])->save();

        return response()->json([
            'jobId' => $record->id,
            'status' => 'cancelled',
        ]);
    }

    private function ownedJob(Request $request, string $job): ProcessingJob
    {
        $record = ProcessingJob::query()
            ->whereKey($job)
            ->where('user_id', $request->user()?->id)
            ->first();

        if (! $record instanceof ProcessingJob) {
            throw new ApiException('not_found', 'Explanation was not found.', 404);
        }

        return $record;
    }

    private function forgetExpiredResults(User $user): void
    {
        ProcessingJob::query()
            ->where('user_id', $user->id)
            ->where('expires_at', '<', now())
            ->whereNotNull('result_json')
            ->update(['result_json' => null]);
    }

    private function idempotencyKey(Request $request): ?string
    {
        $key = $request->header('Idempotency-Key');
        if ($key === null || $key === '') {
            return null;
        }
        if (! is_string($key) || preg_match('/^[A-Za-z0-9_-]{8,80}$/', $key) !== 1) {
            throw new ApiException('validation_failed', 'The idempotency key is not valid.', 422);
        }

        return $key;
    }

    private function replay(User $user, string $key, string $requestHash): ?JsonResponse
    {
        $existing = IdempotencyKey::query()
            ->where('user_id', $user->id)
            ->where('key_hash', hash('sha256', $key))
            ->first();

        if (! $existing instanceof IdempotencyKey) {
            return null;
        }

        if ($existing->request_hash !== $requestHash) {
            throw new ApiException('idempotency_conflict', 'This idempotency key was used for a different request.', 409);
        }

        $job = $existing->job;
        if (! $job instanceof ProcessingJob) {
            throw new ApiException('not_found', 'Explanation was not found.', 404);
        }

        if ($job->expires_at->isPast() || ! is_array($job->result_json)) {
            return response()->json([
                'jobId' => $job->id,
                'status' => $job->status,
                'retained' => false,
            ], 200);
        }

        return response()->json($job->result_json, $job->http_status ?? 200);
    }
}
