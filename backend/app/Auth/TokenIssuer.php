<?php

declare(strict_types=1);

namespace App\Auth;

use App\Models\ApiToken;
use App\Models\User;

final class TokenIssuer
{
    /**
     * @return array{token: string, expiresAt: string}
     */
    public function issue(User $user): array
    {
        $plain = 'cit_'.bin2hex(random_bytes(32));
        $expiresAt = now()->addDays((int) config('clearit.token_ttl_days'));

        ApiToken::query()->create([
            'user_id' => $user->id,
            'token_hash' => hash('sha256', $plain),
            'expires_at' => $expiresAt,
        ]);

        return [
            'token' => $plain,
            'expiresAt' => $expiresAt->toIso8601String(),
        ];
    }
}
