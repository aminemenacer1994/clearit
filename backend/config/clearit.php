<?php

return [

    /*
    | Live private-document processing stays closed until a person has
    | verified the safeguards and sets both flags explicitly.
    */
    'live_processing_enabled' => filter_var(env('CLEARIT_LIVE_PROCESSING_ENABLED', false), FILTER_VALIDATE_BOOL),
    'safeguards_verified' => filter_var(env('CLEARIT_SAFEGUARDS_VERIFIED', false), FILTER_VALIDATE_BOOL),

    'monthly_explanation_limit' => (int) env('CLEARIT_MONTHLY_EXPLANATION_LIMIT', 10),
    'explanations_per_minute' => (int) env('CLEARIT_EXPLANATIONS_PER_MINUTE', 10),
    'auth_per_minute' => (int) env('CLEARIT_AUTH_PER_MINUTE', 5),

    // 0 stores nothing after the response. Above 60 fails the safeguard check.
    'retention_minutes' => (int) env('CLEARIT_RETENTION_MINUTES', 15),
    'time_budget_seconds' => (int) env('CLEARIT_TIME_BUDGET_SECONDS', 25),
    'redact_logs' => filter_var(env('CLEARIT_REDACT_LOGS', true), FILTER_VALIDATE_BOOL),
    'token_ttl_days' => 30,

    'limits' => [
        'max_characters' => 200_000,
        'max_pages' => 30,
    ],

    /*
    | Verify stays closed until a person has validated the retrieval
    | provider, the network controls, and the evidence checks.
    */
    'verify' => [
        'enabled' => filter_var(env('CLEARIT_VERIFY_ENABLED', false), FILTER_VALIDATE_BOOL),
        'provider_validated' => filter_var(env('CLEARIT_VERIFY_PROVIDER_VALIDATED', false), FILTER_VALIDATE_BOOL),
        'security_validated' => filter_var(env('CLEARIT_VERIFY_SECURITY_VALIDATED', false), FILTER_VALIDATE_BOOL),
        'evidence_quality_validated' => filter_var(env('CLEARIT_VERIFY_EVIDENCE_VALIDATED', false), FILTER_VALIDATE_BOOL),
        'outdated_after_days' => (int) env('CLEARIT_VERIFY_OUTDATED_DAYS', 540),
        'sources' => [],
    ],

    'provider' => [
        // local: deterministic extractor, no outbound call. http: OpenAI-compatible chat completions.
        'driver' => env('CLEARIT_AI_DRIVER', 'local'),
        'base_url' => env('CLEARIT_AI_BASE_URL'),
        'api_key' => env('CLEARIT_AI_API_KEY'),
        'model' => env('CLEARIT_AI_MODEL'),
        'timeout_seconds' => (int) env('CLEARIT_AI_TIMEOUT', 20),
        'max_retries' => (int) env('CLEARIT_AI_MAX_RETRIES', 2),
        'max_output_tokens' => (int) env('CLEARIT_AI_MAX_OUTPUT_TOKENS', 2500),
        'json_mode' => filter_var(env('CLEARIT_AI_JSON_MODE', true), FILTER_VALIDATE_BOOL),
        'data_handling' => [
            'training' => env('CLEARIT_AI_TRAINING', 'disallow'),
            'retention' => env('CLEARIT_AI_RETENTION', 'none'),
            'verified' => filter_var(env('CLEARIT_AI_DATA_HANDLING_VERIFIED', false), FILTER_VALIDATE_BOOL),
        ],
    ],

];
