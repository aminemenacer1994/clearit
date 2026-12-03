<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Domain\Security\SafeguardGate;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class SafeguardController extends Controller
{
    public function show(SafeguardGate $gate): JsonResponse
    {
        return response()->json($gate->report());
    }
}
