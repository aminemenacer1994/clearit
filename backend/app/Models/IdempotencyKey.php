<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class IdempotencyKey extends Model
{
    use HasUlids;

    protected $fillable = [
        'user_id',
        'key_hash',
        'request_hash',
        'job_id',
    ];

    public function job(): BelongsTo
    {
        return $this->belongsTo(ProcessingJob::class, 'job_id');
    }
}
