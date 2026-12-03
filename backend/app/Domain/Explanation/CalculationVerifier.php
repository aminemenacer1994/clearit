<?php

declare(strict_types=1);

namespace App\Domain\Explanation;

/**
 * Evaluates + - * / with parentheses. The only extra constant is 100, and only
 * when one input is marked as a percent from the document.
 */
final class CalculationVerifier
{
    public function __construct(private readonly NumberGuard $numbers) {}

    /**
     * @param  array{id: string, expression: string, result: string, unit: string, inputs: list<array{raw: string, startOffset: int, percent: bool}>}  $calculation
     * @return array{id: string, expression: string, result: string, unit: string, verified: true}|null
     */
    public function verify(string $document, array $calculation): ?array
    {
        $expression = $calculation['expression'];
        if (strlen($expression) > 80 || ! preg_match('/^[0-9+\-*\/().\s]+$/', $expression)) {
            return null;
        }

        $percentSeen = false;
        $allowed = [];
        foreach ($calculation['inputs'] as $input) {
            $raw = $input['raw'];
            if (mb_strlen($raw) > 16 || $this->numbers->canonicalize($raw) === '') {
                return null;
            }
            $slice = mb_substr($document, $input['startOffset'], mb_strlen($raw, 'UTF-8'), 'UTF-8');
            if ($slice !== $raw) {
                return null;
            }
            $allowed[] = $this->numbers->canonicalize($raw);
            $percentSeen = $percentSeen || $input['percent'] === true;
        }

        if ($percentSeen) {
            $allowed[] = '100';
        }

        preg_match_all('/\d+(?:\.\d+)?/', $expression, $tokens);
        if ($tokens[0] === []) {
            return null;
        }
        foreach ($tokens[0] as $token) {
            if (strlen($token) > 12) {
                return null;
            }
            $canonical = $this->numbers->canonicalize($token);
            $ok = false;
            foreach ($allowed as $candidate) {
                if (bccomp($canonical, $candidate, 4) === 0) {
                    $ok = true;
                    break;
                }
            }
            if (! $ok) {
                return null;
            }
        }

        try {
            $computed = $this->evaluate($expression);
        } catch (\InvalidArgumentException) {
            return null;
        }

        if (bccomp($computed, '0', 8) < 0) {
            return null;
        }

        $result = $this->trimNumber($computed);

        return [
            'id' => $calculation['id'],
            'expression' => preg_replace('/\s+/', '', $expression) ?? $expression,
            'result' => $result,
            'unit' => $calculation['unit'],
            'verified' => true,
        ];
    }

    public function evaluate(string $expression): string
    {
        $this->expression = preg_replace('/\s+/', '', $expression) ?? '';
        $this->index = 0;
        $value = $this->parseAdd();
        if ($this->index !== strlen($this->expression)) {
            throw new \InvalidArgumentException('Trailing input.');
        }

        return $value;
    }

    private string $expression = '';

    private int $index = 0;

    private function parseAdd(): string
    {
        $value = $this->parseMul();
        while ($this->index < strlen($this->expression)) {
            $operator = $this->expression[$this->index];
            if ($operator !== '+' && $operator !== '-') {
                break;
            }
            $this->index++;
            $right = $this->parseMul();
            $value = $operator === '+' ? bcadd($value, $right, 8) : bcsub($value, $right, 8);
        }

        return $value;
    }

    private function parseMul(): string
    {
        $value = $this->parseUnary();
        while ($this->index < strlen($this->expression)) {
            $operator = $this->expression[$this->index];
            if ($operator !== '*' && $operator !== '/') {
                break;
            }
            $this->index++;
            $right = $this->parseUnary();
            if ($operator === '*') {
                $value = bcmul($value, $right, 8);

                continue;
            }
            if (bccomp($right, '0', 8) === 0) {
                throw new \InvalidArgumentException('Division by zero.');
            }
            $value = bcdiv($value, $right, 8);
        }

        return $value;
    }

    private function parseUnary(): string
    {
        if (($this->expression[$this->index] ?? '') === '-') {
            $this->index++;

            return bcsub('0', $this->parseUnary(), 8);
        }

        return $this->parsePrimary();
    }

    private function parsePrimary(): string
    {
        $char = $this->expression[$this->index] ?? '';
        if ($char === '(') {
            $this->index++;
            $value = $this->parseAdd();
            if (($this->expression[$this->index] ?? '') !== ')') {
                throw new \InvalidArgumentException('Missing parenthesis.');
            }
            $this->index++;

            return $value;
        }

        if (! preg_match('/\d+(?:\.\d+)?/', $this->expression, $match, 0, $this->index) || ! str_starts_with(substr($this->expression, $this->index), $match[0])) {
            throw new \InvalidArgumentException('Expected a number.');
        }

        $this->index += strlen($match[0]);

        return $this->normalize($match[0]);
    }

    private function normalize(string $number): string
    {
        if (! str_contains($number, '.')) {
            return ltrim($number, '0') === '' ? '0' : ltrim($number, '0');
        }

        return $number;
    }

    private function trimNumber(string $number): string
    {
        if (! str_contains($number, '.')) {
            return $number;
        }

        $trimmed = rtrim(rtrim($number, '0'), '.');

        return $trimmed === '' ? '0' : $trimmed;
    }
}
