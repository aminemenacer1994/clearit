<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Domain\Usage\UsageLimiter;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UsageController extends Controller
{
    public function show(Request $request, UsageLimiter $usage): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return response()->json($usage->snapshot($user));
    }
}
