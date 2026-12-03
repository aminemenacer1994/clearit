<?php

declare(strict_types=1);

namespace App\Domain\Ai;

final class NoopSleeper implements Sleeper
{
    public function sleepMilliseconds(int $milliseconds): void {}
}
