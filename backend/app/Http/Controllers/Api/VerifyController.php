<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Domain\Verify\ClaimAssessor;
use App\Domain\Verify\SourceRetrievalAdapter;
use App\Domain\Verify\VerifyGate;
use App\Http\Controllers\Controller;
use App\Http\Requests\CreateVerificationRequest;
use Illuminate\Http\JsonResponse;
use Throwable;

class VerifyController extends Controller
{
    public function store(
        CreateVerificationRequest $request,
        VerifyGate $gate,
        SourceRetrievalAdapter $adapter,
        ClaimAssessor $assessor,
    ): JsonResponse {
        $claim = $request->claim();
        if (! $gate->open()) {
            return response()->json($assessor->closed($claim));
        }

        $retrievedAt = now()->toDateString();
        try {
            $batch = $adapter->retrieve($claim, $retrievedAt);
        } catch (Throwable) {
            return response()->json($assessor->failed(
                $claim,
                true,
                'The source could not be retrieved. You can try again. No result was invented.',
            ));
        }

        return response()->json($assessor->assess($claim, $batch, $retrievedAt));
    }
}
