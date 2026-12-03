<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('api_tokens', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->char('token_hash', 64)->unique();
            $table->timestamp('expires_at');
            $table->timestamp('last_used_at')->nullable();
            $table->timestamps();
        });

        Schema::create('usage_counters', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->char('period', 7);
            $table->unsignedInteger('explanations_used')->default(0);
            $table->timestamps();
            $table->unique(['user_id', 'period']);
        });

        Schema::create('processing_jobs', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('status', 32);
            $table->boolean('synthetic');
            $table->string('provider', 32)->nullable();
            $table->string('error_code', 64)->nullable();
            $table->unsignedSmallInteger('http_status')->nullable();
            $table->char('input_sha256', 64);
            $table->json('warning_codes')->nullable();
            $table->json('result_json')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamp('expires_at');
            $table->timestamps();
            $table->index(['user_id', 'expires_at']);
        });

        Schema::create('idempotency_keys', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->char('key_hash', 64);
            $table->char('request_hash', 64);
            $table->foreignUlid('job_id')->constrained('processing_jobs')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['user_id', 'key_hash']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('idempotency_keys');
        Schema::dropIfExists('processing_jobs');
        Schema::dropIfExists('usage_counters');
        Schema::dropIfExists('api_tokens');
    }
};
