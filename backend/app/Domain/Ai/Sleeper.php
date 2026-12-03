<?php

declare(strict_types=1);

namespace App\Domain\Ai;

interface Sleeper
{
    public function sleepMilliseconds(int $milliseconds): void;
}
