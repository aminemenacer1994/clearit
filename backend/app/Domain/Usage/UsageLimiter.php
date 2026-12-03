<?php

declare(strict_types=1);

namespace App\Domain\Usage;

use App\Exceptions\ApiException;
use App\Models\UsageCounter;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

final class UsageLimiter
{
    public function consume(User $user): void
    {
        DB::transaction(function () use ($user): void {
            $counter = $this->lock($user);
            $limit = max(0, (int) config('clearit.monthly_explanation_limit'));
            if ($counter->explanations_used >= $limit) {
                throw new ApiException(
                    'usage_limit_reached',
                    'The monthly explanation limit has been reached.',
                    429,
                    [
                        'limit' => $limit,
                        'used' => $counter->explanations_used,
                        'period' => $counter->period,
                    ],
                );
            }

            $counter->explanations_used++;
            $counter->save();
        });
    }

    public function release(User $user): void
    {
        DB::transaction(function () use ($user): void {
            $counter = $this->lock($user);
            if ($counter->explanations_used > 0) {
                $counter->explanations_used--;
                $counter->save();
            }
        });
    }

    /**
     * @return array{period: string, limit: int, used: int, remaining: int}
     */
    public function snapshot(User $user): array
    {
        $period = now()->format('Y-m');
        $limit = max(0, (int) config('clearit.monthly_explanation_limit'));
        $used = (int) UsageCounter::query()
            ->where('user_id', $user->id)
            ->where('period', $period)
            ->value('explanations_used');

        return [
            'period' => $period,
            'limit' => $limit,
            'used' => $used,
            'remaining' => max(0, $limit - $used),
        ];
    }

    private function lock(User $user): UsageCounter
    {
        $period = now()->format('Y-m');
        $counter = UsageCounter::query()
            ->where('user_id', $user->id)
            ->where('period', $period)
            ->lockForUpdate()
            ->first();

        if ($counter instanceof UsageCounter) {
            return $counter;
        }

        try {
            return UsageCounter::query()->create([
                'user_id' => $user->id,
                'period' => $period,
                'explanations_used' => 0,
            ]);
        } catch (UniqueConstraintViolationException) {
            $existing = UsageCounter::query()
                ->where('user_id', $user->id)
                ->where('period', $period)
                ->lockForUpdate()
                ->first();

            if (! $existing instanceof UsageCounter) {
                throw new ApiException('server_error', 'Usage could not be recorded.', 500);
            }

            return $existing;
        }
    }
}
