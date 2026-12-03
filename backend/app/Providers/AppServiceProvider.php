<?php

namespace App\Providers;

use App\Domain\Ai\DisabledLanguageModel;
use App\Domain\Ai\HttpLanguageModel;
use App\Domain\Ai\LanguageModel;
use App\Domain\Ai\NoopSleeper;
use App\Domain\Ai\Sleeper;
use App\Domain\Ai\UsleepSleeper;
use App\Domain\Verify\DisabledSourceRetrieval;
use App\Domain\Verify\HttpSourceRetrieval;
use App\Domain\Verify\SourceRetrievalAdapter;
use App\Domain\Verify\VerifyGate;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(Sleeper::class, function () {
            return $this->app->runningUnitTests() ? new NoopSleeper : new UsleepSleeper;
        });

        $this->app->bind(LanguageModel::class, function ($app) {
            return config('clearit.provider.driver') === 'http'
                ? $app->make(HttpLanguageModel::class)
                : $app->make(DisabledLanguageModel::class);
        });

        $this->app->bind(SourceRetrievalAdapter::class, function ($app) {
            return $app->make(VerifyGate::class)->open()
                ? $app->make(HttpSourceRetrieval::class)
                : $app->make(DisabledSourceRetrieval::class);
        });
    }

    public function boot(): void
    {
        RateLimiter::for('auth', function (Request $request) {
            return Limit::perMinute(max(1, (int) config('clearit.auth_per_minute')))
                ->by($request->ip() ?? 'unknown');
        });

        RateLimiter::for('verify', function (Request $request) {
            $bearer = $request->bearerToken();
            $key = $request->user()
                ? 'verify:'.$request->user()->getAuthIdentifier()
                : (is_string($bearer) && $bearer !== ''
                    ? 'verify-token:'.hash('sha256', $bearer)
                    : 'verify-ip:'.($request->ip() ?? 'unknown'));

            return Limit::perMinute(max(1, (int) config('clearit.explanations_per_minute')))->by($key);
        });

        RateLimiter::for('explanations', function (Request $request) {
            $bearer = $request->bearerToken();
            $key = $request->user()
                ? 'user:'.$request->user()->getAuthIdentifier()
                : (is_string($bearer) && $bearer !== ''
                    ? 'token:'.hash('sha256', $bearer)
                    : 'ip:'.($request->ip() ?? 'unknown'));

            return Limit::perMinute(max(1, (int) config('clearit.explanations_per_minute')))->by($key);
        });
    }
}
