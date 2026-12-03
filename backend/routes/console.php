<?php

use Illuminate\Support\Facades\Schedule;

Schedule::command('clearit:prune-results')->hourly();
