<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\ProcessingJob;
use Illuminate\Console\Command;

class PruneProcessingResults extends Command
{
    protected $signature = 'clearit:prune-results';

    protected $description = 'Delete retained explanation payloads after their retention window';

    public function handle(): int
    {
        $cleared = ProcessingJob::query()
            ->where('expires_at', '<', now())
            ->whereNotNull('result_json')
            ->update(['result_json' => null]);

        $this->info("Cleared {$cleared} expired explanation payloads.");

        return self::SUCCESS;
    }
}
