<?php

declare(strict_types=1);

namespace App\Domain\Ai;

final class UsleepSleeper implements Sleeper
{
    public function sleepMilliseconds(int $milliseconds): void
    {
        if ($milliseconds > 0) {
            usleep($milliseconds * 1000);
        }
    }
}
