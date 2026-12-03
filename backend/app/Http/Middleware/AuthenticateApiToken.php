<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use App\Models\ApiToken;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateApiToken
{
    public function handle(Request $request, Closure $next): Response
    {
        $plain = $request->bearerToken();
        if (! is_string($plain) || ! str_starts_with($plain, 'cit_')) {
            throw new ApiException('unauthenticated', 'Authentication is required.', 401);
        }

        $token = ApiToken::query()->where('token_hash', hash('sha256', $plain))->first();
        if (! $token instanceof ApiToken || $token->expires_at->isPast() || $token->user === null) {
            throw new ApiException('unauthenticated', 'Authentication is required.', 401);
        }

        $token->forceFill(['last_used_at' => now()])->save();
        Auth::setUser($token->user);
        $request->setUserResolver(static fn () => $token->user);
        $request->attributes->set('apiToken', $token);

        return $next($request);
    }
}
