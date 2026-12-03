<?php

declare(strict_types=1);

namespace App\Domain\Explanation;

final class NumberGuard
{
    /**
     * @param  list<string>  $allowed
     * @return list<string> normalized numbers present in the text that are not allowed
     */
    public function disallowed(string $text, array $allowed): array
    {
        $found = [];
        foreach ($this->extract($text) as $number) {
            if (! $this->matchesAny($number, $allowed)) {
                $found[] = $number;
            }
        }

        return $found;
    }

    /**
     * @param  list<string>  $required
     * @param  list<string>  $allowed
     */
    public function accepts(string $text, array $required, array $allowed): bool
    {
        if ($this->disallowed($text, $allowed) !== []) {
            return false;
        }

        foreach ($required as $number) {
            if (! $this->contains($text, $number)) {
                return false;
            }
        }

        return true;
    }

    /**
     * @return list<string>
     */
    public function extract(string $text): array
    {
        $normalized = $this->normalizeDigits($text);
        preg_match_all('/\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?/u', $normalized, $matches);
        $numbers = [];
        foreach ($matches[0] as $raw) {
            $numbers[] = $this->canonicalize($raw);
        }

        return $numbers;
    }

    public function contains(string $text, string $number): bool
    {
        $target = $this->canonicalize($number);
        foreach ($this->extract($text) as $found) {
            if ($this->same($found, $target)) {
                return true;
            }
        }

        return false;
    }

    public function canonicalize(string $number): string
    {
        $number = str_replace(',', '', $this->normalizeDigits(trim($number)));
        if (! preg_match('/^\d+(\.\d+)?$/', $number)) {
            return $number;
        }

        if (! str_contains($number, '.')) {
            return ltrim($number, '0') === '' ? '0' : ltrim($number, '0');
        }

        [$whole, $fraction] = explode('.', $number, 2);
        $whole = ltrim($whole, '0');
        $whole = $whole === '' ? '0' : $whole;
        $fraction = rtrim($fraction, '0');

        return $fraction === '' ? $whole : $whole.'.'.$fraction;
    }

    /**
     * @param  list<string>  $allowed
     */
    private function matchesAny(string $number, array $allowed): bool
    {
        foreach ($allowed as $candidate) {
            if ($this->same($number, $this->canonicalize($candidate))) {
                return true;
            }
        }

        return false;
    }

    private function same(string $left, string $right): bool
    {
        if (! preg_match('/^\d+(\.\d+)?$/', $left) || ! preg_match('/^\d+(\.\d+)?$/', $right)) {
            return $left === $right;
        }

        return bccomp($left, $right, 4) === 0;
    }

    private function normalizeDigits(string $value): string
    {
        return strtr($value, [
            '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4',
            '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
            '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4',
            '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
        ]);
    }
}
