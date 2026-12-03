<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Auth\TokenIssuer;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterRequest;
use App\Models\ApiToken;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function register(RegisterRequest $request, TokenIssuer $tokens): JsonResponse
    {
        $user = User::query()->create([
            'name' => $request->string('name')->toString(),
            'email' => $request->string('email')->toString(),
            'password' => $request->string('password')->toString(),
        ]);

        return response()->json($this->session($user, $tokens), 201);
    }

    public function login(LoginRequest $request, TokenIssuer $tokens): JsonResponse
    {
        $user = User::query()->where('email', $request->string('email')->toString())->first();
        if (! $user instanceof User || ! Hash::check($request->string('password')->toString(), $user->password)) {
            throw new ApiException('invalid_credentials', 'The email or password is incorrect.', 401);
        }

        return response()->json($this->session($user, $tokens));
    }

    public function logout(Request $request): JsonResponse
    {
        $token = $request->attributes->get('apiToken');
        if ($token instanceof ApiToken) {
            $token->delete();
        }

        return response()->json(null, 204);
    }

    /**
     * @return array<string, mixed>
     */
    private function session(User $user, TokenIssuer $tokens): array
    {
        $issued = $tokens->issue($user);

        return [
            'token' => $issued['token'],
            'tokenType' => 'Bearer',
            'expiresAt' => $issued['expiresAt'],
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ],
        ];
    }
}
