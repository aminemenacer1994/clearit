<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProcessingJob extends Model
{
    use HasUlids;

    protected $fillable = [
        'user_id',
        'status',
        'synthetic',
        'provider',
        'error_code',
        'http_status',
        'input_sha256',
        'warning_codes',
        'result_json',
        'cancelled_at',
        'expires_at',
    ];

    protected function casts(): array
    {
        return [
            'synthetic' => 'boolean',
            'warning_codes' => 'array',
            'result_json' => 'array',
            'cancelled_at' => 'datetime',
            'expires_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
