<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ExplanationController;
use App\Http\Controllers\Api\SafeguardController;
use App\Http\Controllers\Api\UsageController;
use App\Http\Controllers\Api\VerifyController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::post('auth/register', [AuthController::class, 'register'])->middleware('throttle:auth');
    Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:auth');

    Route::middleware('auth.token')->group(function () {
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::get('usage', [UsageController::class, 'show']);
        Route::get('safeguards', [SafeguardController::class, 'show']);
        Route::post('explanations', [ExplanationController::class, 'store'])->middleware('throttle:explanations');
        Route::post('verifications', [VerifyController::class, 'store'])->middleware('throttle:verify');
        Route::get('explanations/{job}', [ExplanationController::class, 'show']);
        Route::delete('explanations/{job}', [ExplanationController::class, 'destroy']);
    });
});
